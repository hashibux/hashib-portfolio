/*
 * Hero tooltips. Every link in the hero gets one:
 *   data-tip="text"        a small dark label (social icons, Book a call)
 * One floating element is reused and placed above the link (below if no room).
 */
(() => {
  const hero = document.querySelector(".hero");
  if (!hero) return;

  const tip = document.createElement("div");
  tip.className = "hero-tip";
  tip.setAttribute("role", "tooltip");
  tip.id = "hero-tip";
  document.body.append(tip);

  let current = null;
  let hideTimer = 0;

  function fill(link) {
    tip.textContent = link.dataset.tip || "";
  }

  function place(link) {
    const r = link.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    const gap = 8;
    let left = r.left + r.width / 2 - t.width / 2;
    left = Math.max(12, Math.min(left, innerWidth - t.width - 12));
    let top = r.top - t.height - gap;
    const below = top < 8;
    if (below) top = r.bottom + gap;
    tip.classList.toggle("is-below", below);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    tip.style.setProperty("--arrow-x", `${r.left + r.width / 2 - left}px`);
  }

  function show(link) {
    clearTimeout(hideTimer);
    if (current !== link) {
      current = link;
      fill(link);
    }
    link.setAttribute("aria-describedby", "hero-tip");
    tip.classList.add("is-visible");
    place(link);
  }

  function hide(link) {
    link?.removeAttribute("aria-describedby");
    hideTimer = setTimeout(() => {
      tip.classList.remove("is-visible");
      current = null;
    }, 60);
  }

  for (const link of hero.querySelectorAll("a[data-tip]")) {
    link.removeAttribute("title");
    link.addEventListener("pointerenter", () => {
      show(link);
    });
    link.addEventListener("pointerleave", () => hide(link));
    link.addEventListener("focus", () => show(link));
    link.addEventListener("blur", () => hide(link));
  }

  // Email: copy the address instead of opening a mail app, and say so
  // in the tooltip. Falls back to the mailto link if copying fails.
  const mail = hero.querySelector('a[href^="mailto:"]');
  if (mail) {
    const address = mail.href.replace(/^mailto:/, "");
    const label = mail.dataset.tip;
    let resetTimer = 0;
    mail.addEventListener("click", async (event) => {
      event.preventDefault();
      try {
        await navigator.clipboard.writeText(address);
      } catch {
        window.location.href = mail.href;
        return;
      }
      mail.dataset.tip = "Copied to clipboard";
      window.playSound?.("notify");
      current = null;
      show(mail);
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        mail.dataset.tip = label;
        if (current === mail) {
          current = null;
          show(mail);
        }
      }, 1600);
    });
    mail.addEventListener("pointerleave", () => {
      clearTimeout(resetTimer);
      mail.dataset.tip = label;
    });
  }

  addEventListener("scroll", () => current && place(current), { passive: true });
  addEventListener("keydown", (e) => e.key === "Escape" && hide(current));
})();
