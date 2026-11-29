use crate::{
    catalog::{parser, parts, Meta},
    files::note,
};
use pulldown_cmark::{Event, LinkType, Tag};
fn stem(s: &str) -> &str {
    if note(s) {
        s.rsplit_once('.').unwrap().0
    } else {
        s
    }
}
fn join(base: &str, target: &str) -> String {
    let mut v: Vec<_> = base.split('/').filter(|s| !s.is_empty()).collect();
    for s in target.split('/') {
        match s {
            "" | "." => (),
            ".." => {
                v.pop();
            }
            _ => v.push(s),
        }
    }
    v.join("/")
}
pub fn resolve<'a>(all: &'a [Meta], source: &str, target: &str) -> Option<&'a str> {
    let folder = source.rsplit_once('/').map_or("", |p| p.0);
    for candidate in [
        join(if target.starts_with('/') { "" } else { folder }, target),
        join("", target),
    ] {
        if let Some(n) = all
            .iter()
            .find(|n| stem(&n.path).to_lowercase() == stem(&candidate).to_lowercase())
        {
            return Some(&n.path);
        }
    }
    if target.contains('/') {
        return None;
    }
    let mut matches = all.iter().filter(|n| {
        stem(n.path.rsplit('/').next().unwrap()).to_lowercase() == stem(target).to_lowercase()
    });
    let n = matches.next()?;
    matches.next().is_none().then_some(n.path.as_str())
}
pub fn rewrite(body: &str, source: &str, from: &str, to: &str, all: &[Meta]) -> String {
    let (_, md) = parts(body);
    let mut changes = vec![];
    for (event, range) in parser(md).into_offset_iter() {
        if let Event::Start(Tag::Link {
            link_type: LinkType::WikiLink { .. },
            ..
        }) = event
        {
            let raw = &md[range.clone()];
            let Some(inner) = raw.strip_prefix("[[").and_then(|s| s.strip_suffix("]]")) else {
                continue;
            };
            let end = inner.find(['#', '|']).unwrap_or(inner.len());
            let target = inner[..end].trim();
            if let Some(dest) = resolve(all, source, target) {
                if dest == from || source == from {
                    let dest = if dest == from { to } else { dest };
                    changes.push((range, format!("[[/{}{}]]", stem(dest), &inner[end..])));
                }
            }
        }
    }
    let mut out = body.to_owned();
    let prefix = body.len() - md.len();
    for (r, value) in changes.into_iter().rev() {
        out.replace_range(prefix + r.start..prefix + r.end, &value);
    }
    out
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn repairs_links_only() {
        let all = vec![Meta {
            path: "B.md".into(),
            ..Default::default()
        }];
        assert_eq!(
            rewrite(
                "See [[B#H|there]] and `[[B]]`",
                "A.md",
                "B.md",
                "New/B.md",
                &all
            ),
            "See [[/New/B#H|there]] and `[[B]]`"
        );
    }
}
