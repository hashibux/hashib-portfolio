/* Dark mode toggle. The initial theme is set by a tiny inline script in
   <head> (from localStorage, else the OS preference) so the first paint
   is never the wrong color; this file only adds the button and flips
   html[data-theme] on click, persisting to the same key. */
(() => {
  const KEY = "theme";
  const root = document.documentElement;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-toggle";
  const sun = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const moon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z"/></svg>';

  function paint() {
    const dark = root.dataset.theme === "dark";
    button.innerHTML = dark ? sun : moon;
    button.setAttribute("aria-pressed", String(dark));
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    button.title = dark ? "Light mode" : "Dark mode";
  }

  button.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch { /* private mode: theme lasts this visit */ }
    paint();
  });

  document.body.appendChild(button);
  paint();
})();
