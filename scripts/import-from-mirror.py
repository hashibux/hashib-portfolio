#!/usr/bin/env python3
"""One-time import of text content from the previous (Oct-2026 design) mirror
into content/*.json, so the new design can render its tabs and detail pages
without the old folder.  Run once:  python3 scripts/import-from-mirror.py
The old folder is only read, never modified."""
import datetime
import html
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OLD = os.path.normpath(os.path.join(ROOT, "..", "itsbatu-mirror"))
SRC = os.path.normpath(os.path.join(ROOT, "..", "itsbatu-v2-src", "site"))
OUT = os.path.join(ROOT, "content")
os.makedirs(OUT, exist_ok=True)

if not os.path.isdir(OLD):
    sys.exit(f"old mirror not found at {OLD}")


def read(path, base=OLD):
    with open(os.path.join(base, path), encoding="utf-8") as f:
        return f.read()


def unescape(s):
    return html.unescape(s).strip()


def tweet_date(url):
    m = re.search(r"/status/(\d+)", url)
    if not m:
        return None
    tid = int(m.group(1))
    if tid < 1 << 32:  # not a snowflake
        return None
    ms = (tid >> 22) + 1288834974657
    return datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def date_from_label(label):
    """'Nov 2026' → ISO date (the 15th, noon UTC) when no snowflake is available."""
    try:
        d = datetime.datetime.strptime(label.strip(), "%b %Y")
        return d.replace(day=15, hour=12, tzinfo=datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    except ValueError:
        return "2026-01-01T12:00:00.000Z"


def handle_from_url(url):
    m = re.search(r"(?:x|twitter)\.com/([^/]+)/status/", url)
    return m.group(1) if m else ""


def avatar_data_uri(name):
    """A neutral initial avatar for people whose picture we do not have."""
    letter = next((c for c in name if c.isalnum()), "?")
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36">'
        '<rect width="36" height="36" rx="18" fill="#e9e9ec"/>'
        f'<text x="18" y="23" text-anchor="middle" font-family="Inter,Arial,sans-serif" '
        f'font-size="15" font-weight="500" fill="#8a8a8e">{html.escape(letter)}</text></svg>'
    )
    import urllib.parse
    return "data:image/svg+xml," + urllib.parse.quote(svg)


# ── shell ────────────────────────────────────────────────────────────────
shell = read("reads/index.html", SRC)
shell = re.sub(r'\s*<script type="module" src="https://static\.cloudflareinsights\.com.*?</script>', "", shell, flags=re.S)
with open(os.path.join(OUT, "shell.html"), "w", encoding="utf-8") as f:
    f.write(shell)

# ── skills ───────────────────────────────────────────────────────────────
skills_index = read("skills/index.html")
order = re.findall(r'<h2><a href="/skills/([^/]+)/">', skills_index)
assert len(order) == 43, len(order)
skills = []
for slug in order:
    page = read(f"skills/{slug}/index.html")
    sub = unescape(re.search(r'<p class="sub">(.*?)</p>', page, re.S).group(1))
    inst = re.search(r'<div class="install" data-command="([^"]*)" data-prompt="([^"]*)">', page)
    # description: first <p> after the install block
    after_install = re.split(r'<div class="install".*?</div>\s*</div>', page, maxsplit=1, flags=re.S)[1]
    desc = unescape(re.match(r'\s*<p>(.*?)</p>', after_install, re.S).group(1))
    what = re.search(r'<h2>What it does</h2>\s*(<(?:ul|ol)>.*?</(?:ul|ol)>)', page, re.S)
    files = re.search(r'<h2>Files</h2>\s*<p>(.*?)</p>', page, re.S)
    updated = re.search(r'Updated ([A-Z][a-z]+ \d{1,2}, \d{4})', page)
    md = re.search(r'<div class="skill-md">(.*?)</div></details>', page, re.S)
    raw_path = os.path.join(OLD, "skills", slug, "files", "SKILL.md")
    raw = open(raw_path, encoding="utf-8").read() if os.path.exists(raw_path) else None
    files_html = files.group(1)
    # The Files paragraph carries the download links; the Package / GitHub
    # sentence that follows them is rebuilt in the template.
    links = re.findall(r'<a href="([^"]+)" download>([^<]+)</a>', files_html)
    skills.append({
        "slug": slug,
        "sub": sub,
        "description": desc,
        "whatItDoes": what.group(1) if what else None,
        "files": [{"href": h, "name": n} for h, n in links if not h.endswith(".skill")],
        "package": f"/skills/{slug}.skill",
        "updated": updated.group(1) if updated else None,
        "skillMdHtml": md.group(1) if md else None,
        "skillMdRaw": raw,
        "command": html.unescape(inst.group(1)),
        "prompt": html.unescape(inst.group(2)),
        "cover": f"/skills/{slug}/cover.jpg",
        "video": f"/skills/{slug}/cover.mp4",
    })
missing = [s["slug"] for s in skills if not (s["whatItDoes"] and s["skillMdHtml"] and s["updated"] and s["skillMdRaw"] and s["files"])]
print("skills imported:", len(skills), "incomplete:", missing)
with open(os.path.join(OUT, "skills.json"), "w", encoding="utf-8") as f:
    json.dump(skills, f, ensure_ascii=False, indent=1)

# keep the two archived new-design skill pages as source of truth for the template
arch = os.path.join(OUT, "skill-pages-archived")
os.makedirs(arch, exist_ok=True)
for slug in ("date-craft", "responsive-strategy"):
    page = read(f"skills/{slug}/index.html", SRC)
    page = re.sub(r'\s*<script type="module" src="https://static\.cloudflareinsights\.com.*?</script>', "", page, flags=re.S)
    with open(os.path.join(arch, f"{slug}.html"), "w", encoding="utf-8") as f:
        f.write(page)

# ── reads ────────────────────────────────────────────────────────────────
reads = []
for slug in ("why-do-llms-need-browsers", "agents-are-the-new-apps", "next-era-of-hci"):
    page = read(f"reads/{slug}/index.html")
    title = unescape(re.search(r'<h1>(.*?)</h1>', page, re.S).group(1))
    subs = [unescape(x) for x in re.findall(r'<p class="sub">(.*?)</p>', page, re.S)]
    inner = re.search(r'<article class="article">(.*?)<button type="button" class="content-like"', page, re.S).group(1)
    inner = re.sub(r'^\s*<h1>.*?</h1>\s*', "", inner, count=1, flags=re.S)
    while inner.lstrip().startswith('<p class="sub">'):
        inner = re.sub(r'^\s*<p class="sub">.*?</p>\s*', "", inner, count=1, flags=re.S)
    reads.append({"slug": slug, "title": title, "subtitle": subs[0], "date": subs[1], "bodyHtml": inner.strip()})
print("reads imported:", [r["slug"] for r in reads])
with open(os.path.join(OUT, "reads.json"), "w", encoding="utf-8") as f:
    json.dump(reads, f, ensure_ascii=False, indent=1)

# ── thoughts (hot-takes.json) ────────────────────────────────────────────
writing = read("writing/index.html")
section = re.search(r'<section class="list" id="thoughts">(.*?)</section>', writing, re.S).group(1)
posts = re.findall(r'<li><a href="([^"]+)"[^>]*><span class="row-text">(.*?)</span><time>([^<]+)</time></a></li>', section, re.S)
takes = []
for url, text, label in posts:
    tid = re.search(r"/status/(\d+)", url).group(1)
    takes.append({
        "id": tid,
        "handle": "batukrskl",
        "name": "Batuhan Karasakal",
        "avatar": "/assets/hero/avatar.png",
        "date": tweet_date(url) or date_from_label(label),
        "text": unescape(text),
        "media": [],
        "url": url,
        "replies": 0,
        "likes": 0,
        "dateLabel": label.strip(),
    })
print("takes imported:", len(takes))
with open(os.path.join(OUT, "hot-takes.json"), "w", encoding="utf-8") as f:
    json.dump(takes, f, ensure_ascii=False, indent=1)

# ── curation ─────────────────────────────────────────────────────────────
curation = read("curation/index.html")
main = curation[curation.index("<main>"):curation.index("</main>")]
folders = []
for slug, name, ul in re.findall(r'<section class="list" id="([^"]+)"><h2>(.*?)</h2><ul>(.*?)</ul></section>', main, re.S):
    items = []
    for url, row, label in re.findall(r'<li><a href="([^"]+)"[^>]*><span class="row-text">(.*?)</span><time>([^<]+)</time></a></li>', ul, re.S):
        m = re.match(r'(.*?)\s*<span>(.*)</span>\s*$', row, re.S)
        author, text = (unescape(m.group(1)), unescape(m.group(2))) if m else ("", unescape(re.sub(r"<[^>]+>", "", row)))
        tid = re.search(r"/status/(\d+)", url).group(1)
        items.append({
            "id": tid,
            "handle": handle_from_url(url),
            "name": author,
            "avatar": avatar_data_uri(author),
            "date": tweet_date(url) or date_from_label(label),
            "text": text,
            "media": [],
            "url": url,
            "replies": 0,
            "likes": 0,
            "dateLabel": label.strip(),
        })
    folders.append({"slug": slug, "name": unescape(name), "description": f"{len(items)} saved posts", "items": items})
print("curation folders:", [(f["slug"], len(f["items"])) for f in folders])
with open(os.path.join(OUT, "curation.json"), "w", encoding="utf-8") as f:
    json.dump({"folders": folders}, f, ensure_ascii=False, indent=1)

# ── lab detail pages ─────────────────────────────────────────────────────
labs = []
for slug in ("composer", "sidenav", "smooth-state"):
    page = read(f"lab/{slug}/index.html")
    title = unescape(re.search(r'<h1>(.*?)</h1>', page, re.S).group(1))
    subs = [unescape(x) for x in re.findall(r'<p class="sub">(.*?)</p>', page, re.S)]
    inner = re.search(r'<article class="article prose">(.*?)<button type="button" class="content-like"', page, re.S).group(1)
    inner = re.sub(r'^\s*<h1>.*?</h1>\s*', "", inner, count=1, flags=re.S)
    while inner.lstrip().startswith('<p class="sub">'):
        inner = re.sub(r'^\s*<p class="sub">.*?</p>\s*', "", inner, count=1, flags=re.S)
    m = re.search(r'<meta name="description" content="([^"]*)"', page)
    labs.append({"slug": slug, "title": title, "subtitle": subs[0], "date": subs[1], "description": unescape(m.group(1)), "bodyHtml": inner.strip()})
print("lab pages imported:", [l["slug"] for l in labs])
with open(os.path.join(OUT, "lab.json"), "w", encoding="utf-8") as f:
    json.dump(labs, f, ensure_ascii=False, indent=1)

# ── misc ─────────────────────────────────────────────────────────────────
shutil.copyfile(os.path.join(OLD, "assets", "favicons", "gradient-32.png"), os.path.join(OUT, "favicon-gradient-32.png")) if os.path.exists(os.path.join(OLD, "assets", "favicons", "gradient-32.png")) else None
print("done → content/")
