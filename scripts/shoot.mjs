// Screenshots + a health report for the recreation.
// node scripts/shoot.mjs [base]   → audit/hashib/*.png and audit/hashib/report.json
import { chromium } from "./playwright.mjs";
import { mkdir, writeFile } from "node:fs/promises";

const BASE = process.argv[2] || "http://localhost:4323";
const OUT = "audit/hashib";
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();
const report = { base: BASE, pages: {}, shots: [] };

async function open(width, height, path = "/", opts = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, ...opts });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("requestfailed", (r) => { if (r.failure()?.errorText !== "net::ERR_ABORTED") errors.push(`REQFAIL ${r.url()} ${r.failure()?.errorText}`); });
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.goto(BASE + path, { waitUntil: "load" });
  await page.waitForTimeout(700);
  return { page, errors };
}

// 1. Home, same window as the reference screenshot (2000 × 913)
{
  const { page, errors } = await open(2000, 913, "/");
  await page.screenshot({ path: `${OUT}/home-2000x913.png` });
  report.pages["home-2000"] = { errors, title: await page.title() };
  await page.close();
}

// 2. Home at the four widths: viewport top + a scroll stop inside each project
const WIDTHS = [[1440, 900], [1920, 1080], [768, 1024], [390, 844]];
for (const [w, h] of WIDTHS) {
  const { page, errors } = await open(w, h, "/");
  await page.screenshot({ path: `${OUT}/home-${w}-top.png` });
  const tops = await page.evaluate(() => [...document.querySelectorAll(".project-section")].map((s) => ({ id: s.id, y: Math.round(s.getBoundingClientRect().top + scrollY) })));
  for (const t of tops.slice(0, 3)) {
    await page.evaluate((y) => scrollTo(0, y), t.y - 80);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/home-${w}-${t.id}.png` });
  }
  const info = await page.evaluate(() => ({
    title: document.title,
    bodyTab: document.body.dataset.tab || null,
    scrollHeight: document.documentElement.scrollHeight,
    fonts: [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family} ${f.weight}`),
    images: [...document.images].filter((i) => i.getAttribute("src")).map((i) => ({ src: (i.currentSrc || i.getAttribute("src")).replace(location.origin, ""), ok: !i.complete || i.naturalWidth > 0, loaded: i.complete && i.naturalWidth > 0 })),
    tocRows: document.querySelectorAll(".project-toc .lsb-row").length,
    projects: [...document.querySelectorAll(".project-section")].map((s) => s.id),
  }));
  report.pages[`home-${w}`] = { errors, ...info, brokenImages: info.images.filter((i) => !i.ok).map((i) => i.src) };
  await page.close();
}

// 3. Tabs: click through in place on a 1440 viewport, screenshot each, then reload each URL directly
const TABS = [["feed", "Feed"], ["reads", "Reads"], ["takes", "Thoughts"], ["cases", "Cases"], ["skills", "Skills"], ["lab", "Lab"], ["curation", "Curation"]];
{
  const { page, errors } = await open(1440, 900, "/");
  for (const [key, label] of TABS) {
    await page.click(`.site-tabs a[href="${key === "takes" ? "/thoughts/" : key === "feed" ? "/feed/" : `/${key}/`}"]`);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/tab-${key}.png` });
    const state = await page.evaluate(() => ({
      path: location.pathname, title: document.title, tab: document.body.dataset.tab || null,
      panelHtml: (document.querySelector("main > :not([hidden])") || {}).id,
      visiblePanel: [...document.querySelectorAll("main > section, main > div")].filter((s) => getComputedStyle(s).display !== "none").map((s) => s.id),
      counts: {
        feedCards: document.querySelectorAll("#feed .shot").length,
        readRows: document.querySelectorAll("#reads .row").length,
        takes: document.querySelectorAll("#takes .take").length,
        caseRows: document.querySelectorAll("#cases .row").length,
        skillCards: document.querySelectorAll("#skills .skill-card").length,
        labItems: document.querySelectorAll("#lab .lab-item").length,
        curationCards: document.querySelectorAll("#curation .curation-card").length,
      },
      pill: (() => { const p = document.querySelector(".site-tabs-pill"); const r = p?.getBoundingClientRect(); const c = document.querySelector(".site-tabs [aria-current]")?.getBoundingClientRect(); return r && c ? { dx: Math.round(r.x - c.x), dw: Math.round(r.width - c.width) } : null; })(),
    }));
    report.pages[`click-${key}`] = state;
    if (state.path !== (key === "takes" ? "/thoughts/" : key === "feed" ? "/feed/" : `/${key}/`)) errors.push(`path mismatch after clicking ${label}: ${state.path}`);
  }
  // direct loads
  for (const [key, label] of TABS) {
    const p = key === "takes" ? "/thoughts/" : key === "feed" ? "/feed/" : `/${key}/`;
    const res = await open(1440, 900, p);
    await res.page.waitForTimeout(900);
    await res.page.screenshot({ path: `${OUT}/page-${key}.png` });
    report.pages[`load-${key}`] = await res.page.evaluate(() => ({
      path: location.pathname, title: document.title, tab: document.body.dataset.tab || null,
      visible: [...document.querySelectorAll("main > section, main > div")].filter((s) => getComputedStyle(s).display !== "none").map((s) => s.id),
      h: document.documentElement.scrollHeight,
      brokenImages: [...document.images].filter((i) => i.getAttribute("src") && i.complete && i.naturalWidth === 0).map((i) => i.getAttribute("src")),
    }));
    report.pages[`load-${key}`].errors = res.errors;
    await res.page.close();
  }
  report.pages["tabs-errors"] = errors;
  await page.close();
}

// 4. Detail pages
for (const [name, path] of [["skill-archived-date-craft", "/skills/date-craft/"], ["skill-rebuilt-dappled-light", "/skills/dappled-light/"], ["read-essay", "/reads/why-do-llms-need-browsers/"], ["lab-composer", "/lab/composer/"]]) {
  const { page, errors } = await open(1440, 900, path);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  report.pages[name] = { errors, title: await page.title(), h: await page.evaluate(() => document.documentElement.scrollHeight), brokenImages: await page.evaluate(() => [...document.images].filter((i) => i.getAttribute("src") && i.complete && i.naturalWidth === 0).map((i) => i.getAttribute("src"))) };
  await page.close();
}

await writeFile(`${OUT}/report.json`, JSON.stringify(report, null, 1));
await browser.close();
console.log(JSON.stringify(Object.fromEntries(Object.entries(report.pages).map(([k, v]) => [k, { errors: v.errors?.length ?? 0, broken: v.brokenImages?.length ?? 0 }])), null, 0));
