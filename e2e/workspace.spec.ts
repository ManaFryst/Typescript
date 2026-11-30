import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const notes: Record<string, string> = {
      "Start here.md": "## Outline\n\n[[Projects/Field notes|Field notes]]",
      "Projects/Field notes.md": "## Observations\n\n[[Start here]]",
    };
    Object.assign(window, {
      __TAURI_INTERNALS__: {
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
test("matches the original desktop pane geometry and mobile drawer behavior", async ({
  page,
  context,
  baseURL,
}) => {
  const reference = await context.newPage();
  await reference.goto(baseURL + "/reference/markdown-viewer.html");
  await expect(reference.locator("#note-title")).toHaveText("Start here");
  for (const selector of [
    ".topbar",
    ".layout",
    ".sidebar",
    ".note",
    ".context",
  ]) {
    const a = await page.locator(selector).boundingBox(),
      b = await reference.locator(selector).boundingBox();
    expect({ ...a, height: 0 }).toEqual({ ...b, height: 0 });
    expect(Math.abs(a!.height - b!.height)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 650, height: 760 });
  await expect(page.locator(".sidebar")).toBeHidden();
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.locator(".sidebar")).toBeVisible();
  await page.locator(".file-row").filter({ hasText: "Field notes" }).click();
  await expect(page.locator(".sidebar")).toBeHidden();
});

test("theme follows the system, cycles, and persists", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  await expect(page.locator(".note")).toHaveCSS("background-color", "rgb(18, 18, 18)");
  const toggle = page.locator(".theme-toggle");
  await expect(toggle).toHaveAccessibleName("Theme: System. Switch to Light");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".note")).toHaveCSS("background-color", "rgb(250, 250, 250)");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".file-row[aria-current='page']")).toHaveCSS("color", "rgb(22, 22, 22)");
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
    if (width < 400) expect(wordmark.width).toBeLessThanOrEqual(1);
    else expect(wordmark.width).toBeGreaterThan(30);
    expect(await page.evaluate(() => {
      const topbar = document.querySelector(".topbar")!;
      return topbar.scrollWidth - topbar.clientWidth;
    })).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
