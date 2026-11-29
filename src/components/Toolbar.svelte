<script lang="ts">
  let {
    search,
    today,
    create,
  }: { search: () => void; today: () => void; create: () => void } = $props();
</script>

<header class="topbar">
  <div class="brand"><span class="mark" aria-hidden="true">m</span>Typeset</div>
  <button class="button search-button" onclick={search}>
    <span class="icon icon-search"></span><span>Find a note</span><kbd>
      {navigator.platform.includes("Mac") ? "⌘" : "Ctrl"} K
    </kbd>
  </button>
  <div class="top-actions">
    <button class="button daily-button" onclick={today}>
      <span class="icon icon-calendar"></span>Today
    </button><button class="button primary" onclick={create}>+ New note</button>
  </div>
</header>
