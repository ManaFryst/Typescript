import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let maximized = false;
    const notes: Record<string, string> = {
      "Start here.md": "## Outline\n\n[[Projects/Field notes|Field notes]]",
      "Projects/Field notes.md": "## Observations\n\n[[Start here]]",
    };
    Object.assign(window, {
      isTauri: true,
      __testWindowCalls: [] as string[],
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label: "main" } },
        transformCallback: () => 1,
        invoke: async (
          cmd: string,
          args: { request?: Record<string, string> },
        ) => {
          const snapshot = () => ({
            id: "test",
            name: "Personal notes",
            notes: Object.keys(notes).map((path) => ({
              path,
              tags: [],
              links:
                path === "Start here.md"
                  ? ["Projects/Field notes"]
                  : ["Start here"],
            })),
            folders: ["Projects"],
            skipped: 0,
          });
          if (cmd === "open_vault") return snapshot();
          if (cmd.startsWith("plugin:event")) return 1;
          if (cmd.startsWith("plugin:window|")) {
            (window as Window & { __testWindowCalls: string[] }).__testWindowCalls.push(cmd);
            if (cmd === "plugin:window|toggle_maximize") maximized = !maximized;
            if (cmd === "plugin:window|is_maximized") return maximized;
            return null;
          }
          const r = args.request!;
          switch (r.op) {
            case "read":
              return { body: notes[r.path], revision: notes[r.path] };
            case "create":
            case "save":
              notes[r.path] = r.body;
              return r.op === "save" ? r.body : r.path;
            case "list":
              return snapshot();
            case "search":
              return Object.keys(notes).filter((p) =>
                (p + notes[p]).toLowerCase().includes(r.query.toLowerCase()),
              );
            case "export":
              (window as Window & { __testExports?: number }).__testExports =
                ((window as Window & { __testExports?: number }).__testExports || 0) + 1;
              return null;
            default:
              throw Error("Unexpected operation " + r.op);
          }
        },
      },
    });
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".note-document h1")).toHaveText("Start here");
});
test("navigate, write, save, search and reopen", async ({ page }) => {
  await page.locator(".rendered a").click();
  await expect(page.locator(".note-document h1")).toHaveText("Field notes");
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByLabel("Name or path").fill("Drafts/Meeting");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page
    .getByLabel("Markdown source")
    .fill("## Decisions\n\nKeep ordinary Markdown.");
  await page.keyboard.press("Control+s");
  await page.keyboard.press("Control+e");
  await expect(page.locator(".rendered h2")).toHaveText("Decisions");
  await page.keyboard.press("Control+k");
  await page.getByRole("searchbox").fill("ordinary");
  await page.getByRole("button", { name: /Meeting.*Drafts/ }).click();
  await expect(page.locator(".breadcrumb")).toHaveText("Drafts/Meeting.md");
});
test("floating workspace and right controls open their panels", async ({ page }) => {
  await page.setViewportSize({ width: 1672, height: 914 });
  const sidebar = (await page.locator(".sidebar").boundingBox())!;
  const note = (await page.locator(".note").boundingBox())!;
  const rail = (await page.locator(".details-rail").boundingBox())!;
  expect(sidebar.x).toBeGreaterThan(10);
  expect(note.x).toBeGreaterThan(sidebar.x + sidebar.width + 10);
  expect(rail.x).toBeGreaterThan(note.x + note.width);
  expect(Math.abs(sidebar.height - note.height)).toBeLessThanOrEqual(2);
  await expect(page.locator(".context")).toBeHidden();
  await page.getByRole("button", { name: "Open note details" }).click();
  await expect(page.locator(".context")).toBeVisible();
  await expect(page.locator(".details-rail")).toBeHidden();
  await expect(page.locator(".context .context-header")).toContainText("Note details");
  await page.getByRole("button", { name: "Close note details" }).click();
  await page.getByRole("button", { name: "Show backlinks" }).click();
  await expect(page.locator(".context")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".context")).toBeHidden();
  await page.getByRole("button", { name: "Vault settings" }).click();
  await expect(page.getByRole("dialog", { name: "Vault options" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New folder" })).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Refresh vault" }).click();
  await expect(page.locator(".note-status")).toContainText("Vault refreshed.");
  await page.getByRole("button", { name: "Export vault as ZIP" }).click();
  await expect.poll(() => page.evaluate(() => (window as Window & { __testExports?: number }).__testExports)).toBe(1);
  await page.setViewportSize({ width: 650, height: 760 });
  await expect(page.locator(".sidebar")).toBeHidden();
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.locator(".sidebar")).toBeVisible();
  await page.locator(".file-row").filter({ hasText: "Field notes" }).click();
  await expect(page.locator(".sidebar")).toBeHidden();
});

test("frameless window controls call the correct native actions", async ({ page }) => {
  await expect(page.locator(".app-titlebar[data-tauri-drag-region]")).toBeVisible();
  for (const menu of ["File", "Edit", "View", "Window", "Help"]) {
    await expect(page.getByRole("button", { name: menu, exact: true })).toBeDisabled();
  }
  const menus = (await page.locator(".titlebar-menus").boundingBox())!;
  const controls = (await page.locator(".window-controls").boundingBox())!;
  expect(menus.x).toBe(8);
  expect(menus.y).toBe(8);
  expect(1280 - controls.x - controls.width).toBe(8);
  expect(controls.y).toBe(menus.y);
  expect(controls.height).toBe(menus.height);
  await page.getByRole("button", { name: "Minimize window" }).click();
  await page.getByRole("button", { name: "Maximize window" }).click();
  await expect(page.getByRole("button", { name: "Restore window" })).toBeVisible();
  await page.getByRole("button", { name: "Restore window" }).click();
  await page.getByRole("button", { name: "Close window" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __testWindowCalls: string[] }).__testWindowCalls.filter((call) => call !== "plugin:window|is_maximized")
  )).toEqual([
    "plugin:window|minimize",
    "plugin:window|toggle_maximize",
    "plugin:window|toggle_maximize",
    "plugin:window|close",
  ]);
});

test("theme follows the system, cycles, and persists", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  await expect(page.locator(".note")).toHaveCSS("background-color", "rgb(25, 24, 29)");
  const toggle = page.locator(".theme-toggle");
  await expect(toggle).toHaveAccessibleName("Theme: System. Switch to Light");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".note")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".file-row[aria-current='page']")).toHaveCSS("color", "rgb(33, 23, 32)");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await toggle.click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
});

test("phone drawers close from the scrim and Escape without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.locator(".sidebar")).toBeVisible();
  await expect(page.locator(".scrim")).toBeVisible();
  await page.mouse.click(360, 400);
  await expect(page.locator(".sidebar")).toBeHidden();
  await page.getByRole("button", { name: "Toggle note details" }).click();
  await expect(page.locator(".context")).toBeVisible();
  await page.mouse.click(20, 400);
  await expect(page.locator(".context")).toBeHidden();
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".sidebar")).toBeHidden();
  for (const width of [320, 360, 414, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator(".mark")).toBeVisible();
    const wordmark = (await page.locator(".wordmark").boundingBox())!;
    if (width < 640) expect(wordmark.width).toBeLessThanOrEqual(1);
    else expect(wordmark.width).toBeGreaterThan(30);
    expect(await page.evaluate(() => {
      const topbar = document.querySelector(".topbar")!;
      return topbar.scrollWidth - topbar.clientWidth;
    })).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => {
      const titlebar = document.querySelector(".app-titlebar")!;
      return titlebar.scrollWidth - titlebar.clientWidth;
    })).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
