// Runs the mirrored site exactly as its origin serves it: clean URLs, long-lived
// immutable assets, and the like counter the pages talk to (/api/project-likes).
// Node 18+, no dependencies. `node server.mjs [port]`
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.argv[2] || process.env.PORT || 4321);
const STORE = join(ROOT, ".data", "likes.json");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".md": "text/markdown; charset=utf-8",
  ".skill": "application/octet-stream",
  ".yaml": "text/yaml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

/* ── likes ──
   { "ravenna:…": { count: 3, ips: { "<hash>": 1 } } } — one vote per visitor per item,
   the same rule the live site's counter keeps. */
let votes = new Map();
let writing = Promise.resolve();

async function loadVotes() {
  try {
    const raw = JSON.parse(await readFile(STORE, "utf8"));
    votes = new Map(Object.entries(raw));
  } catch { /* first run */ }
}
function saveVotes() {
  const snapshot = Object.fromEntries(votes);
  writing = writing.then(async () => {
    await mkdir(dirname(STORE), { recursive: true });
    await writeFile(STORE, JSON.stringify(snapshot, null, 0));
  }).catch(() => {});
  return writing;
}
const visitor = (req) => createHash("sha256")
  .update(String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "?").split(",")[0].trim())
  .update("|likes")
  .digest("hex").slice(0, 24);

const countsFor = (id) => Object.keys(votes.get(id)?.ips || {}).length;

function json(res, body, status = 200) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function likes(req, res, url) {
  if (req.method === "GET") {
    const ids = (url.searchParams.getAll("itemId") || []).slice(0, 500);
    const counts = Object.fromEntries(ids.map((id) => [id, countsFor(id)]));
    return json(res, { counts });
  }
  if (req.method === "POST") {
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) { json(res, { error: "Body too large" }, 413); return; }
    }
    let input;
    try { input = JSON.parse(body); } catch { return json(res, { error: "Invalid JSON" }, 400); }
    const id = String(input?.itemId || "").slice(0, 320);
    const action = input?.action;
    if (!id || (action !== "like" && action !== "unlike")) return json(res, { error: "itemId and action required" }, 400);
    const who = visitor(req);
    const record = votes.get(id) || { count: 0, ips: {} };
    if (action === "like") record.ips[who] = 1;
    else delete record.ips[who];
    record.count = Object.keys(record.ips).length;
    votes.set(id, record);
    await saveVotes();
    return json(res, { count: record.count });
  }
  res.writeHead(405, { allow: "GET, POST" }).end();
}

/* ── files ── */
async function resolveFile(pathname) {
  const clean = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const candidates = [join(ROOT, clean), join(ROOT, clean, "index.html"), join(ROOT, `${clean}.html`)];
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return { file: candidate, info };
    } catch { /* next */ }
  }
  return null;
}

const IMMUTABLE = /^\/(assets|skills\/[^/]+\/files)\//;

async function serve(req, res, url) {
  const found = await resolveFile(url.pathname);
  if (!found) {
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><meta charset="utf-8"><title>Not found</title><body style="font:15px/24px Inter,system-ui,sans-serif;padding:32px"><p><strong>404</strong> · ${url.pathname}</p><p><a href="/">Back to Batuhan Karasakal</a></p>`);
  }
  const { file, info } = found;
  const type = TYPES[extname(file).toLowerCase()] || "application/octet-stream";
  const etag = `"${createHash("sha1").update(`${file}:${info.size}:${info.mtimeMs}`).digest("hex").slice(0, 16)}"`;
  const cache = IMMUTABLE.test(url.pathname) ? "public, max-age=31536000, immutable" : "no-cache";
  const headers = { "content-type": type, "cache-control": cache, etag, "accept-ranges": "bytes", "x-content-type-options": "nosniff" };

  if (req.headers["if-none-match"] === etag) { res.writeHead(304, headers).end(); return; }

  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (range) {
    let start = range[1] === "" ? null : Number(range[1]);
    let end = range[2] === "" ? null : Number(range[2]);
    if (start === null) { start = Math.max(info.size - (end ?? 0), 0); end = info.size - 1; }
    else if (end === null || end >= info.size) end = info.size - 1;
    if (start > end) { res.writeHead(416, { "content-range": `bytes */${info.size}` }).end(); return; }
    res.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${info.size}`, "content-length": String(end - start + 1) });
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, "content-length": String(info.size) });
  if (req.method === "HEAD") return res.end();
  createReadStream(file).pipe(res);
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname === "/api/project-likes") return await likes(req, res, url);
    if (url.pathname === "/api/health") return json(res, { ok: true, items: votes.size, votes: [...votes].reduce((n, [, v]) => n + v.count, 0) });
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { allow: "GET, HEAD" }).end(); return; }
    await serve(req, res, url);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" });
    res.end("Server error");
  }
}).listen(PORT, () => {
  console.log(`itsbatu.com recreation → http://localhost:${PORT}`);
});

await loadVotes();
