/* Likes for Skills, Lab and Reads. Any <button class="content-like"
   data-like="skill|lab|read:<slug>"> on the page becomes a heart and a
   count, including ones added later (tab panels load after the page).
   Counts live in the same store as the feed's likes (/api/project-likes);
   which items this visitor liked is kept in localStorage. */
(() => {
  const API = "/api/project-likes";
  const KEY = "contentLikes:v1";
  const liked = new Set(read());
  const counts = {};
  const buttons = new Map();
  const busy = new Set();
  let queue = new Set();
  let timer = 0;

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify([...liked])); } catch { /* liked for this visit only */ }
  }

  function paint(id) {
    const on = liked.has(id);
    const n = Math.max(counts[id] || 0, on ? 1 : 0);
    for (const button of buttons.get(id) || []) {
      const title = button.dataset.likeTitle || "this";
      button.classList.toggle("is-liked", on);
      button.setAttribute("aria-pressed", String(on));
      button.setAttribute("aria-label", `${on ? "Unlike" : "Like"} ${title}`);
      button.querySelector(".content-like-count").textContent = String(n);
    }
  }

  function pop(id) {
    for (const button of buttons.get(id) || []) {
      button.classList.remove("is-popping");
      requestAnimationFrame(() => button.classList.add("is-popping"));
    }
  }

  /* one GET for every id that showed up since the last one */
  function loadCounts() {
    const ids = [...queue];
    queue = new Set();
    if (!ids.length) return;
    fetch(`${API}?${new URLSearchParams(ids.map((id) => ["itemId", id]))}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(({ counts: fresh = {} }) => {
        for (const id of ids) {
          if (!busy.has(id) && id in fresh) counts[id] = fresh[id];
          paint(id);
        }
      })
      .catch(() => {});
  }

  async function toggle(id) {
    if (busy.has(id)) return;
    busy.add(id);
    const unlike = liked.has(id);
    // show it at once; the server's count replaces the guess when it answers
    if (unlike) liked.delete(id); else liked.add(id);
    counts[id] = Math.max((counts[id] || 0) + (unlike ? -1 : 1), 0);
    save();
    paint(id);
    pop(id);
    try {
      const r = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: id, action: unlike ? "unlike" : "like" })
      });
      if (r.ok) {
        const { count } = await r.json();
        if (Number.isFinite(count)) counts[id] = count;
      }
    } catch { /* offline: the local state stands */ }
    busy.delete(id);
    paint(id);
  }

  function hydrate() {
    for (const button of document.querySelectorAll(".content-like[data-like]:not([data-like-ready])")) {
      const id = button.dataset.like;
      button.dataset.likeReady = "";
      button.type = "button";
      if (!button.querySelector(".content-like-count")) {
        button.innerHTML = '<span class="content-like-heart" aria-hidden="true"></span><span class="content-like-count">0</span>';
      }
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle(id);
      });
      button.addEventListener("animationend", () => button.classList.remove("is-popping"));
      if (!buttons.has(id)) buttons.set(id, new Set());
      buttons.get(id).add(button);
      queue.add(id);
      paint(id);
    }
    if (queue.size && !timer) {
      timer = setTimeout(() => { timer = 0; loadCounts(); }, 0);
    }
  }

  /* demos and tab panels add nodes all the time: look once per frame */
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; hydrate(); });
  };

  window.hydrateLikes = hydrate;
  hydrate();
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
})();
