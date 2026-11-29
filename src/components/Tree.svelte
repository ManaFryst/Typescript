<script lang="ts">
  import { title } from "../lib/paths";
  interface Props {
    notes: string[];
    folders: string[];
    selected: string;
    pins: string[];
    open: (p: string) => void;
  }
  let { notes, folders, selected, pins, open }: Props = $props();
  interface Branch {
    name: string;
    path: string;
    children: Map<string, Branch>;
    notes: string[];
  }
  function build(): Branch {
    const root: Branch = { name: "", path: "", children: new Map(), notes: [] };
    function branch(parts: string[]) {
      let n = root;
      for (const name of parts) {
        let b = n.children.get(name);
        if (!b) {
          b = {
            name,
            path: [n.path, name].filter(Boolean).join("/"),
            children: new Map(),
            notes: [],
          };
          n.children.set(name, b);
        }
        n = b;
      }
      return n;
    }
    for (const p of folders) branch(p.split("/"));
    for (const p of notes) branch(p.split("/").slice(0, -1)).notes.push(p);
    return root;
  }
  let tree = $derived(build());
</script>

{#snippet rows(n: Branch)}
  {#each [...n.children.values()] as child (child.path)}<details
      class="folder-branch"
      open
    >
      <summary class="folder-row">
        <span class="icon icon-folder"></span>{child.name}
      </summary>
      <div class="folder-items">{@render rows(child)}</div>
    </details>{/each}
  {#each n.notes as p (p)}<button
      class="file-row"
      aria-current={selected === p ? "page" : undefined}
      onclick={() => open(p)}
    >
      <span class="icon icon-file"></span><span class="file-title">
        {title(p)}
      </span>{#if pins.includes(p)}<span class="pin-mark"></span>{/if}
    </button>{/each}
{/snippet}
{@render rows(tree)}
