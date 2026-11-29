use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use tempfile::NamedTempFile;
pub type Result<T> = anyhow::Result<T>;

pub fn note(name: &str) -> bool {
    matches!(
        name.rsplit('.')
            .next()
            .unwrap_or("")
            .to_ascii_lowercase()
            .as_str(),
        "md" | "markdown" | "mdown" | "mkd" | "mkdn" | "txt"
    ) && name.contains('.')
}
pub fn normal(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}
pub fn safe(root: &Path, name: &str) -> Result<PathBuf> {
    let mut path = root.to_owned();
    for part in name.split('/') {
        let device = part.split('.').next().unwrap_or("").to_ascii_uppercase();
        anyhow::ensure!(
            !part.is_empty()
                && !part.starts_with('.')
                && !part.ends_with([' ', '.'])
                && part.trim() == part
                && !part
                    .chars()
                    .any(|c| c.is_control() || "<>:\\\"|?*".contains(c))
                && !matches!(device.as_str(), "CON" | "PRN" | "AUX" | "NUL")
                && !(device.len() == 4
                    && (device.starts_with("COM") || device.starts_with("LPT"))
                    && device.as_bytes()[3].is_ascii_digit()),
            "Invalid vault path: {name}"
        );
        path.push(part);
        deny_link(&path)?;
    }
    Ok(path)
}
pub fn deny_link(path: &Path) -> Result<()> {
    match fs::symlink_metadata(path) {
        Ok(m) => {
            anyhow::ensure!(!m.file_type().is_symlink(), "Linked paths are excluded");
            #[cfg(windows)]
            {
                use std::os::windows::fs::MetadataExt;
                anyhow::ensure!(
                    m.file_attributes() & 0x400 == 0,
                    "Reparse points are excluded"
                );
            }
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
        Err(e) => return Err(e.into()),
    }
    Ok(())
}
pub fn read(path: &Path) -> Result<String> {
    anyhow::ensure!(
        fs::metadata(path)?.len() <= 16 * 1024 * 1024,
        "Note exceeds 16 MiB"
    );
    Ok(fs::read_to_string(path)?)
}
pub fn write(path: &Path, bytes: &[u8], create: bool) -> Result<()> {
    let parent = path
        .parent()
        .ok_or_else(|| anyhow::anyhow!("Missing parent"))?;
    fs::create_dir_all(parent)?;
    let mut temp = NamedTempFile::new_in(parent)?;
    temp.write_all(bytes)?;
    if !create && path.exists() {
        temp.as_file()
            .set_permissions(fs::metadata(path)?.permissions())?;
    }
    temp.as_file().sync_all()?;
    if create {
        temp.persist_noclobber(path)?;
    } else {
        temp.persist(path)?;
    }
    #[cfg(unix)]
    fs::File::open(parent)?.sync_all()?;
    Ok(())
}
pub fn unique(root: &Path, name: &str) -> Result<String> {
    let p = safe(root, name)?;
    if !p.exists() {
        return Ok(name.into());
    }
    let stem = name.rsplit_once('.').unwrap_or((name, "md"));
    for n in 2.. {
        let s = format!("{} ({n}).{}", stem.0, stem.1);
        if !safe(root, &s)?.exists() {
            return Ok(s);
        }
    }
    unreachable!()
}
pub fn entries(root: &Path) -> impl Iterator<Item = walkdir::Result<walkdir::DirEntry>> {
    walkdir::WalkDir::new(root)
        .min_depth(1)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| {
            !e.file_name().to_string_lossy().starts_with('.') && deny_link(e.path()).is_ok()
        })
}
pub fn digest(body: &str) -> String {
    blake3::hash(body.as_bytes()).to_hex().to_string()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn confines_and_preserves() {
        let d = tempfile::tempdir().unwrap();
        for name in [
            "../a",
            ".obsidian/x",
            "A/../b",
            "x:y",
            "C:/x",
            "CON.md",
            "a\\b",
            "/x",
        ] {
            assert!(safe(d.path(), name).is_err());
        }
        let p = safe(d.path(), "中/a.md").unwrap();
        write(&p, b"one", true).unwrap();
        assert!(write(&p, b"two", true).is_err());
        assert_eq!(read(&p).unwrap(), "one");
        write(&p, b"three", false).unwrap();
        assert_eq!(read(&p).unwrap(), "three");
    }
}
