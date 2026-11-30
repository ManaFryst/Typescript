<script lang="ts">
  import { onMount } from "svelte";
  import { isTauri } from "@tauri-apps/api/core";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import Icon from "./Icon.svelte";

  let maximized = $state(false);

  async function syncMaximized() {
    if (!isTauri()) return;
    maximized = await getCurrentWindow().isMaximized();
  }

  async function minimize() {
    if (!isTauri()) return;
    await getCurrentWindow().minimize();
  }

  async function toggleMaximize() {
    if (!isTauri()) return;
    await getCurrentWindow().toggleMaximize();
    await syncMaximized();
  }

  async function close() {
    if (!isTauri()) return;
    await getCurrentWindow().close();
  }

  onMount(() => { void syncMaximized(); });
</script>

<svelte:window onresize={() => void syncMaximized()} />

<div class="window-controls" role="group" aria-label="Window controls">
  <button class="window-control" aria-label="Minimize window" title="Minimize" onclick={() => void minimize()}>
    <Icon name="window-minimize" size={16} />
  </button>
  <button class="window-control" aria-label={maximized ? "Restore window" : "Maximize window"}
    title={maximized ? "Restore" : "Maximize"} onclick={() => void toggleMaximize()}>
    <Icon name={maximized ? "window-restore" : "window-maximize"} size={16} />
  </button>
  <button class="window-control close-control" aria-label="Close window" title="Close" onclick={() => void close()}>
    <Icon name="close" size={16} />
  </button>
</div>
