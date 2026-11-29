import { expect, test, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { SpaceLayoutVersion } from "@ticketing/contracts";
import { LayoutVersionDrawing } from "./LayoutVersionDrawing.tsx";
import "../../i18n/index.ts";

function version(status: SpaceLayoutVersion["status"]): SpaceLayoutVersion {
  return {
    id: "version",
    organizationId: "organization",
    layoutId: "layout",
    version: 1,
    revision: 0,
    status,
    width: 1600,
    height: 900,
    document: null,
  };
}

test("editable drafts open the real editor with version dimensions and a disabled save button", () => {
  const html = renderToStaticMarkup(
    <LayoutVersionDrawing
      onSave={vi.fn()}
      onReload={vi.fn()}
      onPublish={vi.fn()}
      fileName="plan-v1.json"
      version={version("draft")}
      label="Salon planı"
      canEdit
    />,
  );
  expect(html).toContain('class="le-editor');
  expect(html).toContain('aria-label="Salon planı"');
  expect(html).toContain('width="1600" height="900"');
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Kaydet<\/button>/);
  expect(html).toContain(">Yayınla</button>");
  expect(html).toContain(">JSON içe aktar</button>");
  expect(html).toContain(">JSON dışa aktar</button>");
  expect(html).toMatch(/<input[^>]*type="file"[^>]*hidden/);
  expect(html).toContain("Dikdörtgen çiz");
  expect(html).toContain('aria-label="Geri al"');
  expect(html).toContain('aria-label="Yinele"');
  expect(html).toContain('aria-label="Tam ekran"');
  expect(html).not.toContain(">Geri al</button>");
  expect(html).toContain("Henüz öğe yok.");
  expect(html).not.toContain("Sahne");
});

test("published and archived versions have no editor or editing controls", () => {
  for (const status of ["published", "archived"] as const) {
    const html = renderToStaticMarkup(
      <LayoutVersionDrawing
        onSave={vi.fn()}
        onReload={vi.fn()}
        onPublish={vi.fn()}
        fileName="plan-v1.json"
        version={version(status)}
        label="Salt okunur plan"
        canEdit
      />,
    );
    expect(html).toContain('viewBox="0 0 1600 900"');
    expect(html).toContain("salt okunur");
    expect(html).not.toContain('class="le-editor');
    expect(html).not.toContain("<button");
  }
});

test("users without edit permission see only a preview even for a draft", () => {
  const html = renderToStaticMarkup(
    <LayoutVersionDrawing
      onSave={vi.fn()}
      onReload={vi.fn()}
      onPublish={vi.fn()}
      fileName="plan-v1.json"
      version={version("draft")}
      label="Plan"
      canEdit={false}
    />,
  );
  expect(html).toContain('role="img"');
  expect(html).not.toContain('class="le-editor');
  expect(html).not.toContain("<button");
});

test.each([true, false])(
  "renders the saved drawing when canEdit is %s",
  (canEdit) => {
    const draft = version("draft");
    draft.document = {
      formatVersion: 1,
      width: draft.width,
      height: draft.height,
      elements: [
        {
          type: "rectangle",
          id: "stage",
          label: "Sahne",
          x: 20,
          y: 30,
          width: 200,
          height: 80,
          rotation: 0,
          style: {
            fill: "#334455",
            stroke: "#000000",
            strokeWidth: 1,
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
    const html = renderToStaticMarkup(
      <LayoutVersionDrawing
        onSave={vi.fn()}
        onReload={vi.fn()}
        onPublish={vi.fn()}
        fileName="plan-v1.json"
        version={draft}
        label="Plan"
        canEdit={canEdit}
      />,
    );
    expect(html).toContain(">Sahne</text>");
    expect(html).toContain(">Giriş</text>");
  },
);
