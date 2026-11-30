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
  await page.goto("/");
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
    expect(a).toEqual(b);
  }
  await page.setViewportSize({ width: 650, height: 760 });
  await expect(page.locator(".sidebar")).toBeHidden();
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.locator(".sidebar")).toBeVisible();
  await page.locator(".file-row").filter({ hasText: "Field notes" }).click();
  await expect(page.locator(".sidebar")).toBeHidden();
});

test("dark mode recolors the workspace and persists across reloads", async ({ page }) => {
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".note")).toHaveCSS("background-color", "rgb(31, 30, 32)");
  await expect(page.locator(".file-row[aria-current='page']")).toHaveCSS("color", "rgb(22, 22, 22)");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator(".note")).toHaveCSS("background-color", "rgb(250, 250, 250)");
});
