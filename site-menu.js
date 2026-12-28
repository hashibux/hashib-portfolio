/* The right-click site menu for pages that don't load app.js (case, read,
   skill and lab detail pages). The home page builds its own copy in app.js,
   where Shots opens the TOC; here Shots is a plain link back to the feed.
   Right-click on empty space opens it; links, media, form fields, text and
   selections keep the browser's menu, and Shift+right-click always does. */
(() => {
  if (document.querySelector(".site-menu")) {
    return;
  }

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let audio = null;
  async function press() {
    if (reduced) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") await audio.resume();
      const now = audio.currentTime;
      const out = audio.createGain();
      out.gain.setValueAtTime(0.0001, now);
      out.gain.exponentialRampToValueAtTime(0.1, now + 0.006);
      out.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      out.connect(audio.destination);
      [["sine", 620, 300, 0.52], ["triangle", 220, 180, 0.18]].forEach(([type, start, end, gain]) => {
        const osc = audio.createOscillator();
        const g = audio.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(start, now);
        osc.frequency.exponentialRampToValueAtTime(end, now + 0.07);
        g.gain.setValueAtTime(gain, now);
        osc.connect(g).connect(out);
        osc.start(now);
        osc.stop(now + 0.08);
      });
    } catch {}
  }

  const menu = document.createElement("nav");
  menu.className = "site-menu";
  menu.setAttribute("aria-label", "Site menu");
  menu.hidden = true;
  menu.innerHTML = `
    <a class="site-menu-item" href="/reads/">Reads</a>
    <a class="site-menu-item" href="/thoughts/">Thoughts</a>
    <a class="site-menu-item" href="/cases/">Cases</a>
    <a class="site-menu-item" href="/skills/">Skills</a>
    <a class="site-menu-item" href="/lab/">Lab</a>
    <a class="site-menu-item" href="/curation/">Curation</a>
    <a class="site-menu-item" href="/" data-menu="shots">Shots</a>`;
  document.body.append(menu);
  menu.querySelectorAll("a").forEach((link) => link.addEventListener("click", press));

  function isEmptySpace(target) {
    if (!(target instanceof Element) || menu.contains(target)) {
      return false;
    }
    if (target.closest("a, button, input, textarea, select, label, img, video, audio, canvas, svg, iframe, pre, code, [contenteditable], [role='button']")) {
      return false;
    }
    const selection = getSelection();
    if (selection && !selection.isCollapsed) {
      return false;
    }
    return !Array.from(target.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim()
    );
  }

  function close() {
    menu.hidden = true;
  }

  function openAt(clientX, clientY) {
    menu.querySelectorAll(".site-menu-item:not([data-menu])").forEach((item) =>
      item.classList.toggle("is-active", location.pathname.startsWith(item.getAttribute("href"))));
    menu.hidden = false;
    const pad = 12;
    const box = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(pad, Math.min(clientX, innerWidth - pad - box.width))}px`;
    menu.style.top = `${Math.max(pad, Math.min(clientY, innerHeight - pad - box.height))}px`;
  }

  document.addEventListener("contextmenu", (event) => {
    if (event.shiftKey || !isEmptySpace(event.target)) {
      return;
    }
    event.preventDefault();
    press();
    openAt(event.clientX, event.clientY);
  });
  document.addEventListener("pointerdown", (event) => {
    if (!menu.hidden && !(event.target instanceof Node && menu.contains(event.target))) {
      close();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  addEventListener("blur", close);
  addEventListener("scroll", close, { passive: true });
})();
