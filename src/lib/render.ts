import { Marked } from "marked";
import DOMPurify from "dompurify";
import { slug } from "./paths";
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const parser = new Marked({
  gfm: true,
  renderer: {
    html: ({ text }) => escape(text),
    image: ({ href, text }) =>
      '<a data-image="' +
      escape(href) +
      '">' +
      escape(text || "View image") +
      "</a>",
    link: ({ href, tokens }) =>
      '<a data-target="' + escape(href) + '">' + parserInner(tokens) + "</a>",
  },
  extensions: [
    {
      name: "wiki",
      level: "inline",
      start: (s) => s.search(/!?\[\[/),
      tokenizer(s) {
        const m = /^(!?)\[\[([^\]\n]+)\]\]/.exec(s);
        if (m) return { type: "wiki", raw: m[0], embed: !!m[1], value: m[2] };
      },
      renderer(t) {
        const [p, ...alias] = String(t.value).split("|");
        return (
          "<a data-" +
          (t.embed ? "image" : "wiki") +
          '="' +
          escape(p) +
          '">' +
          escape(alias.join("|") || p) +
          "</a>"
        );
      },
    },
  ],
});
import type { Token } from "marked";
function parserInner(tokens: Token[]): string {
  return parser.Parser.parseInline(tokens, parser.defaults);
}
export function render(body: string) {
  const markdown = body.replace(
    /^\uFEFF?---[^\S\r\n]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[^\S\r\n]*(?:\r?\n|$)/,
    "",
  );
  const fragment = DOMPurify.sanitize(
    parser.parse(markdown, { async: false }),
    {
      RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS:
        "a blockquote br code del em h1 h2 h3 h4 h5 h6 hr input li ol p pre strong table tbody td th thead tr ul".split(
          " ",
        ),
      ALLOWED_ATTR: [
        "data-image",
        "data-target",
        "data-wiki",
        "type",
        "checked",
        "disabled",
        "start",
        "align",
      ],
    },
  );
  const div = document.createElement("div");
  div.append(fragment);
  for (const a of div.querySelectorAll("a")) a.href = "#note";
  for (const box of div.querySelectorAll("input")) {
    box.disabled = true;
    box.type = "checkbox";
    box.closest("li")?.classList.add("task");
  }
  const ids = new Set<string>();
  const outline = Array.from(div.querySelectorAll("h1,h2,h3,h4,h5,h6")).map(
    (h) => {
      const text = h.textContent || "";
      const base = "note-" + slug(text);
      let id = base;
      for (let i = 1; ids.has(id); i++) id = base + "-" + i;
      ids.add(id);
      h.id = id;
      return { text, id, level: Number(h.tagName[1]) };
    },
  );
  for (const table of div.querySelectorAll("table")) {
    const wrapper = document.createElement("div");
    wrapper.className = "table-scroll";
    table.replaceWith(wrapper);
    wrapper.append(table);
  }
  return { html: div.innerHTML, outline };
}
