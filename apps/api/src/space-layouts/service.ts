import {
  type CreateSpaceLayoutInput,
  type CreateSpaceLayoutResponse,
  type SpaceLayout,
  type SpaceLayoutVersion,
  type SpaceLayoutsResponse,
  type SpaceLayoutVersionResponse,
  type SaveSpaceLayoutDocumentInput,
  spaceLayoutVersionResponseSchema,
  createSpaceLayoutResponseSchema,
  type PublishSpaceLayoutVersionInput,
  layoutPublishIssues,
} from "@ticketing/contracts";
import {
  isForeignKeyViolation,
  spaceLayouts,
  spaceLayoutVersions,
  spaces,
  type Db,
} from "@ticketing/db";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getSpace } from "../spaces/service.ts";
import { NotFoundError, ConflictError, UnprocessableError } from "../errors.ts";

const layoutColumns = {
  id: spaceLayouts.id,
  organizationId: spaceLayouts.organizationId,
  spaceId: spaceLayouts.spaceId,
  name: spaceLayouts.name,
} satisfies Record<keyof SpaceLayout, unknown>;

const versionColumns = {
  id: spaceLayoutVersions.id,
  organizationId: spaceLayoutVersions.organizationId,
  layoutId: spaceLayoutVersions.layoutId,
  version: spaceLayoutVersions.version,
  status: spaceLayoutVersions.status,
  width: spaceLayoutVersions.width,
  height: spaceLayoutVersions.height,
  document: spaceLayoutVersions.document,
  revision: spaceLayoutVersions.revision,
} satisfies Record<keyof SpaceLayoutVersion, unknown>;

type SpaceLayoutVersionParams = {
  organizationId: string;
  venueId: string;
  spaceId: string;
  layoutId: string;
  versionId: string;
};

export async function getSpaceLayoutVersion(
  db: Db,
  params: SpaceLayoutVersionParams,
): Promise<SpaceLayoutVersionResponse | null> {
  const [row] = await db
    .select({ layout: layoutColumns, version: versionColumns })
    .from(spaceLayoutVersions)
    .innerJoin(
      spaceLayouts,
      and(
        eq(spaceLayouts.id, spaceLayoutVersions.layoutId),
        eq(spaceLayouts.organizationId, spaceLayoutVersions.organizationId),
      ),
    )
    .innerJoin(
      spaces,
      and(
        eq(spaces.id, spaceLayouts.spaceId),
        eq(spaces.organizationId, spaceLayouts.organizationId),
      ),
    )
    .where(
      and(
        eq(spaceLayoutVersions.id, params.versionId),
        eq(spaceLayouts.id, params.layoutId),
        eq(spaceLayouts.organizationId, params.organizationId),
        eq(spaces.id, params.spaceId),
        eq(spaces.venueId, params.venueId),
      ),
    )
    .limit(1);

  return row ? spaceLayoutVersionResponseSchema.parse(row) : null;
}

export async function saveSpaceLayoutDocument(
  db: Db,
  params: SpaceLayoutVersionParams,
  input: SaveSpaceLayoutDocumentInput,
): Promise<SpaceLayoutVersionResponse> {
  const current = await getSpaceLayoutVersion(db, params);

  if (!current) {
    throw new NotFoundError(
      "layout-version-not-found",
      "Layout version not found",
    );
  }

  if (current.version.status !== "draft") {
    throw new ConflictError(
      "layout-version-not-draft",
      "Only drafts can be edited",
    );
  }

  const { document, expectedRevision } = input;

  const [saved] = await db
    .update(spaceLayoutVersions)
    .set({
      document,
      // The drawing owns its size; the row's copy follows it in the same
      // statement, so the two can never disagree.
      width: document.width,
      height: document.height,
      revision: sql`${spaceLayoutVersions.revision} + 1`,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(spaceLayoutVersions.id, params.versionId),
        eq(spaceLayoutVersions.organizationId, params.organizationId),
        eq(spaceLayoutVersions.layoutId, params.layoutId),
        eq(spaceLayoutVersions.status, "draft"),
        eq(spaceLayoutVersions.revision, expectedRevision),
      ),
    )
    .returning(versionColumns);

  if (!saved) {
    throw new ConflictError(
      "layout-version-changed",
      "The layout version changed since it was opened",
    );
  }

  return spaceLayoutVersionResponseSchema.parse({
    layout: current.layout,
    version: saved,
  });
}

export async function publishSpaceLayoutVersion(
  db: Db,
  params: SpaceLayoutVersionParams,
  input: PublishSpaceLayoutVersionInput,
): Promise<SpaceLayoutVersionResponse> {
  const current = await getSpaceLayoutVersion(db, params);
  if (!current) {
    throw new NotFoundError(
      "layout-version-not-found",
      "Layout version not found",
    );
  }
  if (current.version.status !== "draft") {
    throw new ConflictError(
      "layout-version-not-draft",
      "Layout version is not draft",
    );
  }
  if (current.version.revision !== input.expectedRevision) {
    throw new ConflictError("layout-version-changed", "Layout version changed");
  }

  const document = current.version.document;
  const issues = document
    ? layoutPublishIssues(document)
    : [{ code: "no-sellable-elements" } as const];
  if (issues.length > 0) {
    throw new UnprocessableError(
      "layout-not-publishable",
      "Layout not publishable",
      undefined,
      issues.map((issue) => ({
        field: "elementId" in issue ? issue.elementId : "",
        message: issue.code,
      })),
    );
  }

  const [published] = await db
    .update(spaceLayoutVersions)
    .set({
      status: "published",
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(spaceLayoutVersions.id, params.versionId),
        eq(spaceLayoutVersions.organizationId, params.organizationId),
        eq(spaceLayoutVersions.layoutId, params.layoutId),
        eq(spaceLayoutVersions.status, "draft"),
        eq(spaceLayoutVersions.revision, input.expectedRevision),
      ),
    )
    .returning(versionColumns);

  if (!published) {
    throw new ConflictError(
      "layout-version-changed",
      "The layout version changed since it was opened",
    );
  }

  return spaceLayoutVersionResponseSchema.parse({
    layout: current.layout,
    version: published,
  });
}

export async function listSpaceLayouts(
  db: Db,
  params: { organizationId: string; venueId: string; spaceId: string },
): Promise<SpaceLayoutsResponse> {
  const space = await getSpace(db, params);
  if (!space) throw new NotFoundError("space-not-found", "Space not found");

  function versionSummary(status: "draft" | "published") {
    return db
      .select({
        id: spaceLayoutVersions.id,
        version: spaceLayoutVersions.version,
      })
      .from(spaceLayoutVersions)
      .where(
        and(
          eq(spaceLayoutVersions.organizationId, spaceLayouts.organizationId),
          eq(spaceLayoutVersions.layoutId, spaceLayouts.id),
          eq(spaceLayoutVersions.status, status),
        ),
      )
      .orderBy(desc(spaceLayoutVersions.version))
      .limit(1);
  }

  const draft = versionSummary("draft").as("draft_version");
  const published = versionSummary("published").as("published_version");

  return await db
    .select({
      ...layoutColumns,
      draftVersion: { id: draft.id, version: draft.version },
      latestPublishedVersion: { id: published.id, version: published.version },
    })
    .from(spaceLayouts)
    .leftJoinLateral(draft, sql`true`)
    .leftJoinLateral(published, sql`true`)
    .where(
      and(
        eq(spaceLayouts.organizationId, params.organizationId),
        eq(spaceLayouts.spaceId, params.spaceId),
      ),
    )
    .orderBy(asc(spaceLayouts.name), asc(spaceLayouts.id));
}

export async function createSpaceLayout(
  db: Db,
  input: CreateSpaceLayoutInput & {
    organizationId: string;
    venueId: string;
    spaceId: string;
  },
): Promise<CreateSpaceLayoutResponse> {
  const space = await getSpace(db, {
    organizationId: input.organizationId,
    venueId: input.venueId,
    spaceId: input.spaceId,
  });

  if (!space) throw new NotFoundError("space-not-found", "Space not found");

  try {
    return await db.transaction(async (tx) => {
      const [insertedSpaceLayout] = await tx
        .insert(spaceLayouts)
        .values({
          organizationId: input.organizationId,
          spaceId: input.spaceId,
          name: input.name,
        })
        .returning(layoutColumns);

      if (!insertedSpaceLayout)
        throw new Error("spaceLayout: insert returned no row");

      const [insertedSpaceLayoutVersion] = await tx
        .insert(spaceLayoutVersions)
        .values({
          organizationId: input.organizationId,
          layoutId: insertedSpaceLayout.id,
          version: 1,
          status: "draft",
          width: input.width,
          height: input.height,
        })
        .returning(versionColumns);

      if (!insertedSpaceLayoutVersion)
        throw new Error("spaceLayoutVersions: insert returned no row");

      return createSpaceLayoutResponseSchema.parse({
        layout: insertedSpaceLayout,
        version: insertedSpaceLayoutVersion,
      });
    });
  } catch (err) {
    // The space may disappear between the lookup and the insert.
    if (isForeignKeyViolation(err, "space_layouts_space_fk")) {
      throw new NotFoundError("space-not-found", "Space not found");
    }
    throw err;
  }
}
