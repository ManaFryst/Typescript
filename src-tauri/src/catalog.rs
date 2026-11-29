use crate::files::*;
use pulldown_cmark::{Event, LinkType, Options, Parser, Tag};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    path::Path,
    time::UNIX_EPOCH,
};
#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Meta {
    pub path: String,
    pub tags: Vec<String>,
    pub links: Vec<String>,
}
#[derive(Serialize)]
pub struct Catalog {
    pub notes: Vec<Meta>,
    pub folders: Vec<String>,
    pub skipped: usize,
}
pub fn parser(body: &str) -> Parser<'_> {
    Parser::new_ext(
        body,
        Options::ENABLE_WIKILINKS
            | Options::ENABLE_TABLES
            | Options::ENABLE_STRIKETHROUGH
            | Options::ENABLE_TASKLISTS,
    )
}
pub fn parts(body: &str) -> (&str, &str) {
    if body
        .trim_start_matches('\u{feff}')
        .lines()
        .next()
        .map(str::trim_end)
        != Some("---")
    {
        return ("", body);
    }
    let mut offset = body.find('\n').map(|i| i + 1).unwrap_or(body.len());
    let start = offset;
    for line in body[start..].split_inclusive('\n') {
        if matches!(line.trim_end(), "---" | "...") {
            return (&body[start..offset], &body[offset + line.len()..]);
        }
        offset += line.len();
    }
    ("", body)
}
fn metadata(path: &str, body: &str) -> Meta {
    let (yaml, md) = parts(body);
    let mut tags = std::collections::BTreeSet::new();
    let mut links = vec![];
    if let Ok(value) = serde_yaml::from_str::<serde_yaml::Value>(yaml) {
        let field = &value["tags"];
        let items: Vec<&str> = if let Some(seq) = field.as_sequence() {
            seq.iter().filter_map(|v| v.as_str()).collect()
        } else {
            field.as_str().into_iter().collect()
        };
        for t in items {
            tags.insert(t.trim_start_matches('#').to_lowercase());
        }
    }
    let mut code = false;
    for e in parser(md) {
        match e {
            Event::Start(Tag::CodeBlock(_)) => code = true,
            Event::End(pulldown_cmark::TagEnd::CodeBlock) => code = false,
            Event::Start(Tag::Link {
                dest_url,
                link_type,
                ..
            }) => {
                let target = dest_url.split('#').next().unwrap_or("");
                if !target.is_empty()
                    && (matches!(link_type, LinkType::WikiLink { .. }) || note(target))
                {
                    links.push(if matches!(link_type, LinkType::WikiLink { .. }) {
                        target.to_string()
                    } else {
                        urlencoding::decode(target)
                            .unwrap_or_else(|_| target.into())
                            .into_owned()
                    });
                }
            }
            Event::Text(t) if !code => {
                for word in t.split_whitespace() {
                    if let Some(s) = word.strip_prefix('#') {
                        let tag: String = s
                            .chars()
                            .take_while(|c| c.is_alphanumeric() || "_/-".contains(*c))
                            .collect();
                        if tag.chars().any(|c| c.is_alphabetic() || c == '_') {
                            tags.insert(tag.to_lowercase());
                        }
                    }
                }
            }
            _ => (),
        }
    }
    Meta {
        path: path.into(),
        tags: tags.into_iter().collect(),
        links,
    }
}
pub struct Index {
    db: Connection,
    pub catalog: Catalog,
}
impl Index {
    pub fn open(file: &Path) -> Result<Self> {
        let db = Connection::open(file)?;
        db.execute_batch("CREATE TABLE IF NOT EXISTS docs(path TEXT PRIMARY KEY, stamp TEXT, meta TEXT, body TEXT);
            CREATE VIRTUAL TABLE IF NOT EXISTS lookup USING fts5(path,body,tokenize='trigram',content='docs',content_rowid='rowid');
            CREATE TRIGGER IF NOT EXISTS docs_ai AFTER INSERT ON docs BEGIN INSERT INTO lookup(rowid,path,body) VALUES(new.rowid,new.path,new.body); END;
            CREATE TRIGGER IF NOT EXISTS docs_ad AFTER DELETE ON docs BEGIN INSERT INTO lookup(lookup,rowid,path,body) VALUES('delete',old.rowid,old.path,old.body); END;
            PRAGMA recursive_triggers=ON;")?;
        Ok(Self {
            db,
            catalog: Catalog {
                notes: vec![],
                folders: vec![],
                skipped: 0,
            },
        })
    }
    pub fn refresh(&mut self, root: &Path) -> Result<()> {
        let tx = self.db.transaction()?;
        let cache: HashMap<String, (String, String)> = {
            let mut stmt = tx.prepare("SELECT path,stamp,meta FROM docs")?;
            let rows = stmt.query_map([], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?))))?;
            rows.collect::<rusqlite::Result<_>>()?
        };
        let mut seen = HashSet::new();
        let mut catalog = Catalog {
            notes: vec![],
            folders: vec![],
            skipped: 0,
        };
        for entry in entries(root) {
            let Ok(e) = entry else {
                catalog.skipped += 1;
                continue;
            };
            let path = normal(e.path().strip_prefix(root)?);
            if e.file_type().is_dir() {
                catalog.folders.push(path);
                continue;
            }
            if !e.file_type().is_file() || !note(&path) {
                continue;
            }
            let m = e.metadata()?;
            let stamp = format!(
                "{}:{}",
                m.len(),
                m.modified()?
                    .duration_since(UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_nanos()
            );
            if let Some((s, meta)) = cache.get(&path) {
                if *s == stamp {
                    catalog.notes.push(serde_json::from_str(meta)?);
                    seen.insert(path);
                    continue;
                }
            }
            let Ok(body) = read(e.path()) else {
                catalog.skipped += 1;
                continue;
            };
            let meta = metadata(&path, &body);
            tx.execute(
                "INSERT OR REPLACE INTO docs VALUES(?1,?2,?3,?4)",
                params![
                    path,
                    stamp,
                    serde_json::to_string(&meta)?,
                    body.to_lowercase()
                ],
            )?;
            seen.insert(path);
            catalog.notes.push(meta);
        }
        for path in cache.keys().filter(|p| !seen.contains(*p)) {
            tx.execute("DELETE FROM docs WHERE path=?1", [path])?;
        }
        tx.commit()?;
        catalog.notes.sort_by_key(|n| n.path.to_lowercase());
        catalog.folders.sort();
        self.catalog = catalog;
        Ok(())
    }
    pub fn search(&self, query: &str) -> Result<Vec<String>> {
        let q = query.to_lowercase();
        let words: Vec<_> = q.split_whitespace().collect();
        let mut conditions = Vec::new();
        let mut args = Vec::<String>::new();
        let mut phrases = Vec::new();
        for word in words {
            if let Some(tag) = word.strip_prefix('#') {
                conditions.push(
                    "EXISTS(SELECT 1 FROM json_each(docs.meta,'$.tags') WHERE instr(value,?)>0)",
                );
                args.push(tag.to_owned());
            } else if word.chars().count() >= 3 {
                phrases.push(format!("\"{}\"", word.replace('"', "\"\"")));
            } else {
                conditions.push("(instr(lower(path),?)>0 OR instr(body,?)>0)");
                args.extend([word.to_owned(), word.to_owned()]);
            }
        }
        if !phrases.is_empty() {
            conditions.push("rowid IN (SELECT rowid FROM lookup WHERE lookup MATCH ?)");
            args.push(phrases.join(" AND "));
        }
        let mut sql = String::from("SELECT path FROM docs");
        if !conditions.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&conditions.join(" AND "));
        }
        sql.push_str(" ORDER BY (instr(lower(path),?)>0) DESC,path COLLATE NOCASE LIMIT 80");
        args.push(q);
        let mut stmt = self.db.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(args), |r| r.get(0))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rebuilds_tags_search_and_links() {
        let d = tempfile::tempdir().unwrap();
        let root = d.path().join("vault");
        let path = root.join("Résumé.md");
        write(
            &path,
            b"---\ntags: [memo]\n---\nOn Tuesday [[Projects/B|note]]",
            true,
        )
        .unwrap();
        let mut idx = Index::open(&d.path().join("index.db")).unwrap();
        idx.refresh(&root).unwrap();
        assert_eq!(idx.search("ues #memo").unwrap(), ["Résumé.md"]);
        assert_eq!(idx.catalog.notes[0].links, ["Projects/B"]);
        write(&path, b"Wednesday #new", false).unwrap();
        idx.refresh(&root).unwrap();
        assert!(idx.search("Tuesday").unwrap().is_empty());
        assert_eq!(idx.search("ed #new").unwrap().len(), 1);
        std::fs::remove_file(path).unwrap();
        idx.refresh(&root).unwrap();
        assert!(idx.search("Wednesday").unwrap().is_empty());
    }
}
