<script lang="ts">
  type Name =
    | "book" | "search" | "calendar" | "plus" | "file" | "folder"
    | "bookmark" | "panel" | "layers" | "chevron-left" | "chevron-right"
    | "settings" | "refresh" | "cloud-export" | "check" | "dots"
    | "close" | "notes" | "window-minimize" | "window-maximize" | "window-restore";
  let { name, size = 18 }: { name: Name; size?: number } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24"
  fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"
  stroke-linejoin="round" aria-hidden="true" focusable="false">
  {#if name === "book"}
    <path d="M5 4.5h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z"/><path d="M5 17.5a2 2 0 0 1 2-2h11M9 8h5M9 11h4"/>
  {:else if name === "search"}
    <circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>
  {:else if name === "calendar"}
    <rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/>
  {:else if name === "plus"}
    <path d="M12 5v14M5 12h14"/>
  {:else if name === "file"}
    <path d="M6 2.8h8l4 4V21H6a2 2 0 0 1-2-2V4.8a2 2 0 0 1 2-2zM14 2.8V7h4M8 11h7M8 14h7"/>
  {:else if name === "folder"}
    <path d="M3 6.5a2 2 0 0 1 2-2h5l2 2H19a2 2 0 0 1 2 2V19H3z"/>
  {:else if name === "bookmark"}
    <path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4z"/>
  {:else if name === "panel"}
    <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>
  {:else if name === "layers"}
    <path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>
  {:else if name === "chevron-left"}
    <path d="m15 18-6-6 6-6"/>
  {:else if name === "chevron-right"}
    <path d="m9 18 6-6-6-6"/>
  {:else if name === "settings"}
    <path d="M10 2h4l.6 2.3 2 1.1 2.3-.7 2 3.4-1.7 1.7v2.4l1.7 1.7-2 3.4-2.3-.7-2 1.1L14 20h-4l-.6-2.3-2-1.1-2.3.7-2-3.4 1.7-1.7V9.8L3.1 8.1l2-3.4 2.3.7 2-1.1z"/><circle cx="12" cy="11" r="2.8"/>
  {:else if name === "refresh"}
    <path d="M20 10a8 8 0 0 0-14.2-4.9L4 7M4 4v3h3M4 14a8 8 0 0 0 14.2 4.9L20 17M17 17h3v3"/>
  {:else if name === "cloud-export"}
    <path d="M7 18H6a4 4 0 0 1-.2-8A6.5 6.5 0 0 1 18.3 9a4.5 4.5 0 0 1-.3 9h-2M12 20v-9m-3 3 3-3 3 3"/>
  {:else if name === "check"}
    <path d="m4 12 5 5L20 6"/>
  {:else if name === "dots"}
    <circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>
  {:else if name === "close"}
    <path d="M5 5 19 19M19 5 5 19"/>
  {:else if name === "notes"}
    <path d="M5 3h11l3 3v15H5zM16 3v4h3M8 11h8M8 15h8"/>
  {:else if name === "window-minimize"}
    <path d="M5 17h14"/>
  {:else if name === "window-maximize"}
    <rect x="5" y="5" width="14" height="14" rx="1"/>
  {:else if name === "window-restore"}
    <path d="M8 8h11v11H8zM5 16V5h11"/>
  {/if}
</svg>
