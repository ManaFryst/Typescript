<script lang="ts">
  import { theme } from "../lib/theme.svelte";
  let {
    search,
    today,
    create,
  }: {
    search: () => void;
    today: () => void;
    create: () => void;
  } = $props();
</script>

<header class="topbar">
  <div class="brand"><span class="mark" aria-hidden="true">m</span><span class="wordmark">Typeset</span></div>
  <button class="button search-button" onclick={search}>
    <span class="icon icon-search"></span><span>Find a note</span><kbd>
      {navigator.platform.includes("Mac") ? "⌘" : "Ctrl"} K
    </kbd>
  </button>
  <div class="top-actions">
    <button
      class="icon-button theme-toggle"
      aria-label={theme.label}
      title={theme.label}
      onclick={() => theme.cycle()}
    ><span class="icon icon-theme" aria-hidden="true"></span></button>
    <button class="button daily-button" onclick={today}>
      <span class="icon icon-calendar"></span>Today
    </button><button class="button primary" onclick={create}>+ New note</button>
  </div>
</header>
