// @vitest-environment jsdom
import { expect, it } from "vitest";
import { render } from "../src/lib/render";
import { daily, resolve, relative } from "../src/lib/paths";
it("preserves duplicate heading navigation, task lists and wiki aliases", () => {
  const r = render(
    "---\ntags: [a]\n---\n## A\n\n## A\n\n- [x] [[Start here#H|Go]]",
  );
  expect(r.outline.map((h) => h.id)).toEqual(["note-a", "note-a-1"]);
  expect(r.html).toContain('data-wiki="Start here#H"');
  expect(r.html).toContain("disabled");
  expect(r.html).not.toContain("tags:");
});
it("escapes embedded HTML and keeps image URLs inert until opened", () => {
  const r = render(
    "<b>literal</b>\n\n![pic](https://example.com/image.png)\n\n[a **bold** link](Notes.md)",
  );
  expect(r.html).toContain("&lt;b&gt;");
  expect(r.html).not.toContain("<img");
  expect(r.html).toContain("data-image");
  expect(r.html).toContain("<strong>bold</strong>");
});
it("resolves adjacent and root notes and declines ambiguous basenames", () => {
  const names = ["Projects/A.md", "Other/A.md", "Résumé.md"];
  expect(resolve(names, "Projects/B.md", "A")).toBe(names[0]);
  expect(resolve(names, "B.md", "A")).toBe("");
  expect(resolve(names, "Other/A.md", "/Projects/A")).toBe(names[0]);
  expect(relative("A/B.md", "../../file")).toBe("");
  expect(daily(new Date(2026, 0, 2))).toBe("Daily/2026-01-02.md");
});
