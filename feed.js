(() => {
  const LINK_LABELS = {
    "x.com": "View post on X",
    "twitter.com": "View post on X",
    "github.com": "View repo on GitHub",
    "dribbble.com": "View on Dribbble",
    "figma.com": "Open in Figma",
    "youtube.com": "Watch on YouTube",
    "linkedin.com": "View on LinkedIn"
  };

  const ICON_ARROW =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';

  function linkLabel(url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, "");
      return LINK_LABELS[host] || `Visit ${host}`;
    } catch {
      return "Open link";
    }
  }

  function el(tag, attrs = {}, text) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  }

  function externalLink(url, className, label) {
    return el("a", { href: url, class: className, target: "_blank", rel: "noreferrer", "aria-label": label });
  }

  function renderShot(shot) {
    const { media } = shot;
    const card = el("article", { class: "shot is-loading", tabindex: "0" });
    // Likes are keyed "<project>:<image src>", the same ids the old project
    // sections used, so counts carried over from before keep showing.
    const project = (media.src.match(/assets\/projects\/([^/]+)\//) || [])[1] || "feed";
    card.dataset.likeId = `${project}:${media.src}`;
    card.dataset.likeTitle = shot.title;
    if (shot.project) card.dataset.project = shot.project;
    // Every card shares one frame (feed.css). Assets of another shape sit
    // centred inside it, uncropped, on their own edge colour.
    const setRatio = () => {};
    const known = true;
    // Every card shares one frame (feed.css); assets fill it with object-fit: cover.
    if (media.background) card.style.background = media.background;
    if (media.background) card.style.setProperty("--shot-fill", media.background);

    let asset;
    if (media.type === "row") {
      // Several images side by side in one card, each whole.
      card.classList.add("is-contained", "is-row");
      asset = el("div", { class: "shot-row" });
      let pending = media.items.length;
      for (const item of media.items) {
        const cell = el("div", { class: "shot-row-item" });
        cell.style.aspectRatio = `${item.width} / ${item.height}`;
        const img = el("img", { src: item.src, alt: item.alt || shot.title, decoding: "async", loading: "lazy" });
        const done = () => --pending === 0 && card.classList.replace("is-loading", "is-loaded");
        if (img.complete && img.naturalWidth) done();
        else img.addEventListener("load", done, { once: true });
        cell.append(img);
        asset.append(cell);
      }
    } else if (media.type === "video") {
      asset = el("video", {
        src: media.src,
        poster: media.poster,
        "aria-label": media.alt || shot.title,
        preload: "metadata"
      });
      Object.assign(asset, { autoplay: true, muted: true, loop: true, playsInline: true });
      const ready = () => {
        if (!known) setRatio(asset.videoWidth, asset.videoHeight);
        card.classList.replace("is-loading", "is-loaded");
      };
      asset.addEventListener("loadedmetadata", ready, { once: true });
    } else {
      // The feed shows pre-resized display copies (make-display.mjs: 1600/2400/3600px) and lets the
      // browser pick the closest; shrinking a huge original on the fly looks soft.
      const base = media.src.replace(/^assets\//, "/assets/display/").replace(/\.[^.]+$/, "");
      const seen = new Set();
      const srcset = [[1600, `${base}-1600.jpg`], [2400, `${base}.jpg`], [3600, `${base}-3600.jpg`]]
        .map(([w, url]) => [Math.min(w, media.width || w), url])
        .filter(([w]) => !seen.has(w) && seen.add(w))
        .map(([w, url]) => `${url} ${w}w`)
        .join(", ");
      asset = el("img", { src: `${base}.jpg`, srcset, sizes: "auto, 100vw", alt: media.alt || shot.title, decoding: "async", loading: "lazy" });
      const ready = () => {
        if (!known) setRatio(asset.naturalWidth, asset.naturalHeight);
        card.classList.replace("is-loading", "is-loaded");
      };
      if (asset.complete && asset.naturalWidth) ready();
      else asset.addEventListener("load", ready, { once: true });
    }
    asset.classList.add("shot-media");
    if (media.position) asset.style.objectPosition = media.position;
    if (media.fit === "contain") card.classList.add("is-contained");
    if (media.padding != null) card.style.setProperty("--pad", `${media.padding}%`);
    let mediaNode = asset;
    if (media.crop && media.width && media.height) {
      // Show only the crop region of the asset; the file is untouched.
      const c = media.crop;
      const frame = el("div", { class: "shot-crop" });
      const box = el("div", { class: "shot-crop-box" });
      box.style.setProperty("--crop-ratio", `${c.width} / ${c.height}`);
      box.style.setProperty("--crop-r", c.width / c.height);
      if (typeof c.radius === "string") box.style.borderRadius = c.radius; // CSS value, e.g. "20px"
      else if (c.radius) {
        // A number rounds every corner; [tl, tr, br, bl] rounds each one.
        const r = Array.isArray(c.radius) ? c.radius : [c.radius, c.radius, c.radius, c.radius];
        const pct = (v, total) => `${(v / total) * 100}%`;
        box.style.borderRadius = `${r.map((v) => pct(v, c.width)).join(" ")} / ${r.map((v) => pct(v, c.height)).join(" ")}`;
      }
      Object.assign(asset.style, {
        position: "absolute",
        inset: "auto",
        width: `${(media.width / c.width) * 100}%`,
        height: `${(media.height / c.height) * 100}%`,
        left: `${(-c.x / c.width) * 100}%`,
        top: `${(-c.y / c.height) * 100}%`,
        objectFit: "fill",
        maxWidth: "none"
      });
      box.append(asset);
      frame.append(box);
      mediaNode = frame;
    }
    // The media is laid out at one fixed size and scaled to the card on the
    // GPU, so resizing a card (Feed <-> Masonry) never re-decodes the image.
    const inner = el("div", { class: "shot-inner" });
    inner.append(mediaNode);
    card.append(inner, el("div", { class: "shot-scrim", "aria-hidden": "true" }));

    const actions = el("div", { class: "shot-actions" });
    if (shot.link) {
      const out = externalLink(shot.link, "shot-button", linkLabel(shot.link));
      out.innerHTML = ICON_ARROW;
      actions.append(out);
    }
    card.append(actions);

    const info = el("div", { class: "shot-info" });
    info.append(el("h2", { class: "shot-title" }, shot.title));
    if (shot.description) info.append(el("p", { class: "shot-description" }, shot.description));
    const meta = el("div", { class: "shot-meta" });
    if (shot.client) meta.append(el("span", {}, `Collaborated with ${shot.client}`));
    if (shot.client && shot.link) meta.append(el("span", { "aria-hidden": "true" }, "·"));
    if (shot.link) {
      const a = externalLink(shot.link, "shot-link");
      a.textContent = linkLabel(shot.link);
      meta.append(a);
    }
    if (meta.childNodes.length) info.append(meta);
    card.append(info);
    return card;
  }

  const INNER_W = 1168;
  const sizeInner = (card) => {
    const inner = card.querySelector(":scope > .shot-inner");
    if (!inner) return;
    const w = card.clientWidth, h = card.clientHeight;
    if (!w) return;
    inner.style.height = `${(INNER_W * h) / w}px`;
    inner.style.transform = `scale(${w / INNER_W})`;
  };
  // Lab reuses the exact Feed card.
  window.renderShot = renderShot;
  window.sizeShotInner = (card) => sizeInner(card);

  const shotsList = window.SHOTS || [];

  /* Masonry: cards go, in list order, into whichever column is
     currently shortest, so the newest shots stay at the top. */
  const root = document.getElementById("feed");
  if (!root) return; // pages that only borrow the card (Lab detail)
  // A "row" entry becomes several cards side by side, together as wide as one post.
  function renderEntry(shot) {
    if (shot.media.type !== "row") return renderShot(shot);
    const group = el("div", { class: "shot-group" });
    for (const item of shot.media.items) {
      const card = renderShot({ ...shot, media: { type: "image", ...item } });
      card.style.setProperty("--ratio", `${item.width} / ${item.height}`);
      group.append(card);
    }
    return group;
  }
  const cards = shotsList.map((shot) => [shot, renderEntry(shot)]);
  /* Layout: "feed" is one column of same-size cards; "masonry" spreads the
     cards over columns, each card keeping its own shape, shortest column first.
     Filters hide cards, shuffle changes the order; both re-run the layout. */
  let view = "feed";
  try { view = localStorage.getItem("feed-view") === "masonry" ? "masonry" : "feed"; } catch {}
  let order = cards.slice();
  const ownRatio = (m) => (m.crop ? m.crop.width / m.crop.height : (m.width || 5360) / (m.height || 3784));
  const innerObserver = new ResizeObserver((entries) => entries.forEach((e) => sizeInner(e.target)));
  for (const [, card] of cards) innerObserver.observe(card);
  let layoutKey = "";
  function layout(force) {
    const n = view === "feed" ? 1 : innerWidth >= 1100 ? 3 : innerWidth >= 640 ? 2 : 1;
    const key = `${view}:${n}`;
    if (!force && key === layoutKey) return;
    layoutKey = key;
    root.classList.toggle("is-masonry", view === "masonry");
    const cols = Array.from({ length: n }, () => el("div", { class: "feed-col" }));
    const heights = new Array(n).fill(0);
    for (const [shot, card] of order) {
      if (view === "masonry") card.style.setProperty("--ratio", ownRatio(shot.media));
      else card.style.removeProperty("--ratio");
      const i = heights.indexOf(Math.min(...heights));
      cols[i].append(card);
      if (!card.classList.contains("is-filtered")) heights[i] += 1 / ownRatio(shot.media) + 0.05;
    }
    root.replaceChildren(...cols);
    for (const [, card] of order) if (!card.classList.contains("is-filtered")) sizeInner(card);
  }
  layout();
  addEventListener("resize", () => layout());

  /* Filters: a bar pinned to the bottom of the screen. Each menu narrows
     the feed by one tag; "All" clears it. */
  const FILTERS = [
    { key: "project", label: "Project", get: (s) => s.project },
    { key: "type", label: "Type", get: (s) => (s.media.type === "video" ? "Video" : "Image") },
    { key: "work", label: "Work", get: (s) => s.work, order: ["Product", "Website"] }
  ];
  const active = {};
  const bar = el("nav", { class: "feed-filters", "aria-label": "Filter work" });
  let openMenu = null;
  function closeMenu() {
    if (!openMenu) return;
    openMenu.menu.hidden = true;
    openMenu.button.setAttribute("aria-expanded", "false");
    openMenu = null;
  }
  function apply() {
    for (const [shot, card] of cards) {
      const show = FILTERS.every((f) => !active[f.key] || f.get(shot) === active[f.key]);
      card.classList.toggle("is-filtered", !show);
    }
    layout(true);
    for (const f of FILTERS) {
      f.button.querySelector(".feed-filter-value").textContent = active[f.key] || "All";
      f.button.classList.toggle("is-active", !!active[f.key]);
      for (const opt of f.menu.children) {
        opt.setAttribute("aria-checked", String((opt.dataset.value || null) === (active[f.key] || null)));
      }
    }
  }
  for (const f of FILTERS) {
    const wrap = el("div", { class: "feed-filter" });
    const button = el("button", { type: "button", class: "feed-filter-button", "aria-haspopup": "menu", "aria-expanded": "false" });
    button.append(el("span", { class: "feed-filter-label" }, f.label), el("span", { class: "feed-filter-value" }, "All"));
    const menu = el("div", { class: "feed-filter-menu", role: "menu" });
    menu.hidden = true;
    const counts = new Map();
    for (const [shot] of cards) counts.set(f.get(shot), (counts.get(f.get(shot)) || 0) + 1);
    let values = [...counts.keys()];
    if (f.order) values = f.order.filter((v) => counts.has(v));
    else values.sort((a, b) => (a === "Other") - (b === "Other") || counts.get(b) - counts.get(a) || a.localeCompare(b));
    for (const value of [null, ...values]) {
      const opt = el("button", { type: "button", role: "menuitemradio", class: "feed-filter-option" });
      if (value) opt.dataset.value = value;
      opt.append(el("span", {}, value || "All"), el("span", { class: "feed-filter-count" }, String(value ? counts.get(value) : cards.length)));
      opt.addEventListener("click", () => {
        if (value) active[f.key] = value;
        else delete active[f.key];
        apply();
        closeMenu();
        window.scrollTo({ top: root.offsetTop - 24, behavior: "smooth" });
      });
      menu.append(opt);
    }
    button.addEventListener("click", (e) => {
      e.stopPropagation();
      const wasOpen = openMenu && openMenu.menu === menu;
      closeMenu();
      if (wasOpen) return;
      menu.hidden = false;
      button.setAttribute("aria-expanded", "true");
      openMenu = { menu, button };
    });
    Object.assign(f, { button, menu });
    wrap.append(menu, button);
    bar.append(wrap);
  }
  /* Smooth view change (FLIP): note where each visible card is, re-lay out,
     keep the card at the top of the screen in place, then animate every
     card from its old box to its new one. */
  function animateLayout(change) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const visible = (r) => r.bottom > -200 && r.top < innerHeight + 200;
    const before = new Map();
    let anchor = null;
    for (const [, card] of order) {
      if (card.classList.contains("is-filtered")) continue;
      const r = card.getBoundingClientRect();
      if (!visible(r)) continue;
      before.set(card, r);
      if (!anchor && r.bottom > 80) anchor = { card, top: r.top };
    }
    change();
    if (anchor) window.scrollBy(0, anchor.card.getBoundingClientRect().top - anchor.top);
    if (reduce) return;
    for (const [, card] of order) {
      if (card.classList.contains("is-filtered")) continue;
      const to = card.getBoundingClientRect();
      const from = before.get(card);
      if (!from && !visible(to)) continue;
      card.getAnimations().forEach((an) => an.cancel());
      if (!from) {
        card.animate([{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }], {
          duration: 450, delay: 120, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards"
        });
        continue;
      }
      const dx = from.left - to.left, dy = from.top - to.top;
      const sx = from.width / to.width, sy = from.height / to.height;
      card.animate(
        [
          { transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
          { transformOrigin: "0 0", transform: "none" }
        ],
        { duration: 600, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
    }
  }
  const sep = () => el("span", { class: "feed-filters-sep", "aria-hidden": "true" });
  const views = el("div", { class: "feed-view", role: "radiogroup", "aria-label": "View" });
  for (const [value, label] of [["feed", "Feed"], ["masonry", "Masonry"]]) {
    const opt = el("button", { type: "button", role: "radio", class: "feed-view-option" }, label);
    opt.dataset.view = value;
    opt.addEventListener("click", () => {
      if (view === value) return;
      view = value;
      try { localStorage.setItem("feed-view", view); } catch {}
      syncView();
      holdBar();
      animateLayout(() => layout(true));
    });
    views.append(opt);
  }
  function syncView() {
    for (const opt of views.children) opt.setAttribute("aria-checked", String(opt.dataset.view === view));
  }
  syncView();
  let shuffling = false;
  const shuffle = el("button", { type: "button", class: "feed-filter-button feed-shuffle", "aria-label": "Shuffle" });
  shuffle.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg><span class="feed-filter-label">Shuffle</span>';
  shuffle.addEventListener("click", () => {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    // Reshuffle in place: the page stays exactly where it is. The feed fades
    // out, takes its new order, then fades back in so the change is visible.
    holdBar();
    if (shuffling) return;
    shuffling = true;
    const y = scrollY;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
    const out = reduce ? null : root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-in", fill: "forwards" });
    Promise.resolve(out && out.finished).then(() => {
      holdBar();
      layout(true);
      window.scrollTo({ top: y, behavior: "instant" });
      out && out.cancel();
      if (!reduce) {
        root.animate(
          [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
          { duration: 420, easing: ease }
        );
      }
      shuffling = false;
    });
  });
  bar.append(sep(), views, sep(), shuffle);
  document.body.append(bar);
  // Slide the bar away while scrolling down, back in when scrolling up.
  let lastY = scrollY;
  let holdUntil = 0; // shuffle and view changes move the page themselves: keep the bar up
  const holdBar = () => {
    holdUntil = performance.now() + 900;
    bar.classList.remove("is-hidden");
  };
  addEventListener("scroll", () => {
    if (performance.now() < holdUntil) { lastY = scrollY; return; }
    const y = scrollY, dy = y - lastY;
    if (Math.abs(dy) < 6) return;
    const hide = dy > 0 && y > 80;
    if (hide) closeMenu();
    bar.classList.toggle("is-hidden", hide);
    lastY = y;
  }, { passive: true });
  addEventListener("click", (e) => !bar.contains(e.target) && closeMenu());
  addEventListener("keydown", (e) => e.key === "Escape" && closeMenu());
  apply();
})();
