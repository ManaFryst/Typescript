<script lang="ts">
  let {
    search,
    today,
    create,
    theme,
    toggleTheme,
  }: {
    search: () => void;
    today: () => void;
    create: () => void;
    theme: "light" | "dark";
    toggleTheme: () => void;
  } = $props();
</script>

<header class="topbar">
  <div class="brand"><span class="mark" aria-hidden="true">m</span>Typeset</div>
  <button class="button search-button" onclick={search}>
    <span class="icon icon-search"></span><span>Find a note</span><kbd>
      {navigator.platform.includes("Mac") ? "⌘" : "Ctrl"} K
    </kbd>
  </button>
  <div class="top-actions">
    <button
      class="icon-button theme-toggle"
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={theme === "dark"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      onclick={toggleTheme}
    ><span aria-hidden="true">{theme === "dark" ? "☀" : "◐"}</span></button>
    <button class="button daily-button" onclick={today}>
      <span class="icon icon-calendar"></span>Today
    </button><button class="button primary" onclick={create}>+ New note</button>
  </div>
</header>
