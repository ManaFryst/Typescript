#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod catalog;
mod files;
mod links;
mod operations;
use catalog::Index;
use files::*;
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{Emitter, Manager};
#[derive(Default, Serialize, Deserialize)]
struct Preferences {
    root: Option<PathBuf>,
}
pub struct Vault {
    root: PathBuf,
    index: Index,
    id: String,
    _watcher: RecommendedWatcher,
}
#[derive(Default, Clone)]
struct State(Arc<Mutex<Option<Vault>>>);
impl Vault {
    fn open(root: PathBuf, data: &Path, app: &tauri::AppHandle) -> Result<Self> {
        let root = root.canonicalize()?;
        anyhow::ensure!(root.is_dir(), "Vault is not a directory");
        let id = digest(&normal(&root));
        let mut index = Index::open(&data.join(format!("{id}.sqlite")))?;
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        let mut watcher = notify::recommended_watcher(move |e: notify::Result<notify::Event>| {
            if let Ok(e) = e {
                if !matches!(e.kind, notify::EventKind::Access(_)) {
                    let _ = tx.try_send(());
                }
            }
        })?;
        watcher.watch(&root, RecursiveMode::Recursive)?;
        let handle = app.clone();
        let token = id.clone();
        std::thread::spawn(move || {
            while rx.recv().is_ok() {
                std::thread::sleep(Duration::from_millis(300));
                while rx.try_recv().is_ok() {}
                let _ = handle.emit("vault-changed", &token);
            }
        });
        index.refresh(&root)?;
        Ok(Self {
            root,
            index,
            id,
            _watcher: watcher,
        })
    }
    fn snapshot(&self) -> Value {
        json!({"id":self.id,"name":self.root.file_name().unwrap_or_default().to_string_lossy(),"notes":self.index.catalog.notes,"folders":self.index.catalog.folders,"skipped":self.index.catalog.skipped})
    }
}
#[tauri::command]
async fn open_vault(
    app: tauri::AppHandle,
    state: tauri::State<'_, State>,
    choose: bool,
) -> std::result::Result<Value, String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<Value> {
        let data = app.path().app_data_dir()?;
        fs::create_dir_all(&data)?;
        let prefs = data.join("settings.json");
        let root = if choose {
            let Some(root) = rfd::FileDialog::new()
                .set_title("Open Markdown vault")
                .pick_folder()
            else {
                return Ok(Value::Null);
            };
            root
        } else if prefs.exists() {
            serde_json::from_slice::<Preferences>(&fs::read(&prefs)?)?
                .root
                .ok_or_else(|| anyhow::anyhow!("Choose a vault folder"))?
        } else {
            let p = data.join("Personal notes");
            if !p.exists() {
                fs::create_dir_all(&p)?;
                for (name, body) in STARTER {
                    write(&safe(&p, name)?, body.as_bytes(), true)?;
                }
            }
            p
        };
        let vault = Vault::open(root, &data, &app)?;
        let info = vault.snapshot();
        write(
            &prefs,
            &serde_json::to_vec(&Preferences {
                root: Some(vault.root.clone()),
            })?,
            false,
        )?;
        *shared
            .0
            .lock()
            .map_err(|_| anyhow::anyhow!("Vault unavailable"))? = Some(vault);
        Ok(info)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}
const STARTER: &[(&str, &str)] = &[
    ("Start here.md", include_str!("../starter/Start here.md")),
    (
        "Projects/Field notes.md",
        include_str!("../starter/Field notes.md"),
    ),
    (
        "Resources/Markdown basics.md",
        include_str!("../starter/Markdown basics.md"),
    ),
];
#[tauri::command]
async fn vault_command(
    state: tauri::State<'_, State>,
    id: String,
    request: operations::Request,
) -> std::result::Result<Value, String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<Value> {
        let mut lock = shared
            .0
            .lock()
            .map_err(|_| anyhow::anyhow!("Vault unavailable"))?;
        let vault = lock
            .as_mut()
            .filter(|v| v.id == id)
            .ok_or_else(|| anyhow::anyhow!("Vault changed. Reopen the note."))?;
        operations::run(vault, request)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}
fn main() {
    tauri::Builder::default()
        .manage(State::default())
        .invoke_handler(tauri::generate_handler![open_vault, vault_command])
        .run(tauri::generate_context!())
        .expect("Typeset desktop runtime");
}
