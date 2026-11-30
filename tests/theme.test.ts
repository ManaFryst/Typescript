// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";

function stubSystem(dark: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("dark") ? dark : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

async function fresh(dark = false) {
  vi.resetModules();
  stubSystem(dark);
  const { theme } = await import("../src/lib/theme.svelte");
  return theme;
}

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  delete document.documentElement.dataset.theme;
  document.head.innerHTML = '<meta name="theme-color" content="#fafafa">';
});

it("cycles system, light, dark and persists the choice", async () => {
  const theme = await fresh();
  theme.init();
  expect(theme.choice).toBeNull();
  theme.cycle();
  expect([theme.choice, document.documentElement.dataset.theme, localStorage.getItem("typeset:theme")]).toEqual(["light", "light", "light"]);
  theme.cycle();
  expect([theme.choice, document.documentElement.dataset.theme, localStorage.getItem("typeset:theme")]).toEqual(["dark", "dark", "dark"]);
  theme.cycle();
  expect([theme.choice, document.documentElement.dataset.theme, localStorage.getItem("typeset:theme")]).toEqual([null, undefined, null]);
});

it("follows the system when nothing is chosen", async () => {
  const theme = await fresh(true);
  theme.init();
  expect(theme.dark).toBe(true);
  expect(document.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe("#121212");
  theme.set("light");
  expect(theme.dark).toBe(false);
});

it("restores a saved choice and ignores invalid values", async () => {
  localStorage.setItem("typeset:theme", "dark");
  let theme = await fresh();
  theme.init();
  expect(theme.choice).toBe("dark");
  localStorage.setItem("typeset:theme", "neon");
  theme = await fresh();
  theme.init();
  expect(theme.choice).toBeNull();
});
