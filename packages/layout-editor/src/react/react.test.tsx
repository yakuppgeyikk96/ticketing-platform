import type { LayoutDocument } from "../core/document.ts";
import { assert, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LayoutPreview, LayoutEditor } from "./index.ts";
import { SelectionOutline } from "./SelectionOutline.tsx";
import { resizeCursor } from "./resizePreview.ts";
import { getRectangleCorner } from "../core/geometry.ts";
import { PositionPanel } from "./PositionPanel.tsx";
import { GridDialog } from "./GridDialog.tsx";
import { SizeDialog } from "./SizeDialog.tsx";
import { MultiSelectionPanel } from "./PositionPanel.tsx";
import { Scene, type SceneInteraction } from "./Scene.tsx";
import { LayerList } from "./LayerList.tsx";

test("localized drawing tools expose selection mode as the initial active tool", () => {
  const html = renderToStaticMarkup(
    <LayoutEditor
      initialDocument={document()}
      label="Editor"
      selectToolLabel="Seç"
      drawRectangleLabel="Dikdörtgen çiz"
    />,
  );
  assert.match(html, /aria-pressed="true"[\s\S]*?Seç<\/button>/);
  assert.match(html, /aria-pressed="false"[\s\S]*?Dikdörtgen çiz<\/button>/);
});

test("the editor exposes a localized add-rectangle action without creating data on render", () => {
  const input = document();
  const before = structuredClone(input);
  const html = renderToStaticMarkup(
    <LayoutEditor
      initialDocument={input}
      label="Editor"
      addRectangleLabel="Dikdörtgen ekle"
    />,
  );
  assert.match(html, /<button type="button">[\s\S]*?Dikdörtgen ekle<\/button>/);
  assert.deepEqual(input, before);
});

test("the localized delete action starts disabled without a selection", () => {
  const html = renderToStaticMarkup(
    <LayoutEditor
      initialDocument={document()}
      label="Editor"
      deleteLabel="Sil"
    />,
  );
  assert.match(html, /<button type="button" disabled="">[\s\S]*?Sil<\/button>/);
});

test("editor places pointer coordinates below the SVG scene", () => {
  const html = renderToStaticMarkup(
    <LayoutEditor
      initialDocument={document()}
      label="Editor"
      cursorLabel="İmleç konumu"
    />,
  );
  assert.include(html, 'aria-label="İmleç konumu"');
  assert.isAbove(
    html.indexOf('aria-label="İmleç konumu"'),
    html.indexOf("<svg"),
  );
  assert.include(html, "X: — · Y: —");
});

test("the library position panel renders host messages and committed coordinates", () => {
  const element = document().elements[0];
  if (!element) throw new Error("Missing fixture rectangle");
  const html = renderToStaticMarkup(
    <PositionPanel
      element={element}
      messages={{
        title: "Konum",
        hint: "Enter ile uygula",
        invalidNumber: "Geçersiz sayı",
      }}
      onMove={() => {
        throw new Error("Rendering must not edit the document");
      }}
      onResize={() => {
        throw new Error("Rendering must not resize the document");
      }}
      onRotate={() => {
        throw new Error("Rendering must not rotate the document");
      }}
      onLabelChange={() => {
        throw new Error("Rendering must not edit labels");
      }}
      onColorChange={() => {
        throw new Error("Rendering must not edit colors");
      }}
    />,
  );
  assert.include(html, "Konum");
  assert.include(html, "Enter ile uygula");
  assert.include(html, 'value="100"');
  assert.include(html, 'value="50"');
  assert.include(html, 'value="400"');
  assert.include(html, 'value="100"');
  assert.include(html, 'value="45"');
  assert.include(html, "Rotation (°)");
  assert.equal((html.match(/<label /g) || []).length, 9);
  assert.equal((html.match(/type="color"/g) || []).length, 3);
  assert.notMatch(html, /aria-invalid="true"/);
});

function customTypePanel(
  customType: string | undefined,
  customTypes: { value: string; label: string }[] | undefined,
) {
  const element = document().elements[0];
  if (!element) throw new Error("Missing fixture rectangle");
  const fail = () => {
    throw new Error("Rendering must not edit the document");
  };
  return renderToStaticMarkup(
    <PositionPanel
      element={customType === undefined ? element : { ...element, customType }}
      messages={{
        title: "Konum",
        hint: "Enter ile uygula",
        invalidNumber: "Geçersiz sayı",
        customType: "Tür",
        noCustomType: "Yok",
      }}
      customTypes={customTypes}
      onCustomTypeChange={fail}
      onMove={fail}
      onResize={fail}
      onRotate={fail}
      onLabelChange={fail}
      onColorChange={fail}
    />,
  );
}

test("the custom type field lists host options and marks the element's current one", () => {
  const types = [
    { value: "seat", label: "Koltuk" },
    { value: "standing", label: "Ayakta alan" },
  ];
  const untagged = customTypePanel(undefined, types);
  assert.include(untagged, ">Tür</label>");
  assert.include(untagged, '<option value="" selected="">Yok</option>');
  assert.include(untagged, '<option value="seat">Koltuk</option>');
  assert.include(untagged, '<option value="standing">Ayakta alan</option>');

  const tagged = customTypePanel("standing", types);
  assert.include(
    tagged,
    '<option value="standing" selected="">Ayakta alan</option>',
  );
  assert.include(tagged, '<option value="">Yok</option>');
});

test("a custom type the host no longer offers stays visible and selected", () => {
  const html = customTypePanel("vip", [{ value: "seat", label: "Koltuk" }]);
  assert.include(html, '<option value="vip" selected="">vip</option>');
  assert.include(html, '<option value="seat">Koltuk</option>');
});

test("the custom type field is absent unless the host supplies types", () => {
  for (const types of [undefined, []]) {
    const html = customTypePanel("seat", types);
    assert.notInclude(html, "<select");
    assert.notInclude(html, "Tür");
  }
});

test("the inspector reserves space and shows host text before selection", () => {
  const html = renderToStaticMarkup(
    <LayoutEditor
      initialDocument={document()}
      label="Editor"
      positionMessages={{
        title: "Özellikler",
        hint: "Enter ile uygula",
        invalidNumber: "Geçersiz sayı",
        emptySelection: "Bir öğe seçin",
      }}
    />,
  );
  assert.include(html, 'data-has-panel="true"');
  assert.include(html, "<aside");
  assert.include(html, "Bir öğe seçin");
  assert.isAbove(html.indexOf("<aside"), html.indexOf("<svg"));
});

test("editor exposes keyboard-selectable elements without altering document data", () => {
  const input = document();
  const before = structuredClone(input);
  const html = renderToStaticMarkup(
    <LayoutEditor initialDocument={input} label="Editor" />,
  );
  assert.match(html, /role="group" aria-label="Editor"/);
  assert.match(html, /role="button" tabindex="0"/);
  assert.match(html, /aria-pressed="false"/);
  assert.deepEqual(input, before);
  const preview = renderToStaticMarkup(
    <LayoutPreview document={input} label="Preview" />,
  );
  assert.notMatch(preview, /role="button"|tabindex=/);
});

function document() {
  return {
    formatVersion: 1,
    width: 1200,
    height: 800,
    elements: [
      {
        id: "stage",
        type: "rectangle",
        x: 100,
        y: 50,
        width: 400,
        height: 100,
        rotation: 45,
        label: "Stage <script>alert(1)</script>",
        style: {
          fill: "#444444",
          stroke: "#222222",
          strokeWidth: 2,
          textColor: "#ffffff",
        },
      },
    ],
  } satisfies LayoutDocument;
}

test("renders document coordinates, center rotation and styles without mutation", () => {
  const input = document();
  const before = structuredClone(input);
  const html = renderToStaticMarkup(
    <LayoutPreview document={input} label="Theatre plan" />,
  );
  assert.match(html, /viewBox="0 0 1200 800"/);
  assert.match(html, /role="img" aria-label="Theatre plan"/);
  assert.match(html, /rotate\(45 300 100\)/);
  assert.match(
    html,
    /<rect x="100" y="50" width="400" height="100" fill="#444444" stroke="#222222" stroke-width="2"/,
  );
  assert.match(html, /<text x="300" y="100"/);
  assert.match(html, /fill="#ffffff"/);
  assert.match(html, /Stage &lt;script&gt;/);
  assert.notMatch(html, /<script>/);
  assert.deepEqual(input, before);
});

test("preserves drawing order and renders an empty document", () => {
  const input = document();
  const first = input.elements[0];
  if (!first) throw new Error("Missing fixture rectangle");
  input.elements.push({ ...first, id: "curtain", label: "" });
  const html = renderToStaticMarkup(
    <LayoutPreview document={input} label="Plan" />,
  );
  assert.ok(
    html.indexOf('data-element-id="stage"') <
      html.indexOf('data-element-id="curtain"'),
  );
  assert.equal((html.match(/<text /g) || []).length, 1);
  const empty = renderToStaticMarkup(
    <LayoutPreview document={{ ...input, elements: [] }} label="Empty plan" />,
  );
  assert.match(empty, /aria-label="Empty plan"/);
  assert.notMatch(empty, /<rect/);
});

test("selection handles follow rotated corners and are omitted without editing handlers", () => {
  const element = document().elements[0]!;
  const html = renderToStaticMarkup(
    <SelectionOutline element={element} onResizeStart={() => {}} />,
  );
  for (const corner of ["nw", "ne", "se", "sw"] as const) {
    const point = getRectangleCorner(element, corner);
    assert.include(
      html,
      `data-resize-corner="${corner}" transform="translate(${point.x} ${point.y})"`,
    );
  }
  assert.notInclude(
    renderToStaticMarkup(<SelectionOutline element={element} />),
    "data-resize-corner",
  );
});

test("resize cursors follow the rotated diagonal including negative angles", () => {
  assert.equal(resizeCursor(0, "nw"), "nwse-resize");
  assert.equal(resizeCursor(0, "ne"), "nesw-resize");
  assert.equal(resizeCursor(45, "nw"), "ns-resize");
  assert.equal(resizeCursor(-45, "nw"), "ew-resize");
  assert.equal(resizeCursor(180, "se"), resizeCursor(0, "se"));
});

test("rotation handle is only rendered when editing is enabled and follows the element center", () => {
  const element = { ...document().elements[0]!, rotation: 90 };
  const html = renderToStaticMarkup(
    <SelectionOutline element={element} onRotateStart={() => {}} />,
  );
  assert.include(html, 'data-rotation-handle="true"');
  assert.include(html, 'transform="rotate(90 300 100) translate(300 50)"');
  assert.notInclude(
    renderToStaticMarkup(<SelectionOutline element={element} />),
    "data-rotation-handle",
  );
});

test("zoom controls have localized labels and initially show 100 percent", () => {
  const html = renderToStaticMarkup(
    <LayoutEditor
      initialDocument={document()}
      label="Editor"
      fitToScreenLabel="Ekrana sığdır"
      zoomLabel="Yakınlaştırma"
    />,
  );
  assert.include(html, ">Ekrana sığdır</button>");
  assert.include(html, 'aria-label="Yakınlaştırma">100%');
});

test("selection handles compensate zoom while their anchors stay in document coordinates", () => {
  const element = { ...document().elements[0]!, rotation: 0 };
  const html = renderToStaticMarkup(
    <SelectionOutline
      element={element}
      controlScale={2}
      onResizeStart={() => {}}
      onRotateStart={() => {}}
    />,
  );
  assert.include(html, 'data-control-scale="2"');
  assert.include(html, "translate(100 50) scale(2)");
  assert.include(html, "rotate(0 300 100) translate(300 50) scale(2)");
});

test("localized layer controls disable only the directions beyond the drawing order", () => {
  function panel(index: number, count: number) {
    return renderToStaticMarkup(
      <PositionPanel
        element={document().elements[0]!}
        messages={{
          title: "Özellikler",
          hint: "",
          invalidNumber: "Invalid",
          layers: "Katman sırası",
          bringForward: "Bir öne getir",
          sendBackward: "Bir arkaya gönder",
          bringToFront: "En öne getir",
          sendToBack: "En arkaya gönder",
        }}
        onMove={() => {}}
        onResize={() => {}}
        onRotate={(_id, degrees) => degrees}
        onLabelChange={() => {}}
        onColorChange={() => {}}
        layerOrder={{ index, count, onReorder: () => {} }}
      />,
    );
  }
  const back = panel(0, 3);
  assert.include(back, 'aria-label="Katman sırası"');
  assert.include(back, '<button type="button">Bir öne getir</button>');
  assert.include(
    back,
    '<button type="button" disabled="">En arkaya gönder</button>',
  );
  const front = panel(2, 3);
  assert.include(
    front,
    '<button type="button" disabled="">En öne getir</button>',
  );
  assert.include(front, '<button type="button">Bir arkaya gönder</button>');
  assert.equal(
    (panel(0, 1).match(/<button type="button" disabled="">/g) ?? []).length,
    4,
  );
});

test("the editor owns localized icon history and fullscreen controls without host controls", () => {
  const html = renderToStaticMarkup(
    <LayoutEditor
      initialDocument={document()}
      label="Editor"
      undoLabel="Geri al"
      redoLabel="Yinele"
      fullscreenLabel="Tam ekran"
      exitFullscreenLabel="Tam ekrandan çık"
    />,
  );
  assert.match(html, /disabled="" aria-label="Geri al" title="Geri al"/);
  assert.match(html, /disabled="" aria-label="Yinele" title="Yinele"/);
  assert.include(html, 'aria-label="Tam ekran"');
  assert.include(html, 'data-fullscreen-toggle="true"');
  assert.include(html, "<svg");
});

test("the grid dialog previews continued labels and the number of added elements", () => {
  const element = document().elements[0];
  if (!element) throw new Error("Missing fixture rectangle");
  const fail = () => {
    throw new Error("Rendering must not edit the document");
  };
  const html = renderToStaticMarkup(
    <GridDialog
      element={{ ...element, label: "A1" }}
      messages={{
        title: "Izgara olarak çoğalt",
        total: "{count} öğe eklenecek.",
      }}
      onSubmit={fail}
      onClose={fail}
    />,
  );
  assert.include(html, "Izgara olarak çoğalt");
  // Defaults: 5 columns by 2 rows, growing right and down, letters per row.
  assert.include(html, 'data-source="true">A1</span>');
  for (const label of ["A2", "A3", "A4", "B1", "B4"]) {
    assert.include(html, `>${label}</span>`);
  }
  assert.notInclude(html, ">A5</span>");
  assert.include(html, 'data-more-columns="true"');
  assert.notInclude(html, "data-more-rows");
  assert.include(html, "9 öğe eklenecek.");
  // Untranslated entries fall back to English.
  assert.include(html, ">Create grid</button>");
  assert.notMatch(html, /aria-invalid="true"/);
});

test("the inspector offers the grid action only when the host wires it", () => {
  const element = document().elements[0];
  if (!element) throw new Error("Missing fixture rectangle");
  const fail = () => {
    throw new Error("Rendering must not edit the document");
  };
  const panel = (onRepeatGrid?: () => void) =>
    renderToStaticMarkup(
      <PositionPanel
        element={element}
        messages={{
          title: "Konum",
          hint: "İpucu",
          invalidNumber: "Geçersiz",
          repeatGrid: "Izgara olarak çoğalt",
        }}
        {...(onRepeatGrid ? { onRepeatGrid } : {})}
        onMove={fail}
        onResize={fail}
        onRotate={fail}
        onLabelChange={fail}
        onColorChange={fail}
      />,
    );
  assert.include(panel(fail), ">Izgara olarak çoğalt</button>");
  assert.notInclude(panel(), "Izgara olarak çoğalt");
});

function twoRectangles(): LayoutDocument {
  const base = document();
  const first = base.elements[0];
  if (first?.type !== "rectangle") throw new Error("Missing fixture rectangle");
  return {
    ...base,
    elements: [
      { ...first, id: "a1", label: "A1", customType: "seat" },
      { ...first, id: "a2", label: "A2", x: first.x + 500 },
      { ...first, id: "a3", label: "A3", x: first.x + 1000 },
    ],
  };
}

const idleInteraction: SceneInteraction = {
  isActive: () => false,
  reproject: () => {},
  clearClick: () => {},
  consumeClick: () => false,
  start: () => {},
  move: () => {},
  end: () => {},
  cancel: () => {},
};

test("every selected element is outlined, with handles only for a single one", () => {
  const scene = (ids: string[]) =>
    renderToStaticMarkup(
      <Scene
        document={twoRectangles()}
        label="Plan"
        selection={{ ids, select: () => {} }}
        interaction={idleInteraction}
      />,
    );
  const count = (html: string, attribute: string) =>
    html.split(attribute).length - 1;

  const one = scene(["a2"]);
  assert.equal(count(one, "data-selection-outline"), 1);
  assert.equal(count(one, "data-resize-corner"), 4);
  assert.equal(count(one, "data-rotation-handle"), 1);
  assert.equal(count(one, 'aria-pressed="true"'), 1);

  const two = scene(["a3", "a1"]);
  assert.equal(count(two, "data-selection-outline"), 2);
  assert.equal(count(two, "data-resize-corner"), 0);
  assert.equal(count(two, "data-rotation-handle"), 0);
  // Without handles each outline is tinted so the group stays visible.
  assert.equal(count(two, "data-selection-grouped"), 2);
  assert.equal(count(one, "data-selection-grouped"), 0);
  assert.equal(count(two, 'aria-pressed="true"'), 2);

  assert.equal(count(scene([]), "data-selection-outline"), 0);
});

test("the layer list marks every selected element", () => {
  const html = renderToStaticMarkup(
    <LayerList
      elements={twoRectangles().elements}
      selectedIds={["a1", "a3"]}
      onSelect={() => {}}
      onReorder={() => {}}
      title="Katmanlar"
      emptyLabel="Boş"
      unnamedLabel="Dikdörtgen"
    />,
  );
  assert.match(html, /aria-pressed="true"[^>]*title="A1"/);
  assert.match(html, /aria-pressed="false"[^>]*title="A2"/);
  assert.match(html, /aria-pressed="true"[^>]*title="A3"/);
});

test("the multi-selection panel counts the elements and reports mixed types", () => {
  const elements = twoRectangles().elements;
  const fail = () => {
    throw new Error("Rendering must not edit the document");
  };
  const panel = (selected: typeof elements) =>
    renderToStaticMarkup(
      <MultiSelectionPanel
        elements={selected}
        messages={{
          title: "Özellikler",
          hint: "İpucu",
          invalidNumber: "Geçersiz",
          multipleSelected: "{count} öğe seçili",
          customType: "Tür",
          noCustomType: "Yok",
          mixedCustomType: "Karışık",
        }}
        customTypes={[{ value: "seat", label: "Koltuk" }]}
        onCustomTypeChange={fail}
        deleteLabel="Sil"
        onDelete={fail}
      />,
    );

  const mixed = panel(elements);
  assert.include(mixed, "3 öğe seçili");
  assert.include(
    mixed,
    '<option value=" " disabled="" selected="">Karışık</option>',
  );
  assert.include(mixed, ">Sil</button>");

  // Two untagged elements share "none"; there is no mixed entry to pick.
  const untagged = panel(elements.slice(1));
  assert.include(untagged, "2 öğe seçili");
  assert.include(untagged, '<option value="" selected="">Yok</option>');
  assert.notInclude(untagged, "Karışık");
});

test("the editable scene has a default cursor and a hidden area-selection box", () => {
  const html = renderToStaticMarkup(
    <Scene
      document={twoRectangles()}
      label="Plan"
      selection={{ ids: [], select: () => {}, selectMany: () => {} }}
      interaction={idleInteraction}
    />,
  );
  // Dragging empty space selects, so the scene no longer shows a grab hand.
  assert.include(html, "cursor:default");
  assert.notInclude(html, "cursor:grab");
  assert.match(html, /display="none"[^>]*data-area-selection/);

  const preview = renderToStaticMarkup(
    <Scene document={twoRectangles()} label="Plan" />,
  );
  assert.notInclude(preview, "data-area-selection");
});

test("the drawing size is a button and its dialog starts from the current size", () => {
  const editor = renderToStaticMarkup(
    <LayoutEditor
      initialDocument={document()}
      label="Plan"
      sizeMessages={{ title: "Çizim boyutu" }}
    />,
  );
  assert.match(
    editor,
    /<button[^>]*data-drawing-size[^>]*aria-label="Çizim boyutu: 1200 × 800"[^>]*>1200 × 800<\/button>/,
  );

  const fail = () => {
    throw new Error("Rendering must not edit the document");
  };
  const dialog = renderToStaticMarkup(
    <SizeDialog
      width={1600}
      height={900}
      messages={{ title: "Çizim boyutu", width: "Genişlik" }}
      onSubmit={fail}
      onClose={fail}
    />,
  );
  assert.include(dialog, "Çizim boyutu");
  assert.include(dialog, ">Genişlik</label>");
  assert.include(dialog, 'value="1600"');
  assert.include(dialog, 'value="900"');
  // Untranslated entries fall back to English; valid values enable Apply.
  assert.include(dialog, ">Height</label>");
  assert.match(dialog, /<button type="submit" data-primary="true">Apply/);
  assert.notMatch(dialog, /aria-invalid="true"/);
});
