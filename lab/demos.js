/* Lab demos: each is { controls, render(stage, values, replay) }.
   The kit draws the stage and a control bar under it; changing a control
   re-renders. Control types: segment {options}, range {min, max, step, unit},
   toggle, and every demo gets a Replay button. */
/* Smooth state: each demo is the glide version, ready to click and tune. */
const CURVES = [["cubic-bezier(.22,1,.36,1)", "Glide"], ["ease", "Ease"], ["linear", "Linear"]];
const ssControls = (dur, extra = []) => Object.assign([
  { type: "range", key: "dur", label: "Duration", min: 100, max: 1400, step: 20, unit: "ms", value: dur },
  { type: "segment", key: "ease", label: "Curve", options: CURVES, value: CURVES[0][0] },
  ...extra
], {});
function place(ind, el, animate) {
  if (!animate) ind.style.transition = "none";
  ind.style.width = `${el.offsetWidth}px`;
  ind.style.height = `${el.offsetHeight}px`;
  ind.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`;
  if (!animate) { ind.offsetWidth; ind.style.transition = ""; }
}
/* builds both panes; build(pane, smooth) returns { targets, act(i), hover? } */
function sideBySide(stage, v, build) {
  stage.innerHTML = `<div class="ss"><div class="ss-pane"></div></div>`;
  const root = stage.firstChild;
  root.style.setProperty("--d", `${v.dur}ms`);
  root.style.setProperty("--e", v.ease);
  root.style.setProperty("--stag", v.stagger === false ? 0 : 1);
  const api = build(root.querySelector(".ss-pane"), true);
  api.targets.forEach((t, i) => t.addEventListener(api.hover ? "pointerenter" : "click", () => api.act(i)));
  if (api.leave) api.leaveEl.addEventListener("pointerleave", () => api.leave());
}
function group(root, smooth) {
  const items = [...root.querySelectorAll(".item")];
  let ind = null;
  if (smooth) { ind = document.createElement("span"); ind.className = "ind"; root.prepend(ind); }
  return {
    items, ind,
    select(i, animate = true) {
      items.forEach((el, j) => el.classList.toggle("on", j === i));
      if (ind) place(ind, items[i], animate);
    }
  };
}
const frag = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };
const replay = (el) => { el.classList.remove("enter"); void el.offsetWidth; el.classList.add("enter"); };

window.LAB_DEMOS = {
  "composer": {
    controls: [],
    render: (stage) => {
      const mic = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><rect x="5.5" y="1.75" width="5" height="8" rx="2.5"/><path d="M3.25 7.5a4.75 4.75 0 0 0 9.5 0M8 12.25v2"/></svg>';
      const up = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 15.5v-11M5 9.5l5-5 5 5"/></svg>';
      const plus = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M7 2.5v9M2.5 7h9"/></svg>';
      const chips = ["Recent highlights", "Open action items", "Draft follow-ups"];
      stage.innerHTML = `<div class="cmp"><div class="cmp-dock">
        <div class="cmp-chips-wrap" inert><div class="cmp-chips-inner"><div class="cmp-chips">${chips.map((c) => `<button type="button" class="cmp-chip">${c}</button>`).join("")}</div></div></div>
        <div class="cmp-pill">
          <button type="button" class="cmp-plus" aria-label="Add">${plus}</button>
          <textarea class="cmp-field" rows="1" placeholder="Ask me anything" aria-label="Ask me anything"></textarea>
          <div class="cmp-slot"><button type="button" class="cmp-btn cmp-mic" aria-label="Dictate">${mic}</button><button type="button" class="cmp-btn cmp-send" aria-label="Send message" hidden>${up}</button></div>
        </div>
        <textarea class="cmp-field cmp-measure" rows="1" tabindex="-1" aria-hidden="true"></textarea>
      </div></div>`;
      const dock = stage.querySelector(".cmp-dock"), pill = dock.querySelector(".cmp-pill"), field = dock.querySelector(".cmp-field");
      const mirror = dock.querySelector(".cmp-measure"), chipsWrap = dock.querySelector(".cmp-chips-wrap");
      const micBtn = dock.querySelector(".cmp-mic"), sendBtn = dock.querySelector(".cmp-send");
      const GLIDE = { duration: 380, easing: "cubic-bezier(.32, .72, 0, 1)" };
      const reduce = matchMedia("(prefers-reduced-motion: reduce)");
      /* content height, capped at 128px, measured on a hidden mirror so the
         field's own height transition is never interrupted */
      const target = () => {
        mirror.style.width = `${field.offsetWidth}px`;
        mirror.style.paddingLeft = getComputedStyle(field).paddingLeft;
        mirror.value = field.value || field.placeholder;
        return Math.min(mirror.scrollHeight, 128);
      };
      const resize = () => { field.style.height = `${target()}px`; };
      const sync = () => {
        const has = field.value.trim().length > 0;
        sendBtn.hidden = !has; micBtn.hidden = has;
        resize();
      };
      /* one row <-> two rows is a layout change: measure, switch, tween the height,
         and slide the text past the + */
      const setExpanded = (on) => {
        if (dock.classList.contains("open") === on) return;
        const h0 = pill.offsetHeight, x0 = field.getBoundingClientRect().left;
        field.style.transition = "none";
        dock.classList.toggle("open", on);
        chipsWrap.inert = !on;
        field.style.height = `${target()}px`;
        const h1 = pill.offsetHeight, x1 = field.getBoundingClientRect().left;
        field.offsetHeight; field.style.transition = "";
        if (reduce.matches) return;
        pill.animate([{ height: `${h0}px` }, { height: `${h1}px` }], GLIDE);
        field.animate([{ transform: `translateX(${x0 - x1}px)` }, { transform: "none" }], GLIDE);
      };
      const send = () => { if (!field.value.trim()) return; field.value = ""; sync(); field.focus(); };
      field.addEventListener("focus", () => setExpanded(true));
      field.addEventListener("input", sync);
      field.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
      sendBtn.addEventListener("click", send);
      dock.querySelectorAll(".cmp-chip").forEach((c) => c.addEventListener("click", () => { field.value = c.textContent; sync(); field.focus(); }));
      /* leaving the composer folds it back, unless there is a draft in it */
      dock.addEventListener("focusout", (e) => { if (!dock.contains(e.relatedTarget) && !field.value.trim()) setExpanded(false); });
      dock.addEventListener("pointerdown", (e) => { if (e.target !== field && !e.target.closest("button")) { e.preventDefault(); field.focus(); } });
      requestAnimationFrame(sync);
    }
  },
  "sidenav": {
    controls: [],
    render: (stage) => {
      const I = {
        hideL: '<rect x="2" y="2.75" width="12" height="10.5" rx="2.25"/><rect class="sn-bar" x="3.75" y="4.5" width="2.5" height="7" rx=".75" fill="currentColor" stroke="none"/>',
        hideR: '<rect x="2" y="2.75" width="12" height="10.5" rx="2.25"/><rect x="3.75" y="4.5" width="2.5" height="7" rx=".75" fill="currentColor" stroke="none"/>',
        new: '<path d="M11.5 2.5 13.5 4.5 7 11H5V9z"/><path d="M3 13.5h10"/>',
        folder: '<path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.4 1.5h5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z"/>',
        plus: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5.5v5M5.5 8h5"/>',
        video: '<rect x="2" y="4" width="8.5" height="8" rx="2"/><path d="m10.5 7 3.5-2v6l-3.5-2"/>',
        doc: '<path d="M4 2.5h5l3 3v8H4z"/><path d="M9 2.5v3h3"/>',
        piece: '<path d="M6 2.5h4v2a1.5 1.5 0 0 0 3 0v4h-2a1.5 1.5 0 0 0 0 3h2v2H3v-4h2a1.5 1.5 0 0 0 0-3H3v-4z"/>'
      };
      const ic = (k) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
      const item = (label, k, cur) => `<a class="sn-item${cur ? " on" : ""}" href="#" ${cur ? 'aria-current="page"' : ""}>${k ? ic(k) : ""}<span>${label}</span></a>`;
      const sk = (w, cur, icon = true) => `<a class="sn-item${cur ? " on" : ""}" href="#" aria-label="Item"${cur ? ' aria-current="page"' : ""}>${icon ? "<i></i>" : ""}<b style="width:${w}%"></b></a>`;
      const grp = (w, body) => `<div class="sn-group open"><button class="sn-group-head" type="button" aria-expanded="true" aria-label="Section"><b style="width:${w}px"></b></button><div class="sn-group-wrap"><div class="sn-group-body">${body}</div></div></div>`;
      stage.innerHTML = `<div class="sn-window">
        <div class="sn-lights" aria-hidden="true"><i></i><i></i><i></i></div><div class="sn-toolbar"><button class="sn-toggle" type="button" aria-expanded="true" aria-label="Hide sidebar">${ic("hideL")}</button></div>
        <div class="sn-side"><div class="sn-frame"><aside class="sn-panel">
          <nav class="sn-nav" aria-label="Main navigation">
            ${grp(38, sk(72, true) + sk(54))}
            ${grp(30, sk(48) + sk(62) + sk(40))}
            ${grp(34, sk(66, false, false))}
          </nav>
          <div class="sn-workspace"><span class="sn-avatar"></span><b style="width:58%"></b></div>
        </aside></div></div>
        <main class="sn-inset"><div class="sn-head">Your first project</div><div class="sn-card sc-text"><div class="sc-lines"><b></b><i></i><i></i></div></div></main>
      </div>`;
      const win = stage.firstChild, toggle = win.querySelector(".sn-toggle"), panel = win.querySelector(".sn-panel");
      win.querySelectorAll("a").forEach((a) => a.addEventListener("click", (e) => {
        e.preventDefault();
        if (a.classList.contains("sn-primary")) return;
        win.querySelectorAll(".sn-item.on").forEach((o) => { o.classList.remove("on"); o.removeAttribute("aria-current"); });
        a.classList.add("on"); a.setAttribute("aria-current", "page");
      }));
      toggle.addEventListener("click", () => {
        const open = win.classList.toggle("closed") === false;
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "Hide sidebar" : "Show sidebar");
        panel.inert = !open;
        panel.setAttribute("aria-hidden", String(!open));
      });
      win.querySelectorAll(".sn-group").forEach((g) => {
        const head = g.querySelector(".sn-group-head"), body = g.querySelector(".sn-group-wrap");
        head.addEventListener("click", () => {
          const open = g.classList.toggle("open");
          head.setAttribute("aria-expanded", String(open));
          body.inert = !open;
        });
      });
    }
  },
  "smooth-tabs": {
    reset: true,
    controls: ssControls(560),
    render: (stage, v) => sideBySide(stage, v, (pane, smooth) => {
      const wrap = frag(`<div><nav class="group tabs"><span class="item">Feed</span><span class="item">Reads</span><span class="item">Thoughts</span><span class="item">Cases</span></nav><div class="tab-body"></div></div>`);
      pane.append(wrap);
      const g = group(wrap.querySelector(".tabs"), smooth), body = wrap.querySelector(".tab-body");
      const fill = (i) => { body.innerHTML = Array.from({ length: 3 + (i % 2) }, (_, k) => `<span style="width:${k ? 90 - ((i + k) * 17) % 40 : 60}%"></span>`).join(""); };
      requestAnimationFrame(() => g.select(0, false)); fill(0);
      return { targets: g.items, act: (i) => { g.select(i); fill(i); if (smooth) replay(body); } };
    })
  },
  "smooth-segment": {
    reset: true,
    controls: ssControls(560, [{ type: "toggle", key: "stagger", label: "Stagger", value: true }]),
    render: (stage, v) => sideBySide(stage, v, (pane, smooth) => {
      const wrap = frag(`<div class="seg-wrap"><div class="group seg"><span class="item">Day</span><span class="item">Week</span><span class="item">Month</span></div><div class="bars">${"<span></span>".repeat(12)}</div></div>`);
      pane.append(wrap);
      const g = group(wrap.querySelector(".seg"), smooth), bars = [...wrap.querySelectorAll(".bars span")];
      const data = [[20,35,28,50,44,60,38,52,30,46,58,40],[55,40,62,30,48,25,66,44,58,36,28,50],[30,46,58,62,66,70,54,48,40,36,30,26]];
      const draw = (i) => bars.forEach((b, k) => (b.style.height = `${data[i][k]}px`));
      requestAnimationFrame(() => g.select(0, false)); draw(0);
      return { targets: g.items, act: (i) => { g.select(i); draw(i); } };
    })
  },
  "smooth-toggles": {
    reset: true,
    controls: ssControls(280),
    render: (stage, v) => sideBySide(stage, v, (pane) => {
      const wrap = frag(`<div class="rows">${["Notifications", "Autoplay videos", "Show read time"].map((t, i) => `<div class="row"><span>${t}</span><span class="sw${i === 1 ? " on" : ""}"></span></div>`).join("")}</div>`);
      pane.append(wrap);
      const rows = [...wrap.querySelectorAll(".row")];
      return { targets: rows, act: (i) => rows[i].querySelector(".sw").classList.toggle("on") };
    })
  },
  "smooth-menu": {
    reset: true,
    controls: ssControls(560),
    render: (stage, v) => sideBySide(stage, v, (pane, smooth) => {
      const wrap = frag(`<div class="group menu">${["Rename", "Duplicate", "Share…", "Move to…", "Delete"].map((t) => `<span class="item">${t}</span>`).join("")}</div>`);
      pane.append(wrap);
      const g = group(wrap, smooth);
      let shown = false;
      return {
        targets: g.items, hover: true, leaveEl: wrap,
        act: (i) => { g.select(i, shown); if (g.ind) g.ind.classList.add("show"); shown = true; },
        leave: () => { shown = false; g.items.forEach((el) => el.classList.remove("on")); if (g.ind) g.ind.classList.remove("show"); }
      };
    })
  },
  "smooth-accordion": {
    reset: true,
    controls: ssControls(420),
    render: (stage, v) => sideBySide(stage, v, (pane) => {
      const qa = [["Can I cancel anytime?", "Yes. Your plan stays active until the end of the billing period."], ["Do you offer refunds?", "Within 14 days of purchase, no questions asked."], ["Is my data exported?", "You can download everything as JSON from Settings."]];
      const wrap = frag(`<div class="acc">${qa.map(([q, a]) => `<div class="q"><div class="q-head"><span>${q}</span><i>+</i></div><div class="q-wrap"><div class="q-body"><p>${a}</p></div></div></div>`).join("")}</div>`);
      pane.append(wrap);
      const qs = [...wrap.querySelectorAll(".q")];
      return { targets: qs.map((q) => q.querySelector(".q-head")), act: (i) => qs.forEach((q, j) => q.classList.toggle("open", j === i && !q.classList.contains("open"))) };
    })
  }
};

/* names and icons for the component picker (16px, stroke = currentColor) */
const PICK = [
  ["smooth-tabs", "Tabs", '<rect x="1.5" y="4.5" width="13" height="7" rx="3.5"/><path d="M5 8h1.5M9.5 8H11"/>'],
  ["smooth-segment", "Segmented", '<rect x="1.5" y="4.5" width="13" height="7" rx="2"/><rect x="3" y="6" width="5" height="4" rx="1" fill="currentColor" stroke="none"/>'],
  ["smooth-toggles", "Toggle", '<rect x="1.5" y="4.5" width="13" height="7" rx="3.5"/><circle cx="11" cy="8" r="2" fill="currentColor" stroke="none"/>'],
  ["smooth-menu", "Menu", '<rect x="2.5" y="2" width="11" height="12" rx="2"/><path d="M5 5.5h6M5 8h6M5 10.5h4"/>'],
  ["smooth-accordion", "Accordion", '<path d="M2 4.5h12M2 8h12M2 11.5h12"/><path d="M12 3.5v2M11 4.5h2"/>']
];
const icon = (paths) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

(() => {
  const h = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  /* our values, not the reader's to tune: every control's default */
  const valuesOf = (demo) => Object.fromEntries(demo.controls.map((c) => [c.key, c.value]));

  window.mountLabDemo = (root) => {
    if (root.dataset.mounted) return;
    root.dataset.mounted = "1";
    let name = root.dataset.labDemo;
    if (!window.LAB_DEMOS[name]) return;
    const stage = h("div", "demo-stage");
    const draw = () => {
      const demo = window.LAB_DEMOS[name];
      demo.render(stage, valuesOf(demo));
      stage.querySelector(".ss")?.classList.add("enter-soft");
    };
    root.append(stage);
    if ("labPicker" in root.dataset && PICK.some(([k]) => k === name)) root.append(picker(() => name, (next) => { name = next; draw(); }));
    draw();
  };

  /* a minimal dropdown: the current component, a list of the others */
  function picker(get, set) {
    const wrap = h("div", "demo-pick");
    const btn = h("button", "demo-pick-btn");
    btn.type = "button";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    const menu = h("div", "demo-pick-menu");
    menu.setAttribute("role", "listbox");
    menu.hidden = true;
    const ind = h("span", "demo-pick-ind");
    menu.append(ind);
    const label = () => {
      const [, n, ic] = PICK.find(([k]) => k === get());
      btn.innerHTML = `${icon(ic)}<span>${n}</span><svg class="demo-pick-chev" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6.5 8 9.5l3-3"/></svg>`;
    };
    const items = PICK.map(([key, n, ic]) => {
      const opt = h("button", "demo-pick-opt");
      opt.type = "button";
      opt.setAttribute("role", "option");
      opt.innerHTML = `${icon(ic)}<span>${n}</span>`;
      opt.addEventListener("click", () => { set(key); label(); close(); btn.focus(); });
      menu.append(opt);
      return [key, opt];
    });
    /* one highlight glides between rows — the page practising what it preaches */
    let shown = false;
    const hl = (opt) => { place(ind, opt, shown); ind.classList.add("show"); shown = true; };
    items.forEach(([, opt]) => { opt.addEventListener("pointerenter", () => hl(opt)); opt.addEventListener("focus", () => hl(opt)); });
    menu.addEventListener("pointerleave", () => { ind.classList.remove("show"); shown = false; });
    const open = () => {
      menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      items.forEach(([k, o]) => o.setAttribute("aria-selected", String(k === get())));
      shown = false;
    };
    const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); ind.classList.remove("show"); };
    btn.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden ? open() : close(); });
    document.addEventListener("click", (e) => !wrap.contains(e.target) && close());
    document.addEventListener("keydown", (e) => e.key === "Escape" && close());
    label();
    wrap.append(btn, menu);
    return wrap;
  }

  document.querySelectorAll("[data-lab-demo]").forEach(window.mountLabDemo);
  /* code blocks: copy icon, and a small menu with Copy / Download */
  document.querySelectorAll(".lab-code").forEach((block) => {
    const text = () => block.querySelector("code").textContent;
    const copyBtn = block.querySelector(".lab-copy");
    const copy = () => navigator.clipboard?.writeText(text()).then(() => {
      copyBtn.classList.add("is-done");
      setTimeout(() => copyBtn.classList.remove("is-done"), 1200);
    });
    copyBtn.addEventListener("click", copy);
    const more = block.querySelector(".lab-more"), menu = block.querySelector(".lab-code-menu");
    const close = () => { menu.hidden = true; more.setAttribute("aria-expanded", "false"); };
    more.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; more.setAttribute("aria-expanded", String(!menu.hidden)); });
    menu.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "copy") copy();
      if (act === "download") {
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text()], { type: "text/plain" })), download: block.dataset.name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }
      close();
    });
    document.addEventListener("click", (e) => !block.contains(e.target) && close());
    document.addEventListener("keydown", (e) => e.key === "Escape" && close());
  });
})();
