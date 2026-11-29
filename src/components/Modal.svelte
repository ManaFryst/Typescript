<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  let {
    title,
    close,
    children,
  }: { title: string; close: () => void; children: Snippet } = $props();
  let dialog: HTMLDialogElement;
  onMount(() => {
    dialog.showModal();
    (dialog.querySelector("input") || dialog.querySelector("button"))?.focus();
  });
</script>

<dialog class="dialog" aria-label={title} bind:this={dialog} onclose={close}>
  <div class="dialog-head">
    <h2>{title}</h2>
    <button
      class="icon-button"
      aria-label="Close"
      onclick={() => dialog.close()}
    >
      ×
    </button>
  </div>
  {@render children()}
</dialog>
