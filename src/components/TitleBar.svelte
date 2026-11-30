<script lang="ts">
  import WindowControls from "./WindowControls.svelte";
</script>

<header class="app-titlebar" data-tauri-drag-region aria-label="Typeset title bar">
  <nav class="titlebar-menus" aria-label="Application menus">
    {#each ["File", "Edit", "View", "Window", "Help"] as menu}
      <button class="titlebar-menu" type="button" disabled title="Coming soon">{menu}</button>
    {/each}
  </nav>
  <div class="titlebar-drag-fill" data-tauri-drag-region></div>
  <WindowControls />
</header>
