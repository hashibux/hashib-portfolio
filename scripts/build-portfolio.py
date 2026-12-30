#!/usr/bin/env python3
"""Rebuilds content/shell.html (the Hashib shell) from content/profile.json.

Edits the archived Batu shell only in <head> meta, the TOC list, the hero
block, and the projects panel. Run: python3 scripts/build-portfolio.py
then: python3 scripts/build-data.py"""
import html
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
C = os.path.join(ROOT, "content")

profile = json.loads(open(os.path.join(C, "profile.json"), encoding="utf-8").read())
shell = open(os.path.join(C, "shell.html"), encoding="utf-8").read()
name = profile["name"]
title_text = f"{name} — {profile['role']}"
desc = f"{profile['role']} & {profile['tagline']} based in {profile['location']}. Available for work."

# ── head/meta ────────────────────────────────────────────────────────────
shell = re.sub(r'<meta name="description" content="[^"]*" />',
               f'<meta name="description" content="{html.escape(desc, quote=True)}" />', shell, count=1)
shell = re.sub(r'<meta property="og:title" content="[^"]*" />',
               f'<meta property="og:title" content="{html.escape(title_text, quote=True)}" />', shell, count=1)
shell = re.sub(r'<meta property="og:description" content="[^"]*" />',
               f'<meta property="og:description" content="{html.escape(desc, quote=True)}" />', shell, count=1)
shell = re.sub(r'<meta name="twitter:title" content="[^"]*" />',
               f'<meta name="twitter:title" content="{html.escape(title_text, quote=True)}" />', shell, count=1)
shell = re.sub(r'<meta name="twitter:description" content="[^"]*" />',
               f'<meta name="twitter:description" content="{html.escape(desc, quote=True)}" />', shell, count=1)
shell = re.sub(r'<title>.*?</title>', f"<title>{title_text} · Hashib</title>", shell, count=1)

# ── TOC list ─────────────────────────────────────────────────────────────
def slot(num, href, label, tooltip=None):
    tip = ""
    if tooltip:
        tip = (f'\n            <span class="project-toc-tooltip" role="tooltip">'
               f'\n              <span class="project-toc-copy">'
               f'\n                <strong>{html.escape(label)}</strong>'
               f'\n                <span>{html.escape(tooltip)}</span>'
               f'\n              </span>\n            </span>')
    current = ' aria-current="true"' if href == "#welcome" else ""
    return (f'        <div class="lsb-slot">\n'
            f'          <a class="lsb-row" href="{href}" aria-label="{html.escape(label, quote=True)}"{current}>\n'
            f'            <span class="lsb-line" aria-hidden="true"></span>\n'
            f'            <span class="lsb-num">{num:02d}</span>\n'
            f'            <span class="lsb-name">{html.escape(label)}</span>{tip}\n'
            f'          </a>\n        </div>')

slots = [slot(1, "#welcome", "Welcome")]
for i, p in enumerate(profile["projects"], start=2):
    slots.append(slot(i, f"#{p['slug']}", p["title"], p["categories"]))
shell = re.sub(r'(<div class="lsb-list" id="project-toc-list">).*?(</div>\s*</nav>)',
               lambda m: m.group(1) + "\n" + "\n".join(slots) + "\n      " + m.group(2).lstrip().removeprefix("</div>") if False else m.group(1) + "\n" + "\n".join(slots) + "\n      </div>\n    </nav>",
               shell, count=1, flags=re.S)

# ── hero ─────────────────────────────────────────────────────────────────
hero = f'''<section class="hero" id="welcome" aria-labelledby="hero-name">
        <div class="hero-inner">
          <img class="hero-avatar" src="{html.escape(profile['avatar'])}" alt="{html.escape(name)}" width="64" height="64" />
          <h1 class="hero-name" id="hero-name">{html.escape(name)}</h1>
          <p class="hero-updated">{html.escape(profile['role'])} · {html.escape(profile['tagline'])} — {html.escape(profile['location'])} · {html.escape(profile['availability'])}</p>
          <div class="hero-actions">
            <a class="hero-cta" href="{html.escape(profile['resume'], quote=True)}" target="_blank" rel="noreferrer">Resume</a>
            <a class="hero-icon" href="mailto:{html.escape(profile['email'], quote=True)}" aria-label="Email" data-tip="{html.escape(profile['email'], quote=True)}"><img src="assets/hero/send.svg?v=3" alt="" width="16" height="16" /></a>
          </div>
          <div class="hero-bio">
'''
for para in profile["bio"]:
    text = html.escape(para)
    if para == profile["bio"][-1]:
        text = text.replace("Start a conversation.",
                            f'<a class="hero-u" href="mailto:{html.escape(profile["email"], quote=True)}">Start a conversation</a>.')
    hero += f"            <p>{text}</p>\n"
hero += "          </div>\n        </div>\n      </section>"
shell = re.sub(r'<section class="hero".*?</section>', lambda m: hero, shell, count=1, flags=re.S)

# ── projects panel ───────────────────────────────────────────────────────
def section(p):
    figs = []
    for j, im in enumerate(p["images"]):
        img = (f'<img src="{html.escape(im["src"])}" alt="{html.escape(im["alt"])}" width="{im["width"]}" height="{im["height"]}" loading="lazy" decoding="async" />')
        inner = f'<a href="{html.escape(p["link"], quote=True)}" target="_blank" rel="noreferrer">{img}</a>' if p.get("link") else img
        cls = "project-shot project-shot--hero" if j == 0 else "project-shot"
        figs.append(f'          <figure class="{cls}">\n            {inner}\n          </figure>')
    return (f'      <section class="project-section" id="{html.escape(p["slug"], quote=True)}" aria-labelledby="{html.escape(p["slug"], quote=True)}-title">\n'
            f'        <header class="project-header">\n'
            f'          <div class="project-identity">\n'
            f'            <h2 id="{html.escape(p["slug"], quote=True)}-title">\n'
            f'              <span>{html.escape(p["title"])}</span>\n'
            f'              <span class="muted">{html.escape(p["categories"])}</span>\n'
            f'            </h2>\n'
            f'          </div>\n'
            f'          <p class="project-meta">\n'
            f'            <span>{html.escape(profile["role"])},</span>\n'
            f'            <span class="muted">2026`</span>\n'
            f'          </p>\n'
            f'        </header>\n'
            f'        <div class="project-media-stack">\n' + "\n".join(figs) + "\n        </div>\n"
            f'      </section>')

panel = '<div class="projects-panel" id="projects">\n' + "\n".join(section(p) for p in profile["projects"]) + "\n      </div>"
shell = re.sub(r'<div class="projects-panel" id="projects">.*?</section>\s*</div>',
               lambda m: panel, shell, count=1, flags=re.S)

# ── shots.js (Feed tab): the project images, newest first ───────────────
shots = ["/* Feed shots for Hashib's portfolio — generated from content/profile.json\n   by scripts/build-portfolio.py. To add a shot, add the image under\n   assets/hashib/projects/ and a project entry in profile.json. */\nwindow.SHOTS = ["]
for p in profile["projects"]:
    for im in p["images"]:
        shots.append(
            "  {\n"
            f'    title: {json.dumps(p["title"])},\n'
            f'    project: {json.dumps(p["title"])},\n'
            '    work: "Product",\n'
            f'    description: {json.dumps(p["categories"])},\n'
            "    media: { type: \"image\", src: " + json.dumps(im["src"]) +
            f', width: {im["width"]}, height: {im["height"]} }}\n'
            + (f'  , link: {json.dumps(p["link"])}' if p.get("link") else "")
            + "\n  },"
        )
shots.append("];\n")
open(os.path.join(ROOT, "shots.js"), "w", encoding="utf-8").write("\n".join(shots))

# ── favicon: Hashib's portrait (assets/hashib/avatar.jpg, resized) ──────
shell = re.sub(r'<link rel="icon" type="image/png" sizes="32x32" href="[^"]*" />',
               '<link rel="icon" type="image/png" sizes="32x32" href="assets/hashib/favicon-32.png" />', shell, count=1)
shell = re.sub(r'<link rel="icon" type="image/png" sizes="16x16" href="[^"]*" />',
               '<link rel="icon" type="image/png" sizes="192x192" href="assets/hashib/favicon-192.png" />', shell, count=1)
shell = re.sub(r'<link rel="apple-touch-icon" sizes="180x180" href="[^"]*" />',
               '<link rel="apple-touch-icon" sizes="180x180" href="assets/hashib/apple-touch-icon.png" />', shell, count=1)

# ── leftover meta strings (multiline tags the regexes above miss) ───────
shell = shell.replace('content="Batuhan Karasakal® 2024-2026"', f'content="{html.escape(title_text, quote=True)}"')
shell = shell.replace('content="Batuhan Karasakal, a designer and prototyper currently building agentic help desk at Ravenna AI."',
                      f'content="{html.escape(desc, quote=True)}"')
shell = shell.replace('content="A designer and prototyper currently building _/ agentic help desk at Ravenna AI."',
                      f'content="{html.escape(desc, quote=True)}"')
shell = shell.replace('content="https://itsbatu.com/"', 'content="https://hashib.framer.website/"')
shell = shell.replace('content="https://itsbatu.com/assets/og-image.png?v=1"',
                      'content="https://hashib.framer.website/assets/hashib/projects/machinery-crm.jpg"')

# ── dark mode: inline init (no flash) + theme.css/js ────────────────────
init = ("<script>try{var t=localStorage.getItem('theme');"
        "document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');}"
        "catch(e){document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}</script>")
if "localStorage.getItem('theme')" not in shell:
    shell = shell.replace('<link rel="stylesheet" href="styles.css', init + '<link rel="stylesheet" href="styles.css', 1)
if 'href="theme.css' not in shell:
    shell = shell.replace('<link rel="stylesheet" href="lab/lab.css?v=9" />',
                          '<link rel="stylesheet" href="lab/lab.css?v=9" />\n    <link rel="stylesheet" href="theme.css?v=1" />', 1)
if 'src="theme.js' not in shell:
    shell = shell.replace('<script src="likes.js?v=1"></script>',
                          '<script src="theme.js?v=1" defer></script><script src="likes.js?v=1"></script>', 1)

# ── mobile + smooth scroll (mobile.css / smooth-scroll.js, loaded last) ──
shell = shell.replace('content="width=device-width, initial-scale=1.0"',
                      'content="width=device-width, initial-scale=1.0, viewport-fit=cover"', 1)
if 'href="mobile.css' not in shell:
    shell = shell.replace('<link rel="stylesheet" href="theme.css?v=1" />',
                          '<link rel="stylesheet" href="theme.css?v=1" />\n    <link rel="stylesheet" href="mobile.css?v=1" />', 1)
if 'src="smooth-scroll.js' not in shell:
    shell = shell.replace('<script src="theme.js?v=1" defer></script>',
                          '<script src="theme.js?v=1" defer></script><script src="smooth-scroll.js?v=1" defer></script>', 1)

open(os.path.join(C, "shell.html"), "w", encoding="utf-8").write(shell)
print(f"shell rebuilt: {len(profile['projects'])} projects; shots.js: {sum(len(p['images']) for p in profile['projects'])} shots")
