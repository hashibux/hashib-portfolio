/* Smooth scrolling.
   - Fine pointers (mouse/trackpad): wheel input is eased with a lerp
     toward a target position, like Lenis — the page itself still really
     scrolls, so fixed bars, the TOC and scroll-linked animations work.
     Skipped for reduced-motion, pinch zoom (ctrl+wheel), horizontal
     wheels, and wheels over nested scroll regions that can still move.
   - Touch: native momentum scrolling is left completely alone.
   - Everywhere: the active tab is kept in view, and on phones tapping a
     tab smoothly brings its panel (below the hero) into view. */
(() => {
  const root = document.documentElement;
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const phone = matchMedia("(max-width: 760px)");

  /* ── keep the active tab visible in the scrollable tab bar ─── */
  function revealTab(smooth) {
    const tabs = document.querySelector(".site-tabs");
    const active = tabs?.querySelector('a[aria-current="page"]');
    if (!tabs || !active || tabs.scrollWidth <= tabs.clientWidth) return;
    const x = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
    tabs.scrollTo({ left: Math.max(0, x), behavior: smooth && !reduced.matches ? "smooth" : "auto" });
  }
  revealTab(false);
  addEventListener("resize", () => revealTab(false), { passive: true });
  const tabs = document.querySelector(".site-tabs");
  if (tabs) {
    new MutationObserver(() => revealTab(true))
      .observe(tabs, { attributes: true, subtree: true, filter: ["aria-current"] });
    tabs.addEventListener("click", (event) => {
      if (!phone.matches || reduced.matches) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      /* panel content swaps below the tab bar — bring it into view */
      const leader = () => tabs.scrollIntoView({ behavior: "smooth", block: "start" });
      requestAnimationFrame(() => setTimeout(leader, 60));
      setTimeout(leader, 400); /* some tabs render after a fetch */
    });
  }

  /* ── inertial wheel scrolling (fine pointers only) ─────────── */
  if (!fine.matches || reduced.matches) return;

  let target = scrollY;
  let current = scrollY;
  let raf = 0;

  function frame() {
    current += (target - current) * 0.12;
    if (Math.abs(target - current) < 0.5) { current = target; }
    scrollTo(0, current);
    raf = Math.abs(target - current) >= 0.5 ? requestAnimationFrame(frame) : 0;
    if (!raf) target = current = scrollY;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  /* native scrolls (keys, anchors, scrollbars, programmatic) resync us */
  addEventListener("scroll", () => {
    if (!raf) target = current = scrollY;
  }, { passive: true });

  function canScroll(el, dy) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (!/(auto|scroll)/.test(s.overflowY)) continue;
      const room = dy > 0 ? n.scrollHeight - n.clientHeight - n.scrollTop : n.scrollTop;
      if (room > 1) return true;
    }
    return false;
  }

  addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.metaKey) return;            /* pinch zoom */
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (event.target instanceof Element && canScroll(event.target, event.deltaY)) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1;
    target = Math.min(
      Math.max(0, target + event.deltaY * unit),
      document.documentElement.scrollHeight - innerHeight,
    );
    /* a fresh wheel after a native jump starts from where we really are */
    if (!raf && Math.abs(scrollY - current) > 2) target = current = scrollY;
    kick();
  }, { passive: false });

  /* stop easing if the user grabs keys / scrollbar mid-flight */
  addEventListener("keydown", () => { cancelAnimationFrame(raf); raf = 0; target = current = scrollY; });
  addEventListener("touchstart", () => { cancelAnimationFrame(raf); raf = 0; target = current = scrollY; }, { passive: true });
  root.style.scrollBehavior = "auto"; /* we ease; CSS smooth would fight the lerp on anchor jumps */
})();
