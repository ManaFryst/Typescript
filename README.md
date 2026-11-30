# Typeset Desktop
Typeset opens a local Markdown folder as a vault. The first launch creates a small Personal notes vault in the app data directory. Use **Vault options → Open vault folder** to work directly in an existing folder. To migrate notes from the HTML edition, export its vault ZIP, extract it, then open the extracted folder. Browser pins, selection and deleted notes are specific to that browser profile.

## Development
Install Node 22.13+ and stable Rust. Windows builds normally use MSVC C++ Build Tools, the Windows SDK and WebView2. On Linux install WebKitGTK 4.1 development files, librsvg, libayatana-appindicator, build-essential, OpenSSL, libxdo and patchelf. On Wayland a working WebKitGTK runtime and a desktop file-picker portal are required. [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

```sh
npm ci
npm run tauri dev
```

Run `npm run check`, `npm test` and `npm run build` for the frontend. Run `cargo fmt --manifest-path src-tauri/Cargo.toml --check`, `cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` and `cargo test --locked --manifest-path src-tauri/Cargo.toml` for Rust. For a Windows installer run `npm run tauri build -- --bundles nsis`. On Linux use `npm run tauri build -- --bundles deb,appimage`. Generated packages are under `src-tauri/target/release/bundle`.

## Using the workspace
- Write or read Markdown, switch with Ctrl/Cmd+E, save with Ctrl/Cmd+S and search with Ctrl/Cmd+K. Search supports multiple terms and #tags. Today opens the local calendar day's note.
- Use the half-filled circle in the top bar to cycle through System, Light, and Dark. Typeset remembers an explicit choice on this device.
- The vault and note panels float over a dotted workspace. The right edge controls open note details and backlinks; the vault footer opens options, refreshes the vault, and exports a ZIP.
- The app window has no system title bar. Its integrated top strip has File, Edit, View, Window and Help placeholders on the left, a drag area in the middle, and minimize, maximize or restore, and close controls at the far right.
- Create nested folders and notes, pin notes and restore from Trash. A name collision during restore or import produces a numbered filename.
- Follow wikilinks, aliases, heading links, relative Markdown links and backlinks. Renaming repairs affected wikilinks. Ordinary Markdown link text is preserved.
- Open local PNG, JPEG, GIF and WebP attachments by clicking image references. Remote links open in the system browser. YAML tag lists and inline hashtags appear in the sidebar.
- Vault options can copy Markdown from selected files or a folder. Vault ZIP exports include notes and visible empty folders. To back up attachments, settings and Trash too, copy the vault directory using your file manager.

## Architecture
Svelte 5 components in `src/components` use shared base styles plus the floating workspace styles in `src/scratchboard.css`. A typed IPC client defines request payloads and results. The workspace controller serializes navigation and saves, debounces writes and retains the active unsaved draft in local WebView storage. Marked and DOMPurify load when Read mode needs them. The native textarea keeps system editing, input methods and spellchecking.

Rust owns the selected root and evaluates each relative path. Native dialogs select import, export and vault destinations. The webview receives no general filesystem or shell permissions. The native index stores lowercase searchable text and parsed metadata in per-vault SQLite cache files under app data. Scans process one body at a time and compare modification time and size to reuse metadata. The sidebar receives paths, links and tags, plus the active document on demand. A native watcher coalesces changes and the frontend refreshes through the same serialized command queue. Source Markdown can be opened independently of Typeset. Quit the app before removing a cache file to rebuild it.

`src-tauri/src/files.rs` handles path checks and same-directory atomic replacements. Saves compare the file content hash with the editor's revision. After a conflict, **Save draft as new note** preserves the editor version separately. Trash retains files under `.typeset-trash`. A rename creates the destination before editing incoming references and removes the original last. An interrupted multi-file rename may leave both copies and partially updated links. Inspect both notes before retrying.

## Builds and acceptance
The GitHub Actions workflow runs on hosted Windows x86_64 and Ubuntu x86_64 runners. Push this repository with `.github` at the repository root, or choose **Actions → Desktop development builds → Run workflow**. Successful jobs upload unsigned development installers to the run. Signing and macOS packaging are outside this build configuration. [Tauri GitHub Actions guide](https://v2.tauri.app/distribute/pipelines/github/)

The visual reference and migration checkpoint are under `reference/` and `MIGRATION.md`. Desktop acceptance includes editing while another application changes the active note, recovering a draft after termination, restoring a name collision, testing a Wayland picker and checking layouts at 650, 900 and 1280 pixels. Native runtime and installer checks are tracked separately from component and filesystem tests.

## Current limits
Notes must be UTF-8 and at most 16 MiB. Unsupported entries are counted in the status area. Hidden paths, symlinks and Windows reparse points are excluded. Trash moves use filesystem hard links, which require a supporting filesystem. SQLite FTS5 trigram search indexes substring queries of three characters or more. Shorter terms scan cached text. Results are capped at 80. Large-vault indexing and search latency still need measurement. A save detects changes before replacement; other programs that write in the brief interval between verification and replacement can still race it. Multi-process writes to the same vault are best avoided. Recovery depends on WebView storage capacity. PNG/JPEG/GIF/WebP previews support note-relative paths up to 8 MiB. Obsidian plug-ins, Canvas, block references and a global attachment resolver are outside this version.

