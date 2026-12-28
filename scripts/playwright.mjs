// Shared Playwright loader for the verification scripts, so they run with either a
// local dev dependency, a global install, or an explicit PLAYWRIGHT_PATH.
const candidates = [process.env.PLAYWRIGHT_PATH, "playwright", "/Users/user/.local/muse-checkin/node_modules/playwright/index.mjs"].filter(Boolean);
let loaded;
for (const candidate of candidates) {
  try { loaded = await import(candidate); break; } catch { /* try the next one */ }
}
if (!loaded) {
  console.error("Playwright not found. Install it (npm i -D playwright && npx playwright install chromium) or set PLAYWRIGHT_PATH.");
  process.exit(1);
}
export const { chromium } = loaded;
