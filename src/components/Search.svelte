<script lang="ts">
  import { command } from "../lib/api";
  import { title } from "../lib/paths";
  let { id, open }: { id: string; open: (p: string) => void } = $props();
  let field:HTMLInputElement;
  let list:HTMLDivElement;
  function move(e:KeyboardEvent){
    const buttons=Array.from(list.querySelectorAll("button"));
    const i=buttons.indexOf(e.target as HTMLButtonElement);
    if(e.key==="Enter"&&e.target===field){e.preventDefault();buttons[0]?.click();}
    if(e.key==="ArrowDown"){e.preventDefault();buttons[Math.min(i+1,buttons.length-1)]?.focus();}
    if(e.key==="ArrowUp"){e.preventDefault();(buttons[i-1]||field).focus();}
  }
  let query = $state("");
  let results = $state<string[]>([]);
  let status = $state("");
  $effect(() => {
    const q = query;
    const token = id;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const r = await command(token, "search", { query: q });
        if (current) {
          results = r;
          status = r.length ? "" : "No matching notes.";
        }
      } catch (e) {
        if (current) status = String(e);
      }
    }, 120);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  });
</script>

<input
  type="search"
  aria-label="Search notes"
  placeholder="Search titles, text, or #tags"
  bind:this={field}
  onkeydown={move}
  bind:value={query}
/>
<div class="search-results" bind:this={list}>
  {#each results as p}<button class="result" onkeydown={move} onclick={() => open(p)}>
      <strong>{title(p)}</strong><small>{p}</small>
    </button>{/each}
  <p class="quiet">{status}</p>
</div>
