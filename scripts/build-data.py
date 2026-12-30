#!/usr/bin/env python3
"""Builds every generated file of the mirror from content/:
  · index.html + the seven tab shells (body[data-tab] + title + aria-current)
  · skills/list.html, reads/list.html, cases/list.html
  · curation.json, hot-takes.json
  · skills/<slug>/index.html (2 archived new-design pages kept verbatim,
    41 rebuilt with the same template from content/skills.json)
  · reads/<slug>/index.html and lab/<slug>/index.html (same case-page layout)
Run:  python3 scripts/build-data.py   (or `--check` to verify nothing drifted)"""
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
C = os.path.join(ROOT, "content")


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def write(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


def load(name):
    return json.loads(read(os.path.join(C, name)))


OUT = {}
TABS = [
    # key, directory, body data-tab, href, <title>
    ("work", "", None, "/", "Hashib — Product Designer"),
    ("feed", "feed", "feed", "/feed/", "Feed · Hashib"),
    ("reads", "reads", "reads", "/reads/", "Reads · Hashib"),
    ("takes", "thoughts", "takes", "/thoughts/", "Thoughts · Hashib"),
    ("cases", "cases", "cases", "/cases/", "Cases · Hashib"),
    ("skills", "skills", "skills", "/skills/", "Skills · Hashib"),
    ("lab", "lab", "lab", "/lab/", "Lab · Hashib"),
    ("curation", "curation", "curation", "/curation/", "Curation · Hashib"),
]

# ── shells ───────────────────────────────────────────────────────────────
shell = read(os.path.join(C, "shell.html"))
m = re.search(r"<title>.*?</title>", shell)
for key, folder, tab, href, title in TABS:
    page = shell.replace(m.group(0), f"<title>{title}</title>", 1)
    page = page.replace('<body data-tab="reads">', f'<body data-tab="{tab}">' if tab else "<body>", 1)
    page = page.replace('<a href="/reads/" aria-current="page">Reads</a>', '<a href="/reads/">Reads</a>', 1)
    if href != "/reads/":
        page = page.replace(f'<a href="{href}">', f'<a href="{href}" aria-current="page">', 1)
    OUT[os.path.join(folder, "index.html") if folder else "index.html"] = page

# ── skills / reads / cases lists ─────────────────────────────────────────
skills = load("skills.json")
cards = []
for s in skills:
    slug = html.escape(s["slug"])
    cards.append(
        f'  <a class="skill-card" href="/skills/{slug}/">'
        f'<div class="skill-cover"><video src="/skills/{slug}/cover.mp4" poster="/skills/{slug}/cover.jpg" muted loop playsinline preload="none" aria-hidden="true"></video></div>'
        f'<div class="skill-card-text"><h2><span class="slash" aria-hidden="true">/</span>{slug}</h2><p>{html.escape(s["sub"])}</p></div>'
        f"</a>"
    )
OUT["skills/list.html"] = ('<div class="skill-grid">\n' + "\n".join(cards) + "\n</div>\n") if cards else '<p class="takes-empty">Nothing here yet.</p>\n'

# A small page glyph for a read; the real list's illustrations were not archived.
READ_ICON = (
    '<svg viewBox="0 0 44 44" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.5" '
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<rect x="9" y="6" width="26" height="32" rx="4"/><path d="M15 15h14M15 21h14M15 27h9"/></svg>'
)
reads = load("reads.json")
rows = []
for r in reads:
    slug = html.escape(r["slug"])
    rows.append(
        f'  <a class="row" href="/reads/{slug}/">'
        f'<div class="thumb" aria-hidden="true">{READ_ICON}</div>'
        f'<div><h2>{html.escape(r["title"])}</h2><p>{html.escape(r["subtitle"])}</p></div>'
        f"</a>"
    )
OUT["reads/list.html"] = ('<div class="list">\n' + "\n".join(rows) + "\n</div>\n") if rows else '<p class="takes-empty">Nothing here yet.</p>\n'

# The live Cases list was never archived; keep the empty state the app shows.
OUT["cases/list.html"] = '<p class="takes-empty">No cases yet.</p>\n'

OUT["curation.json"] = read(os.path.join(C, "curation.json"))
OUT["hot-takes.json"] = read(os.path.join(C, "hot-takes.json"))

# ── skill pages ──────────────────────────────────────────────────────────
archived = read(os.path.join(C, "skill-pages-archived", "date-craft.html"))

arch_head = archived[: archived.index("<body")]
install_block = re.search(r'<div class="install".*?</div>\s*</div>', archived, re.S).group(0)
doc_head = re.search(r'<div class="skill-doc-head">.*?</span></div>', archived, re.S).group(0)
tail_scripts = archived[archived.index("</article></main>") + len("</article></main>"):]
for s in skills:
    slug = s["slug"]
    if slug in ("date-craft", "responsive-strategy"):
        continue
    title = html.escape(f'{slug} · Skills')
    desc = html.escape(s["sub"], quote=True)
    head = (
        '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
        f'<title>{title}</title><meta name="description" content="{desc}">'
        f'<meta property="og:title" content="{html.escape(slug + " — an agent skill by Hashib", quote=True)}">'
        f'<meta property="og:description" content="{desc}">'
        f'<meta property="og:image" content="https://itsbatu.com/skills/{slug}/cover.jpg">'
        '<link rel="icon" href="../../assets/favicons/favicon-32.png?v=5">'
        '<link rel="stylesheet" href="../../styles.css">'
        '<link rel="stylesheet" href="../../reads/reads.css?v=975229d0">'
        '<link rel="stylesheet" href="../../cases/cases.css?v=975229d0">'
        '<link rel="stylesheet" href="../skills.css?v=975229d0"><link rel="stylesheet" href="../../theme.css?v=1"><link rel="stylesheet" href="../../mobile.css?v=1"></head>'
    )
    inst = install_block.replace("date-craft", slug)
    files = ", ".join(f'<a href="{html.escape(f["href"])}" download>{html.escape(f["name"])}</a>' for f in s["files"])
    what = s["whatItDoes"].strip()
    if what.startswith("<ul>"):
        what = "<ol>" + what[4:]
    what = re.sub(r"</ul>\s*$", "</ol>", what)
    raw = s["skillMdRaw"].replace("</script", "<\\/script")
    page = (
        head + '<body class="case-page"><main class="wrap">\n<a class="back" href="/skills/">← Skills</a>\n'
        '<article class="case essay skill-page">\n'
        f'  <video class="skill-cover-video" src="/skills/{slug}/cover.mp4" poster="/skills/{slug}/cover.jpg" autoplay muted loop playsinline aria-hidden="true"></video>\n'
        f'  <h1 class="skill-name"><span class="slash" aria-hidden="true">/</span>{html.escape(slug)}</h1>\n'
        f'  <p class="lead skill-sub">{html.escape(s["sub"])}</p>\n'
        f"  {inst}\n"
        f'  <div class="byline-row"><p class="byline">By Hashib · Updated {html.escape(s["updated"])}</p>'
        f'<button type="button" class="content-like" data-like="skill:{slug}" data-like-title="/{slug}" aria-pressed="false" aria-label="Like /{slug}"><span class="content-like-heart" aria-hidden="true"></span><span class="content-like-count">0</span></button></div>\n'
        f'  <div class="prose"><p>{s["description"]}</p></div>\n'
        f'  <h3>What it does</h3>{what}\n'
        '  <dl class="skill-meta">\n'
        f'    <div><dt>Repository</dt><dd><a href="https://github.com/batuhankarasakal/Skills/tree/main/skills/{slug}" target="_blank" rel="noreferrer">batuhankarasakal/Skills</a></dd></div>\n'
        f"    <div><dt>Files</dt><dd>{files}</dd></div>\n"
        f'    <div><dt>Package</dt><dd><a href="/skills/{slug}.skill" download>{slug}.skill</a> <span class="hint">for the Claude app’s Skills settings</span></dd></div>\n'
        "  </dl>\n"
        '  <div class="skill-doc">\n'
        f"    {doc_head}\n"
        f'    <div class="skill-md">{s["skillMdHtml"]}</div>\n'
        f'    <script type="text/plain" id="skill-raw">{raw}</script>\n'
        "  </div>\n"
        "</article></main>" + tail_scripts
    )
    OUT[f"skills/{slug}/index.html"] = page

# ── essay pages (reads + lab) ────────────────────────────────────────────
ESSAY_HEAD = (
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
    "<title>{title}</title><meta name=\"description\" content=\"{desc}\">"
    "<meta property=\"og:title\" content=\"{title}\"><meta property=\"og:description\" content=\"{desc}\">"
    '<meta property="og:image" content="https://itsbatu.com/{image}">'
    '<link rel="icon" href="{prefix}assets/favicons/favicon-32.png?v=5">'
    '{preload}'
    '<script>try{var t=localStorage.getItem(\'theme\');document.documentElement.dataset.theme=t||(matchMedia(\'(prefers-color-scheme: dark)\').matches?\'dark\':\'light\');}catch(e){document.documentElement.dataset.theme=matchMedia(\'(prefers-color-scheme: dark)\').matches?\'dark\':\'light\';}</script><link rel="stylesheet" href="{prefix}styles.css">'
    '<link rel="stylesheet" href="{prefix}reads/reads.css?v=975229d0">'
    '<link rel="stylesheet" href="{prefix}cases/cases.css?v=975229d0"><link rel="stylesheet" href="{prefix}theme.css?v=1"><link rel="stylesheet" href="{prefix}mobile.css?v=1">{extra_css}</head>'
)
ESSAY_TAIL = (
    '<script src="/site-menu.js?v=b58b7363" defer></script>'
    '<script src="/theme.js?v=1" defer></script><script src="/smooth-scroll.js?v=1" defer></script><script src="/likes.js?v=1" defer></script></body></html>'
)
for r in reads:
    slug = r["slug"]
    desc = html.escape(r["subtitle"], quote=True)
    title = html.escape(f'{r["title"]} · Hashib')
    head = ESSAY_HEAD.format(
        title=title, desc=desc, image=f"reads/{slug}-cover.jpg", prefix="../../",
        preload='<link rel="preload" href="../../assets/fonts/inter/InterVariable.woff2" as="font" type="font/woff2" crossorigin>',
        extra_css="",
    )
    page = (
        head + '<body class="case-page"><main class="wrap">\n<a class="back" href="/reads/">← Reads</a>\n'
        f'<article class="case essay">\n  <h1>{html.escape(r["title"])}</h1>\n'
        f'  <p class="lead">{html.escape(r["subtitle"])} · {html.escape(r["date"])}</p>\n'
        f'  <div class="prose">{r["bodyHtml"]}</div>\n'
        f'  <div class="byline-row"><p class="byline">By Hashib</p>'
        f'<button type="button" class="content-like" data-like="read:{slug}" data-like-title="{html.escape(r["title"], quote=True)}" aria-pressed="false" aria-label="Like {html.escape(r["title"], quote=True)}"><span class="content-like-heart" aria-hidden="true"></span><span class="content-like-count">0</span></button></div>\n'
        "</article></main>" + ESSAY_TAIL
    )
    OUT[f"reads/{slug}/index.html"] = page

for l in load("lab.json"):
    slug = l["slug"]
    title = html.escape(f'{l["title"]} · Hashib')
    desc = html.escape(l["description"], quote=True)
    head = ESSAY_HEAD.format(
        title=title, desc=desc, image=f"lab/{slug}/cover.jpg", prefix="../../",
        preload='<link rel="preload" href="../../assets/fonts/inter/InterVariable.woff2" as="font" type="font/woff2" crossorigin>',
        extra_css='<link rel="stylesheet" href="../../feed.css?v=129"><link rel="stylesheet" href="../lab.css?v=9">',
    )
    page = (
        head + '<body class="case-page"><main class="wrap">\n<a class="back" href="/lab/">← Lab</a>\n'
        f'<article class="case essay lab-page prose">\n  <h1>{html.escape(l["title"])}</h1>\n'
        f'  <p class="lead">{html.escape(l["subtitle"])} · {html.escape(l["date"])}</p>\n'
        f'  {l["bodyHtml"]}\n'
        f'  <div class="byline-row"><p class="byline">By Hashib · {html.escape(l["date"])}</p>'
        f'<button type="button" class="content-like" data-like="lab:{slug}" data-like-title="{html.escape(l["title"], quote=True)}" aria-pressed="false" aria-label="Like {html.escape(l["title"], quote=True)}"><span class="content-like-heart" aria-hidden="true"></span><span class="content-like-count">0</span></button></div>\n'
        "</article></main>"
        '<script src="/lab/demos.js?v=6" defer></script>' + ESSAY_TAIL
    )
    OUT[f"lab/{slug}/index.html"] = page

# ── write or check ───────────────────────────────────────────────────────
check = "--check" in sys.argv
drift = []
for rel, content in OUT.items():
    dest = os.path.join(ROOT, rel)
    if check:
        if not os.path.exists(dest) or read(dest) != content:
            drift.append(rel)
    else:
        write(dest, content)
if check:
    if drift:
        print("out of date:", ", ".join(drift))
        sys.exit(1)
    print(f"ok: {len(OUT)} generated files up to date")
else:
    print(f"wrote {len(OUT)} files")
