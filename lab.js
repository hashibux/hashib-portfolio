/*
 * Lab: experiments shown with the exact Feed card, then the story
 * and the code behind them. Newest first (add new entries at the TOP).
 *
 * title, description, media   same fields as a shot in shots.js
 * notes    paragraphs of explanation shown under the shot
 * code     [{ label, lang, source }] code blocks, each with a copy button
 */
window.LAB = [];

/* Renders lab entries (Lab and Curation share it). */
window.renderLab = function renderLab(panel, entries, empty = "Nothing here yet.") {
  if (!entries.length) {
    panel.innerHTML = `<p class="takes-empty">${empty}</p>`;
    return;
  }
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const list = el("div", "lab");
  for (const entry of entries) {
    const item = el("article", "lab-item");
    if (entry.preview && window.mountLabDemo) {
      item.classList.add("is-preview");
      const demo = el("div", "demo lab-preview");
      demo.dataset.labDemo = entry.preview;
      demo.dataset.labPicker = "";
      item.append(demo);
      requestAnimationFrame(() => window.mountLabDemo(demo));
    } else if (entry.embed) item.append(window.renderEmbed(entry));
    else if (entry.media && window.renderShot) {
      const card = window.renderShot(entry);
      item.append(card);
      new ResizeObserver(() => window.sizeShotInner(card)).observe(card);
    }
    const body = el("div", "lab-body");
    const href = entry.slug && entry.sections ? `/lab/${entry.slug}/` : null;
    const line = el("p", "lab-line");
    const title = el("span", "lab-title", entry.title.replace(/\.?$/, "."));
    line.append(title, " ", el("span", "lab-desc", entry.description || ""));
    body.append(line);
    const actions = el("div", "lab-actions");
    if (href) {
      const more = el("a", "lab-see-more", "See more");
      more.href = href;
      actions.append(more);
    }
    if (entry.slug) {
      // likes.js turns it into a heart and a count
      const like = el("button", "content-like");
      like.type = "button";
      like.dataset.like = `lab:${entry.slug}`;
      like.dataset.likeTitle = entry.title;
      actions.append(like);
    }
    if (actions.childElementCount) body.append(actions);
    if (!entry.preview) {
    for (const p of entry.notes || []) body.append(el("p", "lab-note", p));
    for (const block of entry.code || []) {
      const wrap = el("figure", "lab-code");
      const head = el("figcaption", "lab-code-head");
      head.append(el("span", null, block.label || block.lang || "Code"));
      const copy = el("button", "lab-copy", "Copy");
      copy.type = "button";
      copy.addEventListener("click", () => {
        navigator.clipboard?.writeText(block.source).then(() => {
          copy.textContent = "Copied";
          setTimeout(() => (copy.textContent = "Copy"), 1200);
        });
      });
      head.append(copy);
      const pre = el("pre");
      const code = el("code", block.lang ? `language-${block.lang}` : null, block.source);
      pre.append(code);
      wrap.append(head, pre);
      body.append(wrap);
    }
    }
    item.append(body);
    list.append(item);
  }
  panel.replaceChildren(list);
};

/* A live page in the Feed card's frame (Lab entries with `embed`). */
window.renderEmbed = function renderEmbed(entry) {
  const { src, width, height } = entry.embed;
  const card = document.createElement("div");
  card.className = "shot lab-embed";
  card.style.setProperty("--ratio", `${width} / ${height}`);
  const frame = document.createElement("iframe");
  Object.assign(frame, { src, title: entry.title, loading: "lazy" });
  card.append(frame);
  return card;
};
