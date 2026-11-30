<script lang="ts">
  import { onMount, tick } from "svelte";
  import { listen } from "@tauri-apps/api/event";
  import { Workspace } from "./lib/workspace.svelte";
  import { command } from "./lib/api";
  import { theme } from "./lib/theme.svelte";
  import {
    title,
    folder,
    relative,
    resolve,
    slug,
    daily,
    notePath,
    extension,
  } from "./lib/paths";
  import Toolbar from "./components/Toolbar.svelte";
  import Tree from "./components/Tree.svelte";
  import Editor from "./components/Editor.svelte";
  import Search from "./components/Search.svelte";
  import Modal from "./components/Modal.svelte";
  import Icon from "./components/Icon.svelte";
  import TitleBar from "./components/TitleBar.svelte";
  const w = new Workspace();
  let dialog = $state(""),
    input = $state(""),
    tag = $state(""),
    onlyPins = $state(false),
    details = $state(false),
    files = $state(false);
  let trash = $state<string[]>([]);
  let image = $state("");
  let reader = $state<{
    html: string;
    outline: { id: string; text: string; level: number }[];
  }>({ html: "", outline: [] });
  let paths = $derived(w.vault?.notes.map((n) => n.path) || []);
  let tags = $derived(
    [...new Set(w.vault?.notes.flatMap((n) => n.tags) || [])].sort(),
  );
  let visible = $derived(
    w.vault?.notes
      .filter(
        (n) =>
          (!onlyPins || w.pins.includes(n.path)) &&
          (!tag || n.tags.includes(tag)),
      )
      .map((n) => n.path) || [],
  );
  let backlinks = $derived(
    w.vault?.notes.filter(
      (n) =>
        n.path !== w.path &&
        n.links.some((l) => resolve(paths, n.path, l) === w.path),
    ) || [],
  );
  let words = $derived(
    w.body.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu)?.length || 0,
  );
  let statusText = $derived(
    w.notice ||
      ((w.vault?.skipped || 0) > 0
        ? w.vault?.skipped + " entries could not be indexed."
        : "") ||
      (w.status === "Saved on this device" ? "Saved" : w.status),
  );
  $effect(() => {
    const text = w.body;
    if (w.write) return;
    let active = true;
    import("./lib/render")
      .then((m) => {
        if (active) reader = m.render(text);
      })
      .catch((e) => {
        w.notice = String(e);
      });
    return () => {
      active = false;
    };
  });
  $effect(() => {
    document.body.classList.toggle("details-open", details);
    document.body.classList.toggle("files-open", files);
  });
  onMount(() => {
    let off: undefined | (() => void);
    let gone = false;
    listen<string>("vault-changed", (e) => void w.external(e.payload))
      .then((fn) => {
        if (gone) fn();
        else off = fn;
      })
      .catch((e) => (w.notice = String(e)));
    const stopTheme = theme.init();
    const wide=matchMedia("(min-width:70rem)");
    const resize=()=>{details=false;files=false;};
    wide.addEventListener("change",resize);
    void w.start();
    return () => {
      gone = true;
      off?.();
      wide.removeEventListener("change",resize);
      stopTheme();
    };
  });
  function ask(type: string, value = "") {
    w.notice = "";
    input = value;
    dialog = type;
  }
  function select(p: string) {
    void w.action(async () => {
      await w.load(p);
      files = false;
      dialog = "";
    });
  }
  function create() {
    ask("New note", folder(w.path) ? folder(w.path) + "/" : "");
  }
  async function submit() {
    const type = dialog;
    await w.action(async () => {
      const id = w.vault!.id;
      if (type === "New folder") {
        await command(id, "folder", { path: input.trim() });
      } else if (type === "Rename or move") {
        const to = notePath(input);
        await command(id, "rename", { path: w.path, to, expected: w.revision });
        w.setPins(w.pins.map((p) => (p === w.path ? to : p)));
        await w.load(to);
      } else {
        const path = notePath(input);
        await command(id, "create", { path, body: "" });
        await w.load(path);
        w.write = true;
      }
      await w.refresh();
      dialog = "";
      tag = "";
      onlyPins = false;
    });
  }
  function today() {
    void w.action(async () => {
      const path = daily();
      if (!paths.includes(path)) {
        await command(w.vault!.id, "create", {
          path,
          body: "## Notes\n\n\n## Tasks\n\n- [ ] \n",
        });
        await w.refresh();
      }
      await w.load(path);
      w.write = true;
    });
  }
  function jump(id: string) {
    document.getElementById(id)?.scrollIntoView({ block: "start" });
    if (!matchMedia("(min-width:84rem)").matches) details = false;
  }
  async function clicked(e: MouseEvent) {
    const a = (e.target as Element).closest("a");
    if (!a) return;
    e.preventDefault();
    const href = a.dataset.wiki ?? a.dataset.image ?? a.dataset.target ?? "";
    if (/^(https?:|mailto:)/i.test(href)) {
      await w.action(async () => {
        await command(w.vault!.id, "external", { url: href });
      });
      return;
    }
    if (/^[\w+.-]+:|^\/\//.test(href)) return;
    try {
      const [raw, ...fragment] = href.split("#");
      const target =
        a.dataset.wiki !== undefined ? raw : decodeURIComponent(raw);
      const heading = decodeURIComponent(fragment.join("#"));
      if (
        a.dataset.image !== undefined ||
        /\.(png|gif|webp|jpe?g)$/i.test(target)
      ) {
        await w.action(async () => {
          image = await command(w.vault!.id, "image", {
            path: relative(w.path, target),
          });
          dialog = "Attachment";
        });
        return;
      }
      const path = target ? resolve(paths, w.path, target) : w.path;
      if (!path) {
        if (a.dataset.wiki !== undefined)
          ask("New note", relative(w.path, target));
        return;
      }
      await w.action(async () => {
        await w.load(path);
        w.write = false;
        await tick();
        if (heading) {
          const { render } = await import("./lib/render");
          reader = render(w.body);
          await tick();
          jump("note-" + slug(heading));
        }
      });
    } catch (error) {
      w.notice = String(error);
    }
  }
  function readerLinks(el: HTMLElement) {
    el.addEventListener("click", clicked);
    return {
      destroy() {
        el.removeEventListener("click", clicked);
      },
    };
  }
  function drop(e:DragEvent){
    const items=Array.from(e.dataTransfer?.files??[]);
    if(!items.length)return;
    e.preventDefault();
    if(!w.vault)return;
    void w.action(async()=>{
      let first="",added=0;
      for(const file of items){
        if(!extension.test(file.name)||file.size>16*1024*1024)continue;
        const path=await command(w.vault!.id,"importNote",{path:file.name,body:await file.text()});
        first ||= path; added++;
      }
      await w.refresh();if(first)await w.load(first);
      w.notice=added+" notes imported.";
    });
  }
  function closePanels() {
    files = false;
    details = false;
  }
  function toggleDetails() {
    details = !details;
    if (details) files = false;
  }
  async function openBacklinks() {
    details = true;
    files = false;
    await tick();
    document.getElementById("backlinks-section")?.scrollIntoView({ block: "nearest" });
  }
  function refreshVault() {
    if (!w.vault) return;
    void w.action(async () => {
      await w.refresh();
      w.notice = "Vault refreshed.";
    });
  }
  function keys(e: KeyboardEvent) {
    if (e.key === "Escape") {
      closePanels();
      return;
    }
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (["k", "s", "e"].includes(k)) {
      e.preventDefault();
      if (!w.vault || w.busy) return;
      if (k === "k") dialog = "Find a note";
      if (k === "s") void w.action(async () => {});
      if (k === "e" && !dialog) w.write = !w.write;
    }
  }
  async function option(name: string) {
    dialog = "";
    if (name === "New folder") {
      ask(name);
      return;
    }
    if (name === "Open vault folder") {
      await w.start(true);
      tag = "";
      onlyPins = false;
      return;
    }
    await w.action(async () => {
      const id = w.vault!.id;
      switch (name) {
        case "Pin note":
        case "Unpin note":
          w.setPins(
            w.pins.includes(w.path)
              ? w.pins.filter((p) => p !== w.path)
              : [...w.pins, w.path],
          );
          break;
        case "Rename or move":
          ask(name, w.path);
          break;
        case "Move to Trash":
          await command(id, "trash", { path: w.path, expected: w.revision });
          await w.refresh();
          await w.load(paths.find((p) => p !== w.path) || "");
          break;
        case "Trash":
          trash = await command(id, "trashList", {});
          dialog = "Trash";
          break;
        case "Export Markdown":
        case "Export vault as ZIP":
          await command(id, "export", {
            path: name === "Export Markdown" ? w.path : null,
          });
          break;
        default: {
          const n = await command(id, "import", {
            folder: name === "Import Markdown folder",
          });
          await w.refresh();
          w.notice = n + " notes imported.";
          break;
        }
      }
    });
  }
</script>

<svelte:window onkeydown={keys} ondrop={drop} ondragover={e=>{if(e.dataTransfer?.types.includes("Files"))e.preventDefault();}} />
<a class="skip" href="#note">Skip to note</a>
<TitleBar />
<Toolbar search={() => (dialog = "Find a note")} {today} {create} />
<main class="layout" inert={w.busy}>
  <aside id="sidebar" class="sidebar" aria-label="Vault navigation">
    <div class="vault-heading">
      <div>
        <span class="eyebrow">Vault</span>
        <h2>{w.vault?.name || "Personal notes"}</h2>
      </div>
      <button
        class="icon-button"
        aria-label="Vault options"
        title="Vault options"
        onclick={() => (dialog = "Vault options")}
      >
        <Icon name="dots" size={21} />
      </button>
    </div>
    <div class="file-actions">
      <button
        class="button small filter-button"
        aria-label="All notes"
        aria-pressed={!onlyPins && !tag}
        onclick={() => {
          onlyPins = false;
          tag = "";
        }}
      >
        <Icon name="notes" size={17} />Notes
      </button><button
        class="button small filter-button"
        aria-pressed={onlyPins}
        onclick={() => {
          onlyPins = !onlyPins;
          tag = "";
        }}
      >
        <Icon name="bookmark" size={17} />Pinned
      </button>
    </div>
    <nav class="files" aria-label="Notes and folders">
      <Tree
        notes={visible}
        folders={onlyPins || tag ? [] : w.vault?.folders || []}
        selected={w.path}
        pins={w.pins}
        open={select}
      />
    </nav>
    {#if tags.length}<div class="tags-area">
        <h3 class="eyebrow">Tags</h3>
        <div class="tags">
          {#each tags as t}<button
              class="tag"
              aria-pressed={tag === t}
              onclick={() => {
                tag = tag === t ? "" : t;
                onlyPins = false;
              }}
            >
              #{t}
            </button>{/each}
        </div>
      </div>{/if}
    <footer class="vault-status sidebar-footer">
      <button class="icon-button" aria-label="Vault settings" title="Vault settings"
        onclick={() => (dialog = "Vault options")}><Icon name="settings" size={21} /></button>
      <button class="icon-button" aria-label="Refresh vault" title="Refresh vault"
        onclick={refreshVault} disabled={!w.vault}><Icon name="refresh" size={21} /></button>
      <button class="icon-button" aria-label="Export vault as ZIP" title="Export vault as ZIP"
        onclick={() => void option("Export vault as ZIP")} disabled={!w.vault}><Icon name="cloud-export" size={21} /></button>
      <span class="sr-only" role="status">{w.status}</span>
    </footer>
  </aside>
  <section class="note" id="note" tabindex="-1">
    <header class="note-bar">
      <button
        class="button small files-toggle"
        onclick={() => {
          files = !files;
          if (files) details = false;
        }}
      >
        Notes
      </button>
      <div class="breadcrumb">{#if w.path}<Icon name="file" size={18} />{/if}<span>{w.path}</span></div>
      {#if w.path}<div class="note-actions">
          <div class="mode-switch" role="group" aria-label="Note mode">
            {#each ["Read", "Write"] as m}<button
                class="button small"
                aria-pressed={w.write === (m === "Write")}
                onclick={() => (w.write = m === "Write")}
              >
                {m}
              </button>{/each}
          </div>
          <button
            class="icon-button details-button"
            aria-label="Toggle note details"
            aria-expanded={details}
            title="Toggle note details"
            onclick={toggleDetails}
          >
            <Icon name="panel" size={20} />
          </button><button
            class="icon-button"
            aria-label="Note options"
            title="Note options"
            onclick={() => (dialog = "Note options")}
          >
            <Icon name="dots" size={21} />
          </button>
        </div>{/if}
    </header>
    <div class="note-scroll">
      {#if w.path}<div class="note-document">
          <h1>{title(w.path)}</h1>
          {#if w.write}<Editor
              body={w.body}
              edit={(s) => w.edit(s)}
            />{:else}<article class="rendered" use:readerLinks>
              {@html reader.html}
            </article>{/if}
        </div>{:else}<div class="note-empty">
          <h1>Your notes</h1>
          <p>Create a note or open a Markdown folder.</p>
          <button class="button secondary" onclick={() => w.start(true)}>
            Open vault folder
          </button>
        </div>{/if}
    </div>
    <footer class="note-status" class:expanded={!!w.notice || w.conflict}>
      <span id="notice" role="status">
        {#if w.status === "Saved on this device" && !w.notice && !w.conflict}<Icon name="check" size={16} />{/if}
        {statusText}{#if w.conflict}<button
            class="button small secondary"
            onclick={() => w.recover()}
          >
            Save draft as new note
          </button>{/if}
      </span>{#if w.path}<span id="word-count">
          {words}
          {words === 1 ? "word" : "words"}
        </span>{/if}
    </footer>
  </section>
  <aside class="context" aria-label="Note details">
    <header class="context-header"><h2>Note details</h2><button class="icon-button" aria-label="Close note details" title="Close note details" onclick={() => (details = false)}><Icon name="close" size={19} /></button></header>
    <section>
      <h2 class="eyebrow">Outline</h2>
      {#if w.write}<p class="quiet">
          Switch to Read to jump to a heading.
        </p>{:else}{#each reader.outline as h}<button
            class="outline-row"
            style:--indent={Math.max(0, h.level - 2)}
            onclick={() => jump(h.id)}
          >
            {h.text}
          </button>{:else}<p class="quiet">
            No headings in this note.
          </p>{/each}{/if}
    </section>
    <section id="backlinks-section">
      <h2 class="eyebrow">Backlinks</h2>
      {#each backlinks as n}<button
          class="backlink"
          onclick={() => select(n.path)}
        >
          <strong>{title(n.path)}</strong><small>{n.path}</small>
        </button>{:else}<p class="quiet">No notes link here yet.</p>{/each}
    </section>
  </aside>
  {#if w.path}<div class="details-rail" role="group" aria-label="Note details controls">
      <button class="icon-button" aria-label="Show backlinks" aria-expanded={details} title="Show backlinks" onclick={openBacklinks}><Icon name="layers" size={21} /></button>
      <button class="icon-button" aria-label="Open note details" aria-expanded={details} title="Open note details" onclick={toggleDetails}><Icon name="chevron-left" size={20} /></button>
    </div>{/if}
</main>
<div class="scrim" aria-hidden="true" onclick={closePanels}></div>
{#if dialog}{#key dialog}<Modal title={dialog} close={() => (dialog = "")}>
      {#if dialog === "Find a note" && w.vault}<Search
          id={w.vault.id}
          open={select}
        />
      {:else if dialog === "Vault options" || dialog === "Note options"}<div
          class="option-list"
        >
          {#each dialog === "Vault options" ? (w.vault ? ["Open vault folder", "New folder", "Import Markdown files", "Import Markdown folder", "Export vault as ZIP", "Trash"] : ["Open vault folder"]) : [w.pins.includes(w.path) ? "Unpin note" : "Pin note", "Rename or move", "Export Markdown", "Move to Trash"] as item}<button
              class="option"
              onclick={() => option(item)}
            >
              {item}
            </button>{/each}
        </div>
      {:else if dialog === "Trash"}{#each trash as p}<div class="trash-row">
            {p}<button
              class="button small secondary"
              onclick={() =>
                w.action(async () => {
                  const path = await command(w.vault!.id, "restore", {
                    path: p,
                  });
                  await w.refresh();
                  await w.load(path);
                  dialog = "";
                })}
            >
              Restore
            </button>
          </div>{:else}<p class="quiet">Trash is empty.</p>{/each}
      {:else if dialog === "Attachment"}<img
          src={image}
          style="max-width:100%"
          alt="Vault attachment"
        />
      {:else}<form
          onsubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label class="field-label" for="path">Name or path</label><input
            id="path"
            required
            bind:value={input}
          />
          <p class="helper">Use a slash to put it in a folder.</p>
          <div class="dialog-actions">
            <button
              class="button secondary"
              type="button"
              onclick={() => (dialog = "")}
            >
              Cancel
            </button><button class="button primary" disabled={w.busy}>
              {dialog === "Rename or move" ? "Save path" : "Create"}
            </button>
          </div>
        </form>{/if}
      {#if w.notice}<p class="form-error" role="alert">{w.notice}</p>{/if}
    </Modal>{/key}{/if}
