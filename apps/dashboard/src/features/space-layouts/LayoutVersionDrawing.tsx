import { useCallback, useMemo, useRef, useState } from "react";
import {
  layoutDocumentSchema,
  layoutPublishIssues,
  layoutVersionCustomTypes,
  type SaveSpaceLayoutDocumentInput,
  type SpaceLayoutVersion,
} from "@ticketing/contracts";
import {
  parseDocument,
  serializeDocument,
  type LayoutDocument,
} from "@ticketing/layout-editor";
import {
  LayoutEditor,
  LayoutPreview,
  type LayoutEditorHandle,
} from "@ticketing/layout-editor/react";
import { useBeforeUnload, useBlocker } from "react-router";
import { Dialog } from "../../components/Dialog.tsx";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button.tsx";
import { describeError } from "../../api/errors.ts";
import { saveBlock } from "./saveState.ts";
import {
  summarizePublishIssues,
  type PublishIssueSummary,
} from "./publishIssues.ts";
import styles from "./LayoutVersionDrawing.module.css";

function UnsavedDrawingGuard() {
  const { t } = useTranslation();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload(
    useCallback((event: BeforeUnloadEvent) => {
      event.preventDefault();
    }, []),
  );

  if (blocker.state !== "blocked") return null;

  return (
    <Dialog
      open
      title={t("layouts.editor.leaveTitle")}
      closeLabel={t("layouts.editor.stay")}
      onClose={blocker.reset}
    >
      <p>{t("layouts.editor.leaveMessage")}</p>
      <div className={styles.saveBar}>
        <Button variant="secondary" onClick={blocker.reset}>
          {t("layouts.editor.stay")}
        </Button>
        <Button variant="danger" onClick={blocker.proceed}>
          {t("layouts.editor.leave")}
        </Button>
      </div>
    </Dialog>
  );
}

interface Props {
  version: SpaceLayoutVersion;
  label: string;
  // Name of the file an export downloads, with its extension.
  fileName: string;
  canEdit: boolean;
  onSave: (input: SaveSpaceLayoutDocumentInput) => Promise<number>;
  // Success turns the version read-only through the `version` prop.
  onPublish: (expectedRevision: number) => Promise<void>;
  // Fetches the current version and remounts this component with it.
  onReload: () => Promise<void>;
}

export function LayoutVersionDrawing({
  version,
  label,
  fileName,
  canEdit,
  onSave,
  onPublish,
  onReload,
}: Props) {
  const { t } = useTranslation();
  const editor = useRef<LayoutEditorHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const document: LayoutDocument = version.document ?? {
    formatVersion: 1,
    width: version.width,
    height: version.height,
    elements: [],
  };

  const [current, setCurrent] = useState(document);
  const [baseline, setBaseline] = useState(() => ({
    json: JSON.stringify(document),
    revision: version.revision,
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const currentJson = useMemo(() => JSON.stringify(current), [current]);
  const dirty = currentJson !== baseline.json;
  const block = saveBlock(error);
  const [confirmingReload, setConfirmingReload] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<unknown>(null);
  const [invalidDocument, setInvalidDocument] = useState<boolean>(false);
  const [publishIssues, setPublishIssues] =
    useState<PublishIssueSummary | null>(null);
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const [publishing, setPublishing] = useState(false);

  async function reload() {
    setReloading(true);
    setReloadError(null);
    try {
      // Success remounts this component, so there is no state left to reset.
      await onReload();
    } catch (err) {
      setReloadError(err);
      setReloading(false);
      setConfirmingReload(false);
    }
  }

  // An import replaces the drawing in the editor only. It arrives here as an
  // ordinary document change, so it is unsaved and can be undone.
  async function importFile(file: File) {
    setImportError(null);
    try {
      // parseDocument throws on malformed JSON and on an invalid drawing.
      editor.current?.replaceDocument(parseDocument(await file.text()));
    } catch (err) {
      setImportError(
        t(
          err instanceof SyntaxError
            ? "layouts.editor.importInvalidJson"
            : "layouts.editor.importInvalidDocument",
        ),
      );
    }
  }

  function exportFile() {
    const url = URL.createObjectURL(
      new Blob([serializeDocument(current)], { type: "application/json" }),
    );
    const link = window.document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function save() {
    if (!dirty || saving || block) return;

    const parsed = layoutDocumentSchema.safeParse(current);

    if (!parsed.success) {
      setInvalidDocument(true);
      return;
    }

    setInvalidDocument(false);
    setSaving(true);
    setError(null);
    try {
      const revision = await onSave({
        document: parsed.data,
        expectedRevision: baseline.revision,
      });
      setBaseline({ json: currentJson, revision });
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  // Checked here first so an unpublishable drawing costs no request and no
  // confirmation. The server runs the same check and has the final word.
  function startPublish() {
    if (dirty || saving || block) return;

    const parsed = layoutDocumentSchema.safeParse(current);
    if (!parsed.success) {
      setInvalidDocument(true);
      return;
    }

    const issues = layoutPublishIssues(parsed.data);
    if (issues.length > 0) {
      setPublishIssues(summarizePublishIssues(issues));
      return;
    }
    setPublishIssues(null);
    setConfirmingPublish(true);
  }

  async function publish() {
    setPublishing(true);
    setError(null);
    try {
      await onPublish(baseline.revision);
    } catch (err) {
      // A changed or already published version lands in the same reload flow
      // as a refused save.
      setError(err);
    } finally {
      setPublishing(false);
      setConfirmingPublish(false);
    }
  }

  function onDocumentChange(document: LayoutDocument) {
    setInvalidDocument(false);
    setPublishIssues(null);
    setCurrent(document);
  }

  const editable = canEdit && version.status === "draft";

  return (
    <div className={styles.drawing}>
      {editable && dirty && <UnsavedDrawingGuard />}
      {editable ? (
        <div className={styles.saveBar}>
          <Button
            type="button"
            busy={saving}
            disabled={!dirty || block !== null}
            onClick={() => void save()}
          >
            {t("layouts.editor.save")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={dirty || saving || block !== null}
            title={dirty ? t("layouts.editor.publishNeedsSave") : undefined}
            onClick={startPublish}
          >
            {t("layouts.editor.publish")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => fileInput.current?.click()}
          >
            {t("layouts.editor.import")}
          </Button>
          <Button type="button" variant="secondary" onClick={exportFile}>
            {t("layouts.editor.export")}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              // Cleared so choosing the same file again fires a change.
              event.currentTarget.value = "";
              if (file) void importFile(file);
            }}
          />
          {block ? (
            <>
              <span role="alert">
                {t(
                  block === "changed"
                    ? "layouts.editor.saveChanged"
                    : "layouts.editor.saveNotDraft",
                )}
                {reloadError ? ` ${describeError(reloadError, t)}` : null}
              </span>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmingReload(true)}
              >
                {t("layouts.editor.reload")}
              </Button>
            </>
          ) : invalidDocument ? (
            <span role="alert">{t("layouts.editor.saveInvalid")}</span>
          ) : error ? (
            <span role="alert">{describeError(error, t)}</span>
          ) : (
            <span role="status" className={styles.notice}>
              {saving
                ? t("layouts.editor.saving")
                : dirty
                  ? t("layouts.editor.unsaved")
                  : baseline.revision > 0
                    ? t("layouts.editor.saved")
                    : null}
            </span>
          )}
        </div>
      ) : (
        <p className={styles.notice}>{t("layouts.editor.readOnly")}</p>
      )}
      {confirmingReload && (
        <Dialog
          open
          title={t("layouts.editor.reloadTitle")}
          closeLabel={t("layouts.editor.stay")}
          onClose={() => setConfirmingReload(false)}
        >
          <p>{t("layouts.editor.reloadMessage")}</p>
          <div className={styles.saveBar}>
            <Button
              variant="secondary"
              onClick={() => setConfirmingReload(false)}
            >
              {t("layouts.editor.stay")}
            </Button>
            <Button
              variant="danger"
              busy={reloading}
              onClick={() => void reload()}
            >
              {t("layouts.editor.reloadConfirm")}
            </Button>
          </div>
        </Dialog>
      )}
      {confirmingPublish && (
        <Dialog
          open
          title={t("layouts.editor.publishTitle")}
          closeLabel={t("common.cancel")}
          onClose={() => setConfirmingPublish(false)}
        >
          <p>{t("layouts.editor.publishMessage")}</p>
          <div className={styles.saveBar}>
            <Button
              variant="secondary"
              onClick={() => setConfirmingPublish(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button busy={publishing} onClick={() => void publish()}>
              {t("layouts.editor.publishConfirm")}
            </Button>
          </div>
        </Dialog>
      )}
      {editable && publishIssues && (
        <div role="alert" className={styles.issues}>
          <p>{t("layouts.editor.publishIssues.title")}</p>
          <ul>
            {publishIssues.noSellable && (
              <li>{t("layouts.editor.publishIssues.noSellable")}</li>
            )}
            {publishIssues.emptyLabels > 0 && (
              <li>
                {t("layouts.editor.publishIssues.emptyLabels", {
                  n: publishIssues.emptyLabels,
                })}
              </li>
            )}
            {publishIssues.duplicates.map(({ label, count }) => (
              <li key={label}>
                {t("layouts.editor.publishIssues.duplicateLabel", {
                  label,
                  n: count,
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
      {editable && importError && <p role="alert">{importError}</p>}
      {editable && (
        <p className={styles.hint}>{t("layouts.editor.modifierHint")}</p>
      )}
      <div className={styles.workspace}>
        {editable ? (
          <LayoutEditor
            ref={editor}
            initialDocument={current}
            sizeMessages={{
              title: t("layouts.editor.size.title"),
              width: t("layouts.editor.width"),
              height: t("layouts.editor.height"),
              hint: t("layouts.editor.size.hint"),
              submit: t("layouts.editor.size.submit"),
              cancel: t("common.cancel"),
            }}
            onDocumentChange={onDocumentChange}
            label={label}
            undoLabel={t("layouts.editor.undo")}
            redoLabel={t("layouts.editor.redo")}
            fullscreenLabel={t("layouts.editor.fullscreen")}
            exitFullscreenLabel={t("layouts.editor.exitFullscreen")}
            gridLabel={t("layouts.editor.grid")}
            fitToScreenLabel={t("layouts.editor.fitToScreen")}
            zoomLabel={t("layouts.editor.zoom")}
            cursorLabel={t("layouts.editor.cursor")}
            addRectangleLabel={t("layouts.editor.addRectangle")}
            addTextLabel={t("layouts.editor.addText")}
            newTextLabel={t("layouts.editor.newText")}
            newRectangleLabel={t("layouts.editor.newRectangle")}
            deleteLabel={t("layouts.editor.delete")}
            selectToolLabel={t("layouts.editor.select")}
            drawRectangleLabel={t("layouts.editor.drawRectangle")}
            customTypes={layoutVersionCustomTypes.map((value) => ({
              value,
              label: t(`layouts.editor.customTypes.${value}`),
            }))}
            gridMessages={{
              title: t("layouts.editor.repeatGrid.title"),
              columns: t("layouts.editor.repeatGrid.columns"),
              rows: t("layouts.editor.repeatGrid.rows"),
              columnGap: t("layouts.editor.repeatGrid.columnGap"),
              rowGap: t("layouts.editor.repeatGrid.rowGap"),
              direction: t("layouts.editor.repeatGrid.direction"),
              southEast: t("layouts.editor.repeatGrid.southEast"),
              southWest: t("layouts.editor.repeatGrid.southWest"),
              northEast: t("layouts.editor.repeatGrid.northEast"),
              northWest: t("layouts.editor.repeatGrid.northWest"),
              letterAxis: t("layouts.editor.repeatGrid.letterAxis"),
              lettersInRows: t("layouts.editor.repeatGrid.lettersInRows"),
              lettersInColumns: t("layouts.editor.repeatGrid.lettersInColumns"),
              preview: t("layouts.editor.repeatGrid.preview"),
              total: t("layouts.editor.repeatGrid.total"),
              tooMany: t("layouts.editor.repeatGrid.tooMany"),
              submit: t("layouts.editor.repeatGrid.submit"),
              cancel: t("common.cancel"),
            }}
            positionMessages={{
              title: t("layouts.editor.properties"),
              hint: t("layouts.editor.propertiesHint"),
              fontSize: t("layouts.editor.fontSize"),
              invalidNumber: t("layouts.editor.invalidNumber"),
              invalidSize: t("layouts.editor.invalidSize"),
              emptySelection: t("layouts.editor.emptySelection"),
              width: t("layouts.editor.width"),
              height: t("layouts.editor.height"),
              rotation: t("layouts.editor.rotation"),
              label: t("layouts.editor.label"),
              customType: t("layouts.editor.customType"),
              noCustomType: t("layouts.editor.noCustomType"),
              mixedCustomType: t("layouts.editor.mixedCustomType"),
              multipleSelected: t("layouts.editor.multipleSelected"),
              fill: t("layouts.editor.fill"),
              stroke: t("layouts.editor.stroke"),
              textColor: t("layouts.editor.textColor"),
              invalidColor: t("layouts.editor.invalidColor"),
              colorPicker: t("layouts.editor.colorPicker"),
              geometry: t("layouts.editor.geometry"),
              appearance: t("layouts.editor.appearance"),
              layers: t("layouts.editor.layerOrder"),
              layerList: t("layouts.editor.layers"),
              emptyLayers: t("layouts.editor.emptyLayers"),
              unnamedElement: t("layouts.editor.newRectangle"),
              bringForward: t("layouts.editor.bringForward"),
              sendBackward: t("layouts.editor.sendBackward"),
              bringToFront: t("layouts.editor.bringToFront"),
              sendToBack: t("layouts.editor.sendToBack"),
              duplicate: t("layouts.editor.duplicate"),
              repeatGrid: t("layouts.editor.repeatGrid.title"),
            }}
          />
        ) : (
          <LayoutPreview document={document} label={label} />
        )}
      </div>
    </div>
  );
}
