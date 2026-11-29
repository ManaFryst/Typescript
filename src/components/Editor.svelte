<script lang="ts">
  import { onMount } from "svelte";
  let { body, edit }: { body: string; edit: (value: string) => void } =
    $props();
  let editor: HTMLTextAreaElement;
  onMount(() => editor.focus());
</script>

<textarea
  id="editor"
  aria-label="Markdown source"
  placeholder="Start writing in Markdown…"
  bind:this={editor}
  value={body}
  oninput={(e) => edit(e.currentTarget.value)}></textarea>
