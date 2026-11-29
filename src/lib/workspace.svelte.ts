import { command, openVault, type Catalog } from "./api";
interface Draft {
  path: string;
  body: string;
  revision: string;
}
export class Workspace {
  vault = $state.raw<Catalog | null>(null);
  path = $state("");
  body = $state("");
  revision = "";
  dirty = $state(false);
  busy = $state(false);
  notice = $state("");
  status = $state("Opening vault…");
  pins = $state<string[]>([]);
  write = $state(false);
  conflict = $state(false);
  private queue: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private key(kind: string) {
    return "typeset:" + this.vault?.id + ":" + kind;
  }
  private draft() {
    return JSON.parse(
      localStorage.getItem(this.key("draft")) || "null",
    ) as Draft | null;
  }
  private serial(fn: () => Promise<void>) {
    const result = this.queue.then(fn);
    this.queue = result.catch(() => {});
    return result;
  }
  async action(fn: () => Promise<void>, flush = true) {
    if (this.busy) return;
    this.busy = true;
    this.notice = "";
    try {
      await this.serial(async () => {
        if (flush) await this.save();
        await fn();
      });
    } catch (e) {
      this.notice = String(e);
    } finally {
      this.busy = false;
    }
  }
  async start(choose = false) {
    await this.action(async () => {
      const v = await openVault(choose);
      if (!v) return;
      this.vault = v;
      this.path = "";
      this.body = "";
      this.dirty = false;
      this.conflict = false;
      this.pins = JSON.parse(localStorage.getItem(this.key("pins")) || "[]");
      const draft = this.draft();
      if (draft) {
        this.path = draft.path;
        this.body = draft.body;
        this.revision = draft.revision;
        this.write = true;
        this.dirty = true;
        this.status = "Recovered draft";
        try {
          await this.save();
        } catch (e) {
          this.notice = String(e);
        }
        return;
      }
      const prev = localStorage.getItem(this.key("selected"));
      const p =
        v.notes.find((n) => n.path === prev)?.path ||
        v.notes.find((n) => n.path === "Start here.md")?.path ||
        v.notes[0]?.path;
      await this.load(p || "");
    });
  }
  async load(path: string) {
    const doc = path
      ? await command(this.vault!.id, "read", { path })
      : { body: "", revision: "" };
    this.path = path;
    this.body = doc.body;
    this.revision = doc.revision;
    this.dirty = false;
    this.conflict = false;
    this.status = "Saved on this device";
    localStorage.setItem(this.key("selected"), path);
  }
  edit(body: string) {
    this.body = body;
    this.dirty = true;
    this.status = "Saving…";
    try {
      localStorage.setItem(
        this.key("draft"),
        JSON.stringify({ path: this.path, body, revision: this.revision }),
      );
    } catch {
      this.notice = "Recovery storage is full. Save before closing.";
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () =>
        this.serial(() => this.save()).catch((e) => {
          this.notice = String(e);
        }),
      350,
    );
  }
  async save() {
    if (!this.dirty || !this.path) return;
    const body = this.body;
    try {
      this.revision = await command(this.vault!.id, "save", {
        path: this.path,
        body,
        expected: this.revision,
      });
    } catch (e) {
      this.conflict = true;
      this.status = "Draft needs attention";
      throw e;
    }
    this.conflict = false;
    this.dirty = this.body !== body;
    if (this.dirty) {
      localStorage.setItem(
        this.key("draft"),
        JSON.stringify({
          path: this.path,
          body: this.body,
          revision: this.revision,
        }),
      );
    } else {
      localStorage.removeItem(this.key("draft"));
      this.status = "Saved on this device";
    }
  }
  async recover() {
    await this.action(async () => {
      const path =
        this.path.replace(/\.[^/.]+$/, "") +
        " (recovered " +
        Date.now() +
        ").md";
      await command(this.vault!.id, "create", { path, body: this.body });
      await this.load(path);
      localStorage.removeItem(this.key("draft"));
      await this.refresh();
    }, false);
  }
  async refresh() {
    this.vault = await command(this.vault!.id, "list", {});
  }
  async external(id: string) {
    await this.serial(async () => {
      if (this.vault?.id !== id) return;
      await this.refresh();
      if (this.dirty || !this.path) return;
      if (!this.vault!.notes.some((n) => n.path === this.path)) {
        await this.load("");
        this.notice = "This note was moved or removed on disk.";
        return;
      }
      const path = this.path;
      const doc = await command(id, "read", { path });
      if (!this.dirty && this.path === path && doc.revision !== this.revision) {
        this.body = doc.body;
        this.revision = doc.revision;
        this.notice = "Updated from disk.";
      }
    }).catch((e) => {
      this.notice = String(e);
    });
  }
  setPins(pins: string[]) {
    this.pins = pins;
    localStorage.setItem(this.key("pins"), JSON.stringify(pins));
  }
}
