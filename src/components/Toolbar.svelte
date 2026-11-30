<script lang="ts">
  import { theme } from "../lib/theme.svelte";
  import Icon from "./Icon.svelte";
  import WindowControls from "./WindowControls.svelte";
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

<header class="topbar" data-tauri-drag-region>
  <div class="window-drag-strip" data-tauri-drag-region></div>
  <div class="brand" data-tauri-drag-region><span class="mark" data-tauri-drag-region><Icon name="book" size={17} /></span><span class="wordmark" data-tauri-drag-region>Typeset</span></div>
  <button class="button search-button" aria-label="Find a note" onclick={search}>
    <Icon name="search" size={20} /><span class="search-label">Find a note...</span><kbd>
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
    <button class="button daily-button" aria-label="Today" onclick={today}>
      <Icon name="calendar" size={20} /><span class="action-label">Today</span>
    </button><button class="button primary new-note-button" aria-label="New note" onclick={create}>
      <Icon name="plus" size={18} /><span class="action-label">New note</span>
    </button>
  </div>
  <WindowControls />
</header>
