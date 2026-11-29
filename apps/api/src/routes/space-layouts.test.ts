import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import {
  createSpaceLayoutResponseSchema,
  problemSchema,
  spaceLayoutsResponseSchema,
  spaceLayoutVersionResponseSchema,
  spaceSchema,
  venueSchema,
} from "@ticketing/contracts";
import { spaceLayouts, spaceLayoutVersions } from "@ticketing/db";
import { eq } from "drizzle-orm";
import {
  createOrg,
  mustAddMember,
  signUp,
  startApp,
  type Actor,
  type TestApp,
} from "../testing/harness.ts";

let app: TestApp;
let owner: Actor;
let admin: Actor;
let staff: Actor;
let outsider: Actor;
let org: string;
let venueId: string;
let spaceId: string;
let secondVenueId: string;
let otherSpaceId: string;

async function createLocation(actor: Actor, organizationId: string) {
  const venue = await app.inject({
    method: "POST",
    url: `/organizations/${organizationId}/venues`,
    headers: { cookie: actor.cookie },
    payload: { name: `Venue ${randomUUID()}`, timezone: "Europe/Istanbul" },
  });
  assert.equal(venue.statusCode, 201);
  const venueId = venueSchema.parse(venue.json()).id;
  const space = await app.inject({
    method: "POST",
    url: `/organizations/${organizationId}/venues/${venueId}/spaces`,
    headers: { cookie: actor.cookie },
    payload: { name: "Ana alan" },
  });
  assert.equal(space.statusCode, 201);
  return { venueId, spaceId: spaceSchema.parse(space.json()).id };
}

before(async () => {
  app = await startApp();
  owner = await signUp(app);
  admin = await signUp(app);
  staff = await signUp(app);
  outsider = await signUp(app);
  org = await createOrg(app, owner);
  await mustAddMember(app, owner, org, admin, "admin");
  await mustAddMember(app, owner, org, staff, "staff");
  ({ venueId, spaceId } = await createLocation(owner, org));
  secondVenueId = (await createLocation(owner, org)).venueId;
  const otherOrg = await createOrg(app, outsider);
  otherSpaceId = (await createLocation(outsider, otherOrg)).spaceId;
});

after(() => app.close());

function create(
  actor: Actor | null,
  params: { organizationId?: string; venueId?: string; spaceId?: string } = {},
  body: Record<string, unknown> = {},
) {
  return app.inject({
    method: "POST",
    url: `/organizations/${params.organizationId ?? org}/venues/${params.venueId ?? venueId}/spaces/${params.spaceId ?? spaceId}/layouts`,
    headers: actor ? { cookie: actor.cookie } : {},
    payload: { name: "Tiyatro Düzeni", width: 1200, height: 800, ...body },
  });
}

function list(
  actor: Actor | null,
  params: { organizationId?: string; venueId?: string; spaceId?: string } = {},
) {
  return app.inject({
    method: "GET",
    url: `/organizations/${params.organizationId ?? org}/venues/${params.venueId ?? venueId}/spaces/${params.spaceId ?? spaceId}/layouts`,
    headers: actor ? { cookie: actor.cookie } : {},
  });
}

function detail(
  actor: Actor | null,
  layoutId: string,
  versionId: string,
  params: { organizationId?: string; venueId?: string; spaceId?: string } = {},
) {
  return app.inject({
    method: "GET",
    url: `/organizations/${params.organizationId ?? org}/venues/${params.venueId ?? venueId}/spaces/${params.spaceId ?? spaceId}/layouts/${layoutId}/versions/${versionId}`,
    headers: actor ? { cookie: actor.cookie } : {},
  });
}

test("owner, admin and staff read version details in every lifecycle status", async () => {
  const created = await create(owner);
  assert.equal(created.statusCode, 201);
  const expected = createSpaceLayoutResponseSchema.parse(created.json());
  for (const status of ["draft", "published", "archived"] as const) {
    await app.db
      .update(spaceLayoutVersions)
      .set({ status })
      .where(eq(spaceLayoutVersions.id, expected.version.id));
    for (const actor of [owner, admin, staff]) {
      const res = await detail(actor, expected.layout.id, expected.version.id);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(spaceLayoutVersionResponseSchema.parse(res.json()), {
        layout: expected.layout,
        version: { ...expected.version, status },
      });
    }
  }
});

function stageDrawing(width: number, height: number) {
  return {
    formatVersion: 1,
    width,
    height,
    elements: [
      {
        id: "stage",
        type: "rectangle",
        x: 80,
        y: 40,
        width: 240,
        height: 90,
        rotation: 15,
        label: "Sahne",
        style: {
          fill: "#334155",
          stroke: "#111827",
          strokeWidth: 2,
          textColor: "#ffffff",
        },
      },
      {
        id: "entry",
        type: "text",
        x: 22,
        y: 40,
        text: "Giriş",
        fontSize: 20,
        color: "#123456",
      },
    ],
  };
}

test("version detail returns the stored drawing document", async () => {
  const created = await create(owner);
  assert.equal(created.statusCode, 201);
  const { layout, version } = createSpaceLayoutResponseSchema.parse(
    created.json(),
  );
  const document = stageDrawing(version.width, version.height);
  await app.db
    .update(spaceLayoutVersions)
    .set({ document, revision: 3 })
    .where(eq(spaceLayoutVersions.id, version.id));

  const res = await detail(owner, layout.id, version.id);
  assert.equal(res.statusCode, 200);
  const saved = spaceLayoutVersionResponseSchema.parse(res.json()).version;
  assert.equal(saved.revision, 3);
  assert.deepEqual(saved.document, document);
});

test("a stale save cannot overwrite another user's drawing or advance its revision", async () => {
  const created = await create(owner);
  assert.equal(created.statusCode, 201);
  const { layout, version } = createSpaceLayoutResponseSchema.parse(
    created.json(),
  );
  assert.equal(version.revision, 0);
  const url = `/organizations/${org}/venues/${venueId}/spaces/${spaceId}/layouts/${layout.id}/versions/${version.id}/document`;
  const document = stageDrawing(version.width, version.height);

  const first = await app.inject({
    method: "PUT",
    url,
    headers: { cookie: owner.cookie },
    payload: { document, expectedRevision: 0 },
  });
  assert.equal(first.statusCode, 200);
  const saved = spaceLayoutVersionResponseSchema.parse(first.json()).version;
  assert.equal(saved.revision, 1);
  assert.deepEqual(saved.document, document);

  const stale = await app.inject({
    method: "PUT",
    url,
    headers: { cookie: admin.cookie },
    payload: { document: { ...document, elements: [] }, expectedRevision: 0 },
  });
  assert.equal(stale.statusCode, 409);
  assert.equal(
    problemSchema.parse(stale.json()).type,
    "/problems/layout-version-changed",
  );

  const current = await detail(owner, layout.id, version.id);
  assert.equal(current.statusCode, 200);
  assert.deepEqual(
    spaceLayoutVersionResponseSchema.parse(current.json()).version,
    saved,
  );
});

function save(
  actor: Actor | null,
  layoutId: string,
  versionId: string,
  payload: unknown,
  params: { organizationId?: string; venueId?: string; spaceId?: string } = {},
) {
  return app.inject({
    method: "PUT",
    url: `/organizations/${params.organizationId ?? org}/venues/${params.venueId ?? venueId}/spaces/${params.spaceId ?? spaceId}/layouts/${layoutId}/versions/${versionId}/document`,
    headers: actor ? { cookie: actor.cookie } : {},
    payload: payload as Record<string, unknown>,
  });
}

async function createDraft() {
  const created = await create(owner);
  assert.equal(created.statusCode, 201);
  return createSpaceLayoutResponseSchema.parse(created.json());
}

// A rejected save must leave the row exactly as it was created.
async function assertUntouched(versionId: string) {
  const [row] = await app.db
    .select({
      document: spaceLayoutVersions.document,
      revision: spaceLayoutVersions.revision,
    })
    .from(spaceLayoutVersions)
    .where(eq(spaceLayoutVersions.id, versionId));
  assert.deepEqual(row, { document: null, revision: 0 });
}

test("saving a drawing requires a session and the owner or admin role", async () => {
  const { layout, version } = await createDraft();
  const payload = {
    document: stageDrawing(version.width, version.height),
    expectedRevision: 0,
  };
  for (const [actor, status, type] of [
    [null, 401, "/problems/unauthenticated"],
    [staff, 403, "/problems/insufficient-role"],
    [outsider, 404, "/problems/organization-not-found"],
  ] as const) {
    const res = await save(actor, layout.id, version.id, payload);
    assert.equal(res.statusCode, status);
    assert.equal(problemSchema.parse(res.json()).type, type);
  }
  await assertUntouched(version.id);
});

test("published and archived versions reject saves", async () => {
  const { layout, version } = await createDraft();
  const payload = {
    document: stageDrawing(version.width, version.height),
    expectedRevision: 0,
  };
  for (const status of ["published", "archived"] as const) {
    await app.db
      .update(spaceLayoutVersions)
      .set({ status })
      .where(eq(spaceLayoutVersions.id, version.id));
    const res = await save(owner, layout.id, version.id, payload);
    assert.equal(res.statusCode, 409, status);
    assert.equal(
      problemSchema.parse(res.json()).type,
      "/problems/layout-version-not-draft",
    );
  }
  await assertUntouched(version.id);
});

test("saving a drawing with a new size resizes its version", async () => {
  const { layout, version } = await createDraft();
  const document = stageDrawing(version.width + 400, version.height - 100);

  const res = await save(owner, layout.id, version.id, {
    document,
    expectedRevision: 0,
  });
  assert.equal(res.statusCode, 200);
  const saved = spaceLayoutVersionResponseSchema.parse(res.json()).version;
  assert.equal(saved.width, version.width + 400);
  assert.equal(saved.height, version.height - 100);
  assert.deepEqual(saved.document, document);

  // A stale save must not resize the version either.
  const stale = await save(admin, layout.id, version.id, {
    document: stageDrawing(10, 10),
    expectedRevision: 0,
  });
  assert.equal(stale.statusCode, 409);
  const current = await detail(owner, layout.id, version.id);
  assert.deepEqual(
    spaceLayoutVersionResponseSchema.parse(current.json()).version,
    saved,
  );
});

test("invalid drawings and revisions return validation errors without saving", async () => {
  const { layout, version } = await createDraft();
  const valid = stageDrawing(version.width, version.height);
  const [stage, entry] = valid.elements;
  assert.ok(stage && entry);
  const withElements = (elements: unknown[]) => ({ ...valid, elements });
  for (const [name, payload, field] of [
    [
      "unsupported format version",
      { document: { ...valid, formatVersion: 2 }, expectedRevision: 0 },
      "document/formatVersion",
    ],
    [
      "zero width",
      { document: { ...valid, width: 0 }, expectedRevision: 0 },
      "document/width",
    ],
    [
      "width beyond the integer column",
      { document: { ...valid, width: 2_147_483_648 }, expectedRevision: 0 },
      "document/width",
    ],
    [
      "unknown document key",
      { document: { ...valid, zoom: 2 }, expectedRevision: 0 },
      "document",
    ],
    [
      "duplicate element id",
      {
        document: withElements([stage, { ...entry, id: stage.id }]),
        expectedRevision: 0,
      },
      "document/elements/1/id",
    ],
    [
      "unknown element type",
      {
        document: withElements([{ ...stage, type: "seat" }]),
        expectedRevision: 0,
      },
      "document/elements/0/type",
    ],
    [
      "unknown element key",
      {
        document: withElements([{ ...stage, price: 100 }]),
        expectedRevision: 0,
      },
      "document/elements/0",
    ],
    [
      "rotation outside [0, 360)",
      {
        document: withElements([{ ...stage, rotation: 360 }]),
        expectedRevision: 0,
      },
      "document/elements/0/rotation",
    ],
    [
      "non-positive width",
      {
        document: withElements([{ ...stage, width: 0 }]),
        expectedRevision: 0,
      },
      "document/elements/0/width",
    ],
    [
      "malformed color",
      {
        document: withElements([{ ...entry, color: "red" }]),
        expectedRevision: 0,
      },
      "document/elements/0/color",
    ],
    [
      "custom type outside the platform's list",
      {
        document: withElements([{ ...stage, customType: "vip" }]),
        expectedRevision: 0,
      },
      "document/elements/0/customType",
    ],
    [
      "empty custom type",
      {
        document: withElements([{ ...stage, customType: "" }]),
        expectedRevision: 0,
      },
      "document/elements/0/customType",
    ],
    [
      "blank custom type",
      {
        document: withElements([{ ...entry, customType: "  " }]),
        expectedRevision: 0,
      },
      "document/elements/0/customType",
    ],
    [
      "negative revision",
      { document: valid, expectedRevision: -1 },
      "expectedRevision",
    ],
    ["missing revision", { document: valid }, "expectedRevision"],
    ["missing document", { expectedRevision: 0 }, "document"],
  ] as const) {
    const res = await save(owner, layout.id, version.id, payload);
    assert.equal(res.statusCode, 400, name);
    const problem = problemSchema.parse(res.json());
    assert.equal(problem.type, "/problems/validation", name);
    assert.ok(
      problem.errors?.some((error) => error.field === field),
      `${name}: expected an error on ${field}, got ${JSON.stringify(problem.errors)}`,
    );
  }
  await assertUntouched(version.id);
});

test("a drawing keeps its elements' custom types through save and read", async () => {
  const { layout, version } = await createDraft();
  const drawing = stageDrawing(version.width, version.height);
  const [stage, entry] = drawing.elements;
  assert.ok(stage && entry);
  // One tagged rectangle, one tagged text; the API stores the tag as given.
  const document = {
    ...drawing,
    elements: [
      { ...stage, customType: "area" },
      { ...entry, customType: "seat" },
    ],
  };

  const saved = await save(owner, layout.id, version.id, {
    document,
    expectedRevision: 0,
  });
  assert.equal(saved.statusCode, 200);

  const res = await detail(owner, layout.id, version.id);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    spaceLayoutVersionResponseSchema.parse(res.json()).version.document,
    document,
  );
});

test("saving rejects missing and mismatched path relationships", async () => {
  const { layout, version } = await createDraft();
  const other = await createDraft();
  const payload = {
    document: stageDrawing(version.width, version.height),
    expectedRevision: 0,
  };
  const responses = [
    await save(owner, randomUUID(), version.id, payload),
    await save(owner, layout.id, randomUUID(), payload),
    await save(owner, other.layout.id, version.id, payload),
    await save(owner, layout.id, version.id, payload, {
      spaceId: otherSpaceId,
    }),
    await save(owner, layout.id, version.id, payload, {
      spaceId: randomUUID(),
    }),
    await save(owner, layout.id, version.id, payload, {
      venueId: secondVenueId,
    }),
  ];
  for (const res of responses) {
    assert.equal(res.statusCode, 404);
    assert.equal(
      problemSchema.parse(res.json()).type,
      "/problems/layout-version-not-found",
    );
  }
  await assertUntouched(version.id);
  await assertUntouched(other.version.id);
});

function publish(
  actor: Actor | null,
  layoutId: string,
  versionId: string,
  payload: unknown,
  params: { venueId?: string; spaceId?: string } = {},
) {
  return app.inject({
    method: "POST",
    url: `/organizations/${org}/venues/${params.venueId ?? venueId}/spaces/${params.spaceId ?? spaceId}/layouts/${layoutId}/versions/${versionId}/publish`,
    headers: actor ? { cookie: actor.cookie } : {},
    payload: payload as Record<string, unknown>,
  });
}

// One seat per label, each with its own id, so a test controls exactly which
// labels are empty or clash.
function seatDrawing(labels: string[]) {
  return {
    formatVersion: 1,
    width: 1200,
    height: 800,
    elements: labels.map((label, index) => ({
      id: `seat-${index}`,
      type: "rectangle",
      x: 40 + index * 40,
      y: 40,
      width: 30,
      height: 30,
      rotation: 0,
      label,
      style: {
        fill: "#e2e8f0",
        stroke: "#111827",
        strokeWidth: 1,
        textColor: "#111827",
      },
      customType: "seat",
    })),
  };
}

// A draft whose drawing was saved once, so its revision is 1.
async function createDrawnDraft(document: unknown) {
  const draft = await createDraft();
  const saved = await save(owner, draft.layout.id, draft.version.id, {
    document,
    expectedRevision: 0,
  });
  assert.equal(saved.statusCode, 200);
  return draft;
}

async function storedVersion(versionId: string) {
  const [row] = await app.db
    .select({
      status: spaceLayoutVersions.status,
      document: spaceLayoutVersions.document,
      revision: spaceLayoutVersions.revision,
    })
    .from(spaceLayoutVersions)
    .where(eq(spaceLayoutVersions.id, versionId));
  return row;
}

test("owner and admin publish a draft, which then accepts no more changes", async () => {
  for (const actor of [owner, admin]) {
    const document = seatDrawing(["A1", "A2"]);
    const { layout, version } = await createDrawnDraft(document);

    const res = await publish(actor, layout.id, version.id, {
      expectedRevision: 1,
    });
    assert.equal(res.statusCode, 200);
    const published = spaceLayoutVersionResponseSchema.parse(
      res.json(),
    ).version;
    assert.equal(published.status, "published");
    // Publishing is not an edit: the drawing and its revision stay as saved.
    assert.equal(published.revision, 1);
    assert.deepEqual(published.document, document);
    assert.deepEqual(await storedVersion(version.id), {
      status: "published",
      document,
      revision: 1,
    });

    const again = await publish(actor, layout.id, version.id, {
      expectedRevision: 1,
    });
    const edit = await save(actor, layout.id, version.id, {
      document: seatDrawing(["B1"]),
      expectedRevision: 1,
    });
    for (const rejected of [again, edit]) {
      assert.equal(rejected.statusCode, 409);
      assert.equal(
        problemSchema.parse(rejected.json()).type,
        "/problems/layout-version-not-draft",
      );
    }
    assert.deepEqual((await storedVersion(version.id))?.document, document);
  }
});

test("publishing requires a session and the owner or admin role", async () => {
  const { layout, version } = await createDrawnDraft(seatDrawing(["A1"]));
  for (const [actor, status, type] of [
    [null, 401, "/problems/unauthenticated"],
    [staff, 403, "/problems/insufficient-role"],
    [outsider, 404, "/problems/organization-not-found"],
  ] as const) {
    const res = await publish(actor, layout.id, version.id, {
      expectedRevision: 1,
    });
    assert.equal(res.statusCode, status);
    assert.equal(problemSchema.parse(res.json()).type, type);
  }
  assert.equal((await storedVersion(version.id))?.status, "draft");
});

test("a drawing that cannot be sold is not published and every reason is listed", async () => {
  const noSellable = [{ field: "", message: "no-sellable-elements" }];
  const cases = [
    // Never drawn: there is no document at all.
    { document: null, errors: noSellable },
    // Only decoration.
    { document: stageDrawing(1200, 800), errors: noSellable },
    {
      document: seatDrawing(["A1", " ", "A1", "A2"]),
      errors: [
        { field: "seat-0", message: "duplicate-label" },
        { field: "seat-1", message: "empty-label" },
        { field: "seat-2", message: "duplicate-label" },
      ],
    },
  ];
  for (const { document, errors } of cases) {
    const { layout, version } = document
      ? await createDrawnDraft(document)
      : await createDraft();
    const expectedRevision = document ? 1 : 0;

    const res = await publish(owner, layout.id, version.id, {
      expectedRevision,
    });
    assert.equal(res.statusCode, 422);
    const problem = problemSchema.parse(res.json());
    assert.equal(problem.type, "/problems/layout-not-publishable");
    const byField = (a: { field: string }, b: { field: string }) =>
      a.field.localeCompare(b.field);
    assert.deepEqual(problem.errors?.toSorted(byField), errors);
    assert.deepEqual(await storedVersion(version.id), {
      status: "draft",
      document,
      revision: expectedRevision,
    });
  }
});

test("a stale publish is a conflict, even when the newer drawing has problems", async () => {
  // The user decided to publish revision 0; what is stored is revision 1, a
  // drawing they have not seen. Its problems are not theirs to read.
  for (const document of [seatDrawing(["A1"]), seatDrawing(["A1", "A1"])]) {
    const { layout, version } = await createDrawnDraft(document);
    const res = await publish(owner, layout.id, version.id, {
      expectedRevision: 0,
    });
    assert.equal(res.statusCode, 409);
    assert.equal(
      problemSchema.parse(res.json()).type,
      "/problems/layout-version-changed",
    );
    assert.equal((await storedVersion(version.id))?.status, "draft");
  }
});

test("a save racing a publish never changes what was published", async () => {
  for (let round = 0; round < 10; round++) {
    const checked = seatDrawing(["A1", "A2"]);
    const { layout, version } = await createDrawnDraft(checked);
    // The racing edit would not pass the publish check.
    const unchecked = seatDrawing(["A1", "A1"]);

    const [published, saved] = await Promise.all([
      publish(owner, layout.id, version.id, { expectedRevision: 1 }),
      save(admin, layout.id, version.id, {
        document: unchecked,
        expectedRevision: 1,
      }),
    ]);

    const stored = await storedVersion(version.id);
    if (published.statusCode === 200) {
      assert.equal(saved.statusCode, 409);
      assert.deepEqual(stored, {
        status: "published",
        document: checked,
        revision: 1,
      });
    } else {
      assert.equal(published.statusCode, 409);
      assert.equal(saved.statusCode, 200);
      assert.deepEqual(stored, {
        status: "draft",
        document: unchecked,
        revision: 2,
      });
    }
  }
});

test("publishing validates its body", async () => {
  const { layout, version } = await createDrawnDraft(seatDrawing(["A1"]));
  for (const payload of [
    {},
    { expectedRevision: -1 },
    { expectedRevision: 1.5 },
    { expectedRevision: "1" },
    { expectedRevision: 1, document: seatDrawing(["B1"]) },
  ]) {
    const res = await publish(owner, layout.id, version.id, payload);
    assert.equal(res.statusCode, 400, JSON.stringify(payload).slice(0, 60));
    assert.equal(problemSchema.parse(res.json()).type, "/problems/validation");
  }
  assert.equal((await storedVersion(version.id))?.status, "draft");
});

test("publishing rejects missing and mismatched path relationships", async () => {
  const { layout, version } = await createDrawnDraft(seatDrawing(["A1"]));
  const other = await createDrawnDraft(seatDrawing(["A1"]));
  const payload = { expectedRevision: 1 };
  const responses = [
    await publish(owner, randomUUID(), version.id, payload),
    await publish(owner, layout.id, randomUUID(), payload),
    await publish(owner, other.layout.id, version.id, payload),
    await publish(owner, layout.id, version.id, payload, {
      spaceId: otherSpaceId,
    }),
    await publish(owner, layout.id, version.id, payload, {
      venueId: secondVenueId,
    }),
  ];
  for (const res of responses) {
    assert.equal(res.statusCode, 404);
    assert.equal(
      problemSchema.parse(res.json()).type,
      "/problems/layout-version-not-found",
    );
  }
  assert.equal((await storedVersion(version.id))?.status, "draft");
  assert.equal((await storedVersion(other.version.id))?.status, "draft");
});

test("version detail requires a session and hides another organization's data", async () => {
  const created = await create(owner);
  assert.equal(created.statusCode, 201);
  const { layout, version } = createSpaceLayoutResponseSchema.parse(
    created.json(),
  );
  const anonymous = await detail(null, layout.id, version.id);
  assert.equal(anonymous.statusCode, 401);
  problemSchema.parse(anonymous.json());
  const res = await detail(outsider, layout.id, version.id);
  assert.equal(res.statusCode, 404);
  assert.equal(
    problemSchema.parse(res.json()).type,
    "/problems/organization-not-found",
  );
});

test("version detail rejects missing and mismatched path relationships", async () => {
  const first = await create(owner);
  const second = await create(owner);
  assert.equal(first.statusCode, 201);
  assert.equal(second.statusCode, 201);
  const { layout, version } = createSpaceLayoutResponseSchema.parse(
    first.json(),
  );
  const other = createSpaceLayoutResponseSchema.parse(second.json());
  const responses = [
    await detail(owner, randomUUID(), version.id),
    await detail(owner, layout.id, randomUUID()),
    await detail(owner, other.layout.id, version.id),
    await detail(owner, layout.id, version.id, { spaceId: otherSpaceId }),
    await detail(owner, layout.id, version.id, { spaceId: randomUUID() }),
    await detail(owner, layout.id, version.id, { venueId: secondVenueId }),
  ];
  for (const res of responses) {
    assert.equal(res.statusCode, 404);
    assert.equal(
      problemSchema.parse(res.json()).type,
      "/problems/layout-version-not-found",
    );
  }
});

test("version detail validates every URL id", async () => {
  for (const field of [
    "organizationId",
    "venueId",
    "spaceId",
    "layoutId",
    "versionId",
  ] as const) {
    const ids = {
      organizationId: org,
      venueId,
      spaceId,
      layoutId: randomUUID(),
      versionId: randomUUID(),
      [field]: "invalid",
    };
    const res = await detail(owner, ids.layoutId, ids.versionId, ids);
    assert.equal(res.statusCode, 400);
    assert.ok(
      problemSchema
        .parse(res.json())
        .errors?.some((error) => error.field === field),
    );
  }
});

test("owner, admin and staff list only the selected space's layouts with version summaries", async () => {
  const location = await createLocation(owner, org);
  const first = await create(owner, location, { name: "B".repeat(2) });
  const second = await create(owner, location, { name: "A".repeat(2) });
  assert.equal(first.statusCode, 201);
  assert.equal(second.statusCode, 201);
  const b = createSpaceLayoutResponseSchema.parse(first.json());
  const a = createSpaceLayoutResponseSchema.parse(second.json());
  await app.db
    .update(spaceLayoutVersions)
    .set({ status: "published" })
    .where(eq(spaceLayoutVersions.id, b.version.id));
  const [latest] = await app.db
    .insert(spaceLayoutVersions)
    .values({
      organizationId: org,
      layoutId: b.layout.id,
      version: 2,
      status: "published",
      width: 1200,
      height: 800,
    })
    .returning({ id: spaceLayoutVersions.id });
  assert.ok(latest);
  const [draft] = await app.db
    .insert(spaceLayoutVersions)
    .values({
      organizationId: org,
      layoutId: b.layout.id,
      version: 3,
      status: "draft",
      width: 1200,
      height: 800,
    })
    .returning({ id: spaceLayoutVersions.id });
  assert.ok(draft);
  await app.db.insert(spaceLayoutVersions).values({
    organizationId: org,
    layoutId: b.layout.id,
    version: 4,
    status: "archived",
    width: 1200,
    height: 800,
  });

  for (const actor of [owner, admin, staff]) {
    const res = await list(actor, location);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(spaceLayoutsResponseSchema.parse(res.json()), [
      {
        ...a.layout,
        draftVersion: { id: a.version.id, version: 1 },
        latestPublishedVersion: null,
      },
      {
        ...b.layout,
        draftVersion: { id: draft.id, version: 3 },
        latestPublishedVersion: { id: latest.id, version: 2 },
      },
    ]);
  }
});

test("an existing space without layouts returns an empty list", async () => {
  const location = await createLocation(owner, org);
  const res = await list(owner, location);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(spaceLayoutsResponseSchema.parse(res.json()), []);
});

test("layout listing requires a session and hides other organizations", async () => {
  const anonymous = await list(null);
  assert.equal(anonymous.statusCode, 401);
  problemSchema.parse(anonymous.json());
  const res = await list(outsider);
  assert.equal(res.statusCode, 404);
  assert.equal(
    problemSchema.parse(res.json()).type,
    "/problems/organization-not-found",
  );
});

test("listing rejects missing, wrong-venue and other-tenant spaces", async () => {
  for (const params of [
    { spaceId: randomUUID() },
    { venueId: secondVenueId },
    { venueId: randomUUID() },
    { spaceId: otherSpaceId },
  ]) {
    const res = await list(owner, params);
    assert.equal(res.statusCode, 404);
    assert.equal(
      problemSchema.parse(res.json()).type,
      "/problems/space-not-found",
    );
  }
});

test("listing validates all URL ids", async () => {
  for (const field of ["organizationId", "venueId", "spaceId"] as const) {
    const res = await list(owner, { [field]: "invalid" });
    assert.equal(res.statusCode, 400);
    assert.ok(
      problemSchema
        .parse(res.json())
        .errors?.some((error) => error.field === field),
    );
  }
});

test("owner and admin create a layout with a persisted first draft", async () => {
  for (const actor of [owner, admin]) {
    const res = await create(actor, {}, { name: "  Tiyatro Düzeni  " });
    assert.equal(res.statusCode, 201);
    const { layout, version } = createSpaceLayoutResponseSchema.parse(
      res.json(),
    );
    assert.equal(layout.name, "Tiyatro Düzeni");
    assert.equal(layout.organizationId, org);
    assert.equal(layout.spaceId, spaceId);
    assert.equal(version.organizationId, org);
    assert.equal(version.layoutId, layout.id);
    assert.equal(version.version, 1);
    assert.equal(version.status, "draft");
    assert.equal(version.width, 1200);
    assert.equal(version.height, 800);
    assert.equal(version.document, null);
    assert.equal(version.revision, 0);
    const layouts = await app.db
      .select()
      .from(spaceLayouts)
      .where(eq(spaceLayouts.id, layout.id));
    const versions = await app.db
      .select()
      .from(spaceLayoutVersions)
      .where(eq(spaceLayoutVersions.layoutId, layout.id));
    assert.equal(layouts.length, 1);
    assert.equal(versions.length, 1);
    assert.equal(versions[0]?.id, version.id);
  }
});

test("layout creation requires authentication and owner or admin role", async () => {
  for (const [actor, status] of [
    [null, 401],
    [staff, 403],
  ] as const) {
    const res = await create(actor);
    assert.equal(res.statusCode, status);
    problemSchema.parse(res.json());
  }
});

test("outsiders cannot create layouts through another organization", async () => {
  const res = await create(outsider);
  assert.equal(res.statusCode, 404);
  assert.equal(
    problemSchema.parse(res.json()).type,
    "/problems/organization-not-found",
  );
});

test("missing, wrong-venue and other-tenant spaces return the same 404", async () => {
  for (const params of [
    { spaceId: randomUUID() },
    { venueId: secondVenueId },
    { venueId: randomUUID() },
    { spaceId: otherSpaceId },
  ]) {
    const res = await create(owner, params);
    assert.equal(res.statusCode, 404);
    assert.equal(
      problemSchema.parse(res.json()).type,
      "/problems/space-not-found",
    );
  }
});

test("invalid body fields return validation errors without creating a layout", async () => {
  for (const [field, value] of [
    ["name", " "],
    ["name", "x"],
    ["name", "x".repeat(201)],
    ["width", 0],
    ["width", -1],
    ["width", 1.5],
    ["width", 2_147_483_648],
    ["height", 0],
    ["height", "800"],
    ["height", null],
  ] as const) {
    const name = `Invalid ${randomUUID()}`;
    const res = await create(owner, {}, { name, [field]: value });
    assert.equal(res.statusCode, 400, `${field}: ${value}`);
    assert.ok(
      problemSchema
        .parse(res.json())
        .errors?.some((error) => error.field === field),
    );
    const rows = await app.db
      .select()
      .from(spaceLayouts)
      .where(eq(spaceLayouts.name, field === "name" ? value : name));
    assert.equal(rows.length, 0);
  }
});

test("all URL ids must be valid UUIDs", async () => {
  for (const field of ["organizationId", "venueId", "spaceId"] as const) {
    const res = await create(owner, { [field]: "invalid" });
    assert.equal(res.statusCode, 400);
    assert.ok(
      problemSchema
        .parse(res.json())
        .errors?.some((error) => error.field === field),
    );
  }
});
