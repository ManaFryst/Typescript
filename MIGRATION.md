# Migration plan
The HTML reference implements a three-pane vault, paper and charcoal theme, pink selection, responsive drawers, note CRUD, pins, Trash, tags, links, outline, daily notes, content search, import/export and keyboard shortcuts. It keeps the entire vault in browser storage. Its CSS and relative link semantics are reusable.
1. Checkpoint the shipped HTML.
2. Retain its styles and split navigation, editor, reader and commands into Svelte components.
3. Move file authority, search, safe writes and external change detection into Rust. Use native directory selection.
4. Exercise path validation, conflict handling and link resolution. Package on Windows and Linux runners.
