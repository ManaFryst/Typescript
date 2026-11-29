use crate::{files::*, links, Vault};
use base64::Engine;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    fs,
    io::{copy, Write},
    path::Path,
};
#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
pub enum Request {
    List,
    Search {
        query: String,
    },
    Read {
        path: String,
    },
    Save {
        path: String,
        body: String,
        expected: String,
    },
    ImportNote {
        path: String,
        body: String,
    },
    Create {
        path: String,
        body: String,
    },
    Folder {
        path: String,
    },
    Rename {
        path: String,
        to: String,
        expected: String,
    },
    Trash {
        path: String,
        expected: String,
    },
    TrashList,
    Restore {
        path: String,
    },
    Import {
        folder: bool,
    },
    Export {
        path: Option<String>,
    },
    Image {
        path: String,
    },
    External {
        url: String,
    },
}
fn checked(root: &Path, name: &str) -> Result<std::path::PathBuf> {
    anyhow::ensure!(note(name), "Use a Markdown or text extension");
    safe(root, name)
}
fn verify(path: &Path, expected: &str) -> Result<String> {
    let body = read(path)?;
    anyhow::ensure!(
        digest(&body) == expected,
        "The file changed on disk. Save your draft as a new note."
    );
    Ok(body)
}
fn bin(root: &Path) -> Result<std::path::PathBuf> {
    let p = root.join(".typeset-trash");
    deny_link(&p)?;
    Ok(p)
}
pub fn run(v: &mut Vault, req: Request) -> Result<Value> {
    let root = &v.root;
    match req {
        Request::List => {
            v.index.refresh(root)?;
            Ok(v.snapshot())
        }
        Request::Search { query } => Ok(json!(v.index.search(&query)?)),
        Request::Read { path } => {
            let body = read(&checked(root, &path)?)?;
            Ok(json!({"revision":digest(&body),"body":body}))
        }
        Request::Save {
            path,
            body,
            expected,
        } => {
            let p = checked(root, &path)?;
            verify(&p, &expected)?;
            anyhow::ensure!(body.len() <= 16 * 1024 * 1024, "Note exceeds 16 MiB");
            write(&p, body.as_bytes(), false)?;
            Ok(json!(digest(&body)))
        }
        Request::ImportNote { path, body } => {
            let target = unique(root, &path)?;
            anyhow::ensure!(body.len() <= 16 * 1024 * 1024, "Note exceeds 16 MiB");
            write(&checked(root, &target)?, body.as_bytes(), true)?;
            Ok(json!(target))
        }
        Request::Create { path, body } => {
            anyhow::ensure!(body.len() <= 16 * 1024 * 1024, "Note exceeds 16 MiB");
            write(&checked(root, &path)?, body.as_bytes(), true)?;
            Ok(json!(path))
        }
        Request::Folder { path } => {
            let p = safe(root, &path)?;
            fs::create_dir_all(p.parent().unwrap())?;
            fs::create_dir(p)?;
            Ok(Value::Null)
        }
        Request::Trash { path, expected } => {
            let p = checked(root, &path)?;
            verify(&p, &expected)?;
            let b = bin(root)?;
            let dest = unique(&b, &path)?;
            transfer(&p, &safe(&b, &dest)?)?;
            Ok(Value::Null)
        }
        Request::TrashList => {
            let b = bin(root)?;
            let mut names = vec![];
            if b.exists() {
                for e in entries(&b) {
                    let e = e?;
                    if e.file_type().is_file() {
                        names.push(normal(e.path().strip_prefix(&b)?));
                    }
                }
            }
            Ok(json!(names))
        }
        Request::Restore { path } => {
            let b = bin(root)?;
            let dest = unique(root, &path)?;
            transfer(&checked(&b, &path)?, &checked(root, &dest)?)?;
            Ok(json!(dest))
        }
        Request::Rename { path, to, expected } => {
            if path == to {
                return Ok(json!(to));
            }
            let src = checked(root, &path)?;
            let dest = checked(root, &to)?;
            let source = verify(&src, &expected)?;
            v.index.refresh(root)?;
            let all = &v.index.catalog.notes;
            let new = links::rewrite(&source, &path, &path, &to, all);
            write(&dest, new.as_bytes(), true)?;
            // Keep the original until all inbound edits have been written. A failure leaves both notes recoverable.
            for n in all.iter().filter(|n| {
                n.path != path
                    && n.links
                        .iter()
                        .any(|t| links::resolve(all, &n.path, t) == Some(path.as_str()))
            }) {
                let p = checked(root, &n.path)?;
                let before = read(&p)?;
                let after = links::rewrite(&before, &n.path, &path, &to, all);
                if before != after {
                    verify(&p, &digest(&before))?;
                    write(&p, after.as_bytes(), false)?;
                }
            }
            verify(&src, &expected)?;
            fs::remove_file(src)?;
            Ok(json!(to))
        }
        Request::Import { folder } => {
            let files = if folder {
                let Some(dir) = rfd::FileDialog::new().pick_folder() else {
                    return Ok(json!(0));
                };
                let mut list = vec![];
                for e in entries(&dir) {
                    let e = e?;
                    if e.file_type().is_file() {
                        let name = normal(e.path().strip_prefix(&dir)?);
                        if note(&name) {
                            list.push((name, e.into_path()));
                        }
                    }
                }
                list
            } else {
                rfd::FileDialog::new()
                    .add_filter(
                        "Markdown and text",
                        &["md", "markdown", "mdown", "mkdn", "mkd", "txt"],
                    )
                    .pick_files()
                    .unwrap_or_default()
                    .into_iter()
                    .map(|p| {
                        (
                            p.file_name()
                                .unwrap_or_default()
                                .to_string_lossy()
                                .into_owned(),
                            p,
                        )
                    })
                    .collect()
            };
            let mut count = 0;
            for (name, p) in files {
                deny_link(&p)?;
                let body = read(&p)?;
                let dest = unique(root, &name)?;
                write(&checked(root, &dest)?, body.as_bytes(), true)?;
                count += 1;
            }
            Ok(json!(count))
        }
        Request::Export { path } => {
            let filename = path
                .as_deref()
                .and_then(|s| s.rsplit('/').next())
                .unwrap_or("Typeset vault.zip");
            let Some(out) = rfd::FileDialog::new().set_file_name(filename).save_file() else {
                return Ok(Value::Null);
            };
            if let Some(name) = path {
                let body = read(&checked(root, &name)?)?;
                write(&out, body.as_bytes(), false)?;
            } else {
                let mut temp = tempfile::NamedTempFile::new_in(out.parent().unwrap())?;
                let mut zip = zip::ZipWriter::new(temp.as_file_mut());
                let opts = zip::write::SimpleFileOptions::default()
                    .compression_method(zip::CompressionMethod::Stored);
                for e in entries(root) {
                    let e = e?;
                    let path = e.path();
                    if path == out
                        || path.canonicalize().ok() == out.canonicalize().ok() && out.exists()
                    {
                        continue;
                    }
                    let name = normal(path.strip_prefix(root)?);
                    if e.file_type().is_dir() {
                        zip.add_directory(name, opts)?;
                    } else if e.file_type().is_file() && note(&name) {
                        zip.start_file(name, opts)?;
                        copy(&mut fs::File::open(path)?, &mut zip)?;
                    }
                }
                zip.finish()?.flush()?;
                temp.as_file().sync_all()?;
                temp.persist(out)?;
            }
            Ok(Value::Null)
        }
        Request::Image { path } => {
            let p = safe(root, &path)?;
            let kind = match p
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_lowercase()
                .as_str()
            {
                "jpg" | "jpeg" => "jpeg",
                "png" => "png",
                "gif" => "gif",
                "webp" => "webp",
                _ => anyhow::bail!("Unsupported image format"),
            };
            anyhow::ensure!(
                fs::metadata(&p)?.len() <= 8 * 1024 * 1024,
                "Image exceeds 8 MiB"
            );
            Ok(json!(format!(
                "data:image/{kind};base64,{}",
                base64::engine::general_purpose::STANDARD.encode(fs::read(p)?)
            )))
        }
        Request::External { url } => {
            let u = tauri::Url::parse(&url)?;
            anyhow::ensure!(
                matches!(u.scheme(), "https" | "http" | "mailto"),
                "Unsupported URL"
            );
            open::that(u.as_str())?;
            Ok(Value::Null)
        }
    }
}
fn transfer(src: &Path, dest: &Path) -> Result<()> {
    fs::create_dir_all(dest.parent().unwrap())?;
    fs::hard_link(src, dest)?;
    fs::remove_file(src)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::Index;
    #[test]
    fn command_lifecycle_preserves_conflicting_edits_and_restores_without_clobber() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let root = dir.path().join("vault");
        fs::create_dir(&root)?;
        let mut v = Vault {
            root: root.clone(),
            index: Index::open(&dir.path().join("index.sqlite"))?,
            id: "test".into(),
            _watcher: notify::recommended_watcher(|_: notify::Result<notify::Event>| {})?,
        };
        let path = "Projects/A.md".to_owned();
        run(
            &mut v,
            Request::Create {
                path: path.clone(),
                body: "one".into(),
            },
        )?;
        run(
            &mut v,
            Request::Create {
                path: "Ref.md".into(),
                body: "[[Projects/A#Heading|alias]]".into(),
            },
        )?;
        let rev = run(&mut v, Request::Read { path: path.clone() })?["revision"]
            .as_str()
            .unwrap()
            .to_owned();
        fs::write(root.join(&path), "external")?;
        assert!(run(
            &mut v,
            Request::Save {
                path: path.clone(),
                body: "stale".into(),
                expected: rev
            }
        )
        .is_err());
        assert_eq!(read(&root.join(&path))?, "external");
        let dest = "Archive/A.md".to_string();
        run(
            &mut v,
            Request::Rename {
                path,
                to: dest.clone(),
                expected: digest("external"),
            },
        )?;
        assert_eq!(read(&root.join("Ref.md"))?, "[[/Archive/A#Heading|alias]]");
        run(
            &mut v,
            Request::Trash {
                path: dest.clone(),
                expected: digest("external"),
            },
        )?;
        run(
            &mut v,
            Request::Create {
                path: dest.clone(),
                body: "replacement".into(),
            },
        )?;
        assert_eq!(
            run(&mut v, Request::Restore { path: dest.clone() })?,
            json!("Archive/A (2).md")
        );
        assert_eq!(read(&root.join(dest))?, "replacement");
        assert_eq!(read(&root.join("Archive/A (2).md"))?, "external");
        Ok(())
    }
}
