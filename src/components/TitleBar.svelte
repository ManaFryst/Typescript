<script lang="ts">
  import Icon from "./Icon.svelte";
  import WindowControls from "./WindowControls.svelte";
</script>

<header class="app-titlebar" data-tauri-drag-region aria-label="Typeset title bar">
  <div class="titlebar-identity" data-tauri-drag-region>
    <span class="titlebar-app-icon" data-tauri-drag-region><Icon name="book" size={13} /></span>
    <span class="titlebar-name" data-tauri-drag-region>Typeset</span>
  </div>
  <nav class="titlebar-menus" aria-label="Application menus">
    {#each ["File", "Edit", "View", "Window", "Help"] as menu}
      <button class="titlebar-menu" type="button" disabled title="Coming soon">{menu}</button>
    {/each}
  </nav>
  <div class="titlebar-drag-fill" data-tauri-drag-region></div>
  <WindowControls />
</header>
