import { useMemo, useState } from "react";
import type {
  SaveSpaceLayoutDocumentInput,
  SpaceLayoutVersion,
} from "@ticketing/contracts";
import type { LayoutDocument } from "@ticketing/layout-editor";
import { LayoutEditor, LayoutPreview } from "@ticketing/layout-editor/react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button.tsx";
import { ApiError } from "../../api/client.ts";
import { describeError } from "../../api/errors.ts";
import styles from "./LayoutVersionDrawing.module.css";

interface Props {
  version: SpaceLayoutVersion;
  label: string;
  canEdit: boolean;
  onSave: (input: SaveSpaceLayoutDocumentInput) => Promise<number>;
}

export function LayoutVersionDrawing({
  version,
  label,
  canEdit,
  onSave,
}: Props) {
  const { t } = useTranslation();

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
  const conflict = error instanceof ApiError && error.status === 409;

  async function save() {
    if (!dirty || saving || conflict) return;
    setSaving(true);
    setError(null);
    try {
      const revision = await onSave({
        document: current,
        expectedRevision: baseline.revision,
      });
      setBaseline({ json: currentJson, revision });
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  const editable = canEdit && version.status === "draft";

  return (
    <div className={styles.drawing}>
      {editable ? (
        <div className={styles.saveBar}>
          <Button
            type="button"
            busy={saving}
            disabled={!dirty || conflict}
            onClick={() => void save()}
          >
            {t("layouts.editor.save")}
          </Button>
          {error ? (
            <span role="alert">
              {conflict
                ? t("layouts.editor.saveConflict")
                : describeError(error, t)}
            </span>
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
      {editable && (
        <p className={styles.hint}>{t("layouts.editor.modifierHint")}</p>
      )}
      <div className={styles.workspace}>
        {editable ? (
          <LayoutEditor
            initialDocument={current}
            onDocumentChange={setCurrent}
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
            newRectangleLabel={t("layouts.editor.newRectangle")}
            deleteLabel={t("layouts.editor.delete")}
            selectToolLabel={t("layouts.editor.select")}
            drawRectangleLabel={t("layouts.editor.drawRectangle")}
            positionMessages={{
              title: t("layouts.editor.properties"),
              hint: t("layouts.editor.propertiesHint"),
              invalidNumber: t("layouts.editor.invalidNumber"),
              invalidSize: t("layouts.editor.invalidSize"),
              emptySelection: t("layouts.editor.emptySelection"),
              width: t("layouts.editor.width"),
              height: t("layouts.editor.height"),
              rotation: t("layouts.editor.rotation"),
              label: t("layouts.editor.label"),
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
            }}
          />
        ) : (
          <LayoutPreview document={document} label={label} />
        )}
      </div>
    </div>
  );
}
