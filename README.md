# Hashib — portfolio

Hashib's portfolio built on the itsbatu.com (new design) layout engine:
numbered TOC, hero, project sections, and the tabs
**Projects / Feed / Reads / Thoughts / Cases / Skills / Lab / Curation**.
Content comes from https://hashib.framer.website/.

## Live + repo

- Live: https://hashibux.github.io/ (GitHub Pages, served from the root)
- Source: https://github.com/hashibux/hashib-portfolio (mirror:
  https://github.com/hashibux/hashibux.github.io — the Pages source repo;
  push `main` to both remotes, or just to `pages`, to update the live site)

Note: on static hosting there is no `/api/project-likes` server, so like
buttons show counts but votes are not persisted. Locally via `server.mjs`
they work fully.

## Run

```sh
cd hashib-portfolio
node server.mjs 4323      # http://localhost:4323
```

Node 18+, no dependencies.

## Editing (your later changes)

Everything identity-related lives in **`content/profile.json`** — name, role,
location, email, resume link, bio paragraphs, and the project list
(title, categories, Behance link, images). After editing:

```sh
python3 scripts/build-portfolio.py   # rebuilds the shell + shots.js (Feed)
python3 scripts/build-data.py        # regenerates the 8 tab shells + lists
```

- Add a project image: drop it in `assets/hashib/projects/`, add it to the
  project's `images` in profile.json (with its pixel `width`/`height`), then
  also generate its three Feed derivatives in `assets/display/hashib/projects/`
  (`<name>-1600.jpg`, `<name>.jpg`, `<name>-3600.jpg`) so `/feed/` has no 404s.
- Tabs **Reads / Thoughts / Cases / Skills / Lab / Curation** are kept but
  currently empty ("Nothing here yet." / "No cases yet.") — fill them later
  via `content/*.json` + `scripts/build-data.py` (see `scripts/import-from-mirror.py`
  in the Batu mirror for the data shapes).
- Serve data (likes) is fresh — `.data/` is created on first like.

## Verified

- Screenshots at 2000×913, 1920, 1440, 768, 390 (`audit/hashib/`) — hero,
  TOC and all 4 project sections render as designed.
- All 8 tabs click through in place and load directly; Feed shows the 6
  project images; 0 console/network errors and 0 broken images on every
  real page; `build-data.py --check` passes.

The original itsbatu recreation remains at `../itsbatu-mirror-v2/`.
