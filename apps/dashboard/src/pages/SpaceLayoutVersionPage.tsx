import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  slugify,
  type SaveSpaceLayoutDocumentInput,
  type UserOrganization,
} from "@ticketing/contracts";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useOutletContext, useParams } from "react-router";
import { ApiError } from "../api/client.ts";
import { describeError } from "../api/errors.ts";
import {
  getSpaceLayoutVersion,
  publishSpaceLayoutVersion,
  saveSpaceLayoutDocument,
  spaceLayoutKeys,
  spaceLayoutVersionQuery,
} from "../api/space-layouts.ts";
import { PageHeader } from "../components/PageHeader.tsx";
import { LayoutVersionDrawing } from "../features/space-layouts/LayoutVersionDrawing.tsx";

export function SpaceLayoutVersionPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  // Bumped to remount the editor on the latest server version.
  const [reloads, setReloads] = useState(0);

  const { organization } = useOutletContext<{
    organization: UserOrganization;
  }>();

  const { venueId, spaceId, layoutId, versionId } = useParams();

  if (!venueId || !spaceId || !layoutId || !versionId)
    throw new Error("layout version route params missing");

  const versionQuery = spaceLayoutVersionQuery(
    organization.id,
    venueId,
    spaceId,
    layoutId,
    versionId,
  );
  const detail = useQuery(versionQuery);

  const back = (
    <Link
      to={`/organizations/${organization.id}/venues/${venueId}?space=${spaceId}`}
    >
      {t("layouts.backToList")}
    </Link>
  );
  if (detail.isPending)
    return (
      <>
        {back}
        <p>{t("common.loading")}</p>
      </>
    );
  if (detail.isError)
    return (
      <>
        {back}
        <p role="alert">
          {detail.error instanceof ApiError && detail.error.status === 404
            ? t("layouts.notFound")
            : describeError(detail.error, t)}
        </p>
      </>
    );

  const { layout, version } = detail.data;

  const handleSave = async (input: SaveSpaceLayoutDocumentInput) => {
    const saved = await saveSpaceLayoutDocument(
      organization.id,
      venueId,
      spaceId,
      layoutId,
      versionId,
      input,
    );
    queryClient.setQueryData(versionQuery.queryKey, saved);
    return saved.version.revision;
  };

  const handlePublish = async (expectedRevision: number) => {
    const published = await publishSpaceLayoutVersion(
      organization.id,
      venueId,
      spaceId,
      layoutId,
      versionId,
      { expectedRevision },
    );
    queryClient.setQueryData(versionQuery.queryKey, published);
    // The list shows each layout's draft and published versions.
    void queryClient.invalidateQueries({
      queryKey: spaceLayoutKeys.list(organization.id, venueId, spaceId),
    });
  };

  // Fetched directly, not through the query: a failed refetch would put the
  // query in its error state and unmount the drawing the user still has open.
  const handleReload = async () => {
    const latest = await getSpaceLayoutVersion(
      organization.id,
      venueId,
      spaceId,
      layoutId,
      versionId,
    );
    queryClient.setQueryData(versionQuery.queryKey, latest);
    setReloads((count) => count + 1);
  };

  return (
    <>
      {back}
      <PageHeader
        title={layout.name}
        description={`${t("layouts.version", { n: version.version })} · ${t(`layouts.status.${version.status}`)} · ${version.width} × ${version.height}`}
      />
      <LayoutVersionDrawing
        // Not keyed by size: saving a resized drawing must keep the editor and
        // its undo history.
        key={`${organization.id}:${version.id}:${reloads}`}
        fileName={`${slugify(layout.name) || "layout"}-v${version.version}.json`}
        version={version}
        onSave={handleSave}
        onPublish={handlePublish}
        onReload={handleReload}
        canEdit={organization.role === "owner" || organization.role === "admin"}
        label={t("layouts.drawingLabel", {
          name: layout.name,
          n: version.version,
        })}
      />
    </>
  );
}
