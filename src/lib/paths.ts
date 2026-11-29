export const extension = /\.(md|markdown|mkd|mkdn|mdown|txt)$/i;
export const title = (p: string) => p.split("/").at(-1)!.replace(extension, "");
export const folder = (p: string) => p.split("/").slice(0, -1).join("/");
export function relative(origin: string, target: string) {
  const parts = target.startsWith("/")
    ? []
    : folder(origin).split("/").filter(Boolean);
  for (const s of target.split("/")) {
    if (s === "..") {
      if (!parts.length) return "";
      parts.pop();
    } else if (s && s !== ".") parts.push(s);
  }
  return parts.join("/");
}
export function resolve(paths: string[], origin: string, target: string) {
  const key = (s: string) =>
    s.replace(extension, "").normalize("NFC").toLowerCase();
  for (const p of [relative(origin, target), relative("", target)]) {
    const match = paths.find((n) => key(n) === key(p));
    if (match) return match;
  }
  if (!target.includes("/")) {
    const matches = paths.filter((p) => key(title(p)) === key(target));
    if (matches.length === 1) return matches[0];
  }
  return "";
}
export const slug = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s+/g, "-") || "section";
export function daily(date = new Date()) {
  return (
    "Daily/" +
    [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map((x) => String(x).padStart(2, "0"))
      .join("-") +
    ".md"
  );
}
export function notePath(s: string) {
  s = s.trim().replaceAll("\\", "/");
  if (!s || s.endsWith("/")) throw Error("Enter a note name");
  return extension.test(s) ? s : s + ".md";
}
