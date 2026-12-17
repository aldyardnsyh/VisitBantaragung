// Crawl postingan halaman Facebook resmi "Bantar Agung" (visitbantaragung).
//
// Kenapa Facebook: IG menutup akses anonim dan akun IG desa tidak bisa memberi
// akses resmi. Halaman FB desa memuat postingan yang sama (foto + caption), dan
// halaman publiknya masih menyajikan data postingan di HTML awal (SSR) untuk
// pengunjung yang belum login.
//
// Yang bisa diambil tanpa login (terbukti dari uji langsung):
//   - GraphQL anonim (POST /api/graphql) untuk pagination timeline:
//     ProfileCometTimelineFeedQuery + ProfileCometTimelineFeedRefetchQuery.
//     Satu halaman berisi beberapa postingan (bukan hanya 1 post terbaru),
//     jadi postingan yang terbit di hari yang sama (mis. seri prestasi) ikut
//     terbaca semua. Butuh cookie datr + token lsd/jazoest dari HTML halaman
//     dan header Sec-Fetch same-origin; cursor dari HTML SSR tidak valid untuk
//     refetch, harus memakai end_cursor dari response query awal.
//   - Fallback bila GraphQL gagal: halaman utama (1 postingan terbaru) dan
//     tab /reels/ (10 reel terbaru) dari HTML SSR.
//
// Tidak butuh secret. Gagal ambil / tidak ada data = exit 1 (gate jujur).

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BERITA_DIR = path.join(ROOT, "content", "bic", "berita");
const PUBLIC_DIR = path.join(ROOT, "public", "berita");
const DRY = process.argv.includes("--dry-run");
const NO_REWRITE_FLAG = process.argv.includes("--no-rewrite");

const FB_PAGE = process.env.FB_PAGE || "visitbantaragung";
const FB_LIMIT = Math.max(1, parseInt(process.env.FB_MAX_PER_RUN || "5", 10) || 5);
// Jendela pagination: berhenti saat postingan sudah lebih tua dari
// (tanggal artikel terbaru di repo - FB_LOOKBACK_DAYS hari). Memberi buffer
// untuk menutup celah upload yang terlewat, tanpa menarik seluruh arsip.
const FB_LOOKBACK_DAYS = Math.max(1, parseInt(process.env.FB_LOOKBACK_DAYS || "45", 10) || 45);
const FB_MAX_PAGES = Math.max(1, parseInt(process.env.FB_MAX_PAGES || "20", 10) || 20);
const FB_GRAPHQL = process.env.FB_GRAPHQL !== "0";
const BASE = `https://www.facebook.com/${FB_PAGE}`;
const SINCE_ARG = (() => {
  const i = process.argv.indexOf("--since");
  const raw = i >= 0 ? process.argv[i + 1] : process.env.FB_SINCE || "";
  if (!raw) return null;
  const t = Date.parse(`${raw}T00:00:00+07:00`);
  return Number.isFinite(t) ? { raw, ms: t } : null;
})();
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function loadDotEnvLocal() {
  try {
    const file = path.join(ROOT, ".env.local");
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, "utf-8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m || m[1].startsWith("#")) continue;
      if (process.env[m[1]] === undefined) {
        let v = m[2].trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
        process.env[m[1]] = v;
      }
    }
  } catch {
    // abaikan
  }
}
loadDotEnvLocal();

const LLM_API_KEY = process.env.LLM_API_KEY || "";
const LLM_URL = process.env.LLM_URL || "";
const LLM_MODEL = process.env.LLM_MODEL || "glm-5.3-flash";
const LLM_NO_THINK = process.env.LLM_NO_THINKING === "1";
const LLM_REWRITE = Boolean(LLM_API_KEY && LLM_URL) && !NO_REWRITE_FLAG;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EMOJI_RE = /\p{Extended_Pictographic}|\uFE0F|\u200D/gu;
const WIB_OFFSET = 7 * 3600 * 1000;
const wibDate = (ts) => new Date(Number(ts) * 1000 + WIB_OFFSET).toISOString().slice(0, 10);
const wibStamp = (ts) => new Date(Number(ts) * 1000 + WIB_OFFSET).toISOString().slice(0, 19);

function cleanCaption(s) {
  return String(s || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/#\w+/g, " ")
    .replace(/@\w+/g, " ")
    .replace(EMOJI_RE, "")
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tagsFromCaption(s) {
  const tags = [...new Set((String(s || "").match(/#([\p{L}\p{N}_]+)/gu) || []).map((t) => t.slice(1).toLowerCase()))];
  return tags.filter((t) => t.length > 1).slice(0, 5);
}

// --- HTTP -------------------------------------------------------------------

const BROWSER_HEADERS = {
  "user-agent": UA,
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "accept-language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  "sec-fetch-dest": "document",
  "sec-fetch-mode": "navigate",
  "sec-fetch-site": "none",
  "sec-fetch-user": "?1",
  "upgrade-insecure-requests": "1",
};

async function httpGet(url, { cookie = "", accept, timeoutMs = 30000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = { ...BROWSER_HEADERS, ...(accept ? { accept } : {}), ...(cookie ? { cookie } : {}) };
    const res = await fetch(url, { signal: ctrl.signal, redirect: "follow", headers });
    const html = await res.text();
    const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    return { status: res.status, html, setCookies };
  } finally {
    clearTimeout(timer);
  }
}

async function getSessionCookie() {
  try {
    const r = await httpGet("https://www.facebook.com/");
    const jar = new Map();
    for (const raw of r.setCookies) {
      const pair = String(raw).split(";")[0];
      const eq = pair.indexOf("=");
      if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  } catch {
    return "";
  }
}

// --- Parser -----------------------------------------------------------------

function walk(value, depth, visit) {
  if (!value || typeof value !== "object" || depth > 60) return;
  visit(value);
  const vals = Array.isArray(value) ? value : Object.values(value);
  for (const v of vals) walk(v, depth + 1, visit);
}

function parsePosts(html, page) {
  const blocks = [...String(html).matchAll(/<script type="application\/json"[^>]*data-sjs[^>]*>([\s\S]*?)<\/script>/g)];
  // Satu post_id bisa muncul beberapa kali di HTML awal: satu node lengkap
  // (ada media/permalink) dan satu node versi ringkas dari preloader lain.
  // Kumpulkan semuanya lalu gabungkan jadi satu post.
  const occurrences = new Map();
  for (const b of blocks) {
    let j;
    try {
      j = JSON.parse(b[1]);
    } catch {
      continue;
    }
    walk(j, 0, (obj) => {
      if (!obj.post_id || !obj.creation_time) return;
      const id = String(obj.post_id);
      if (!occurrences.has(id)) occurrences.set(id, []);
      occurrences.get(id).push(obj);
    });
  }

  const posts = [];
  for (const [id, nodes] of occurrences) {
    const first = nodes.find((n) => Number.isFinite(Number(n.creation_time))) || nodes[0];
    let caption = "";
    let permalink = "";
    const images = [];
    const videos = [];
    let isVideo = false;
    for (const node of nodes) {
      if (!caption) caption = node.message?.text || node.comet_sections?.content?.story?.message?.text || "";
      if (!permalink) permalink = node.permalink_url || "";
      walk(node.attachments || [], 0, (o) => {
        if (typeof o.first_frame_thumbnail === "string") images.push(o.first_frame_thumbnail);
        if (typeof o.image?.uri === "string") images.push(o.image.uri);
        if (typeof o.photo_image?.uri === "string") images.push(o.photo_image.uri);
        if (typeof o.preferred_thumbnail?.image?.uri === "string") images.push(o.preferred_thumbnail.image.uri);
        if (typeof o.browser_native_hd_url === "string") videos.push(o.browser_native_hd_url);
        else if (typeof o.browser_native_sd_url === "string") videos.push(o.browser_native_sd_url);
        if (o.__typename === "Video") isVideo = true;
      });
      for (const a of node.attachments || []) {
        if (!permalink && typeof a?.media?.shareable_url === "string") permalink = a.media.shareable_url;
        if (!permalink && typeof a?.styles?.attachment?.url === "string") permalink = a.styles.attachment.url;
      }
    }
    posts.push({
      id,
      page,
      permalink,
      timestamp: Number(first.creation_time),
      date: wibDate(first.creation_time),
      caption,
      images: uniqueImages(images),
      video: videos[0] || "",
      isVideo: isVideo || videos.length > 0,
    });
  }
  return posts;
}

function uniqueImages(list) {
  const seen = new Set();
  const out = [];
  for (const u of list) {
    if (typeof u !== "string" || !u) continue;
    let key = u;
    try {
      key = new URL(u).pathname.split("/").pop() || u;
    } catch {
      // pakai URL apa adanya
    }
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(u);
  }
  return out;
}

function mergePost(map, post) {
  const cur = map.get(post.id);
  if (!cur) {
    map.set(post.id, { ...post, images: uniqueImages(post.images || []) });
    return;
  }
  if ((post.caption || "").length > (cur.caption || "").length) cur.caption = post.caption;
  if (!cur.permalink && post.permalink) cur.permalink = post.permalink;
  if (!cur.video && post.video) cur.video = post.video;
  cur.isVideo = cur.isVideo || post.isVideo;
  if (!cur.timestamp) {
    cur.timestamp = post.timestamp;
    cur.date = post.date;
  }
  cur.images = uniqueImages([...(cur.images || []), ...(post.images || [])]);
}

// --- GraphQL anonim (pagination timeline) -----------------------------------

function parseJsonObjectAt(text, start) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (!depth) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function extractGraphqlBootstrap(html) {
  const qIdx = html.indexOf('"queryName":"ProfileCometTimelineFeedQuery"');
  if (qIdx < 0) throw new Error("query ProfileCometTimelineFeedQuery tidak ada di HTML");
  const from = Math.max(0, qIdx - 12000);
  const before = html.slice(from, qIdx);
  const qm = [...before.matchAll(/"queryID":"(\d+)"/g)].pop();
  const vIdx = before.lastIndexOf('"variables":');
  if (!qm || vIdx < 0) throw new Error("queryID/variables tidak ditemukan");
  const braceIdx = before.indexOf("{", vIdx);
  if (braceIdx < 0) throw new Error("objek variables tidak ditemukan");
  const vars = parseJsonObjectAt(html, from + braceIdx);
  if (!vars || typeof vars !== "object") throw new Error("parse variables gagal");
  const lsd = (html.match(/"lsd":\{"name":"lsd","value":"([^"]+)"/) || [])[1];
  if (!lsd) throw new Error("token lsd tidak ditemukan");
  return {
    initDocId: qm[1],
    vars,
    lsd,
    jazoest: (html.match(/"jazoest":\{"name":"jazoest","value":"(\d+)"/) || [])[1] || "",
    spinR: (html.match(/"__spin_r":(\d+)/) || [])[1] || "",
    spinT: (html.match(/"__spin_t":(\d+)/) || [])[1] || "",
    ccg: (html.match(/"connectionClass":"([A-Z_]+)"/) || [])[1] || "EXCELLENT",
    cometReq: (html.match(/__comet_req=(\d+)/) || [])[1] || "15",
  };
}

// doc_id query refetch berubah seiring deploy FB; cari di bundle JS yang
// direferensikan halaman (modul RelayOperation menyimpan doc_id di exports).
async function discoverRefetchDocId(html, cookie) {
  const urls = new Set();
  for (const m of html.matchAll(/(?:src|href)="(https:\/\/static\.xx\.fbcdn\.net\/rsrc\.php\/[^"]+)"/g)) {
    urls.add(m[1].replace(/&amp;/g, "&"));
  }
  for (const m of html.matchAll(/"(https:\/\/static\.xx\.fbcdn\.net\/rsrc\.php\/[^"]+\.js[^"]*)"/g)) {
    urls.add(m[1].replace(/\\\//g, "/").replace(/&amp;/g, "&"));
  }
  const queue = [...urls];
  let found = "";
  const workers = Array.from({ length: 6 }, async () => {
    while (queue.length && !found) {
      const u = queue.shift();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      try {
        const res = await fetch(u, {
          signal: ctrl.signal,
          headers: { "user-agent": UA, accept: "*/*", "accept-language": "id-ID,id;q=0.9", referer: "https://www.facebook.com/", ...(cookie ? { cookie } : {}) },
        });
        if (!res.ok) continue;
        const js = await res.text();
        const i = js.indexOf("ProfileCometTimelineFeedRefetchQuery_facebookRelayOperation");
        if (i < 0) continue;
        const m = js.slice(i, i + 400).match(/exports="(\d+)"/);
        if (m) found = m[1];
      } catch {
        // abaikan bundle yang gagal diunduh
      } finally {
        clearTimeout(timer);
      }
    }
  });
  await Promise.all(workers);
  return found;
}

function parseGraphqlText(text) {
  const pageInfo = { cursor: "", hasNext: false };
  const pageTs = [];
  const found = [];
  const errors = [];
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^for \(;;\);/, "");
    if (!line || line[0] !== "{") continue;
    let j;
    try {
      j = JSON.parse(line);
    } catch {
      continue;
    }
    if (Array.isArray(j.errors)) {
      for (const e of j.errors) if (e && e.message) errors.push(String(e.message));
    }
    walk(j, 0, (o) => {
      if (
        o.page_info &&
        typeof o.page_info.end_cursor === "string" &&
        o.page_info.end_cursor.length > 40 &&
        typeof o.page_info.has_next_page === "boolean"
      ) {
        pageInfo.cursor = o.page_info.end_cursor;
        pageInfo.hasNext = o.page_info.has_next_page;
      }
      if (!o.post_id || !o.creation_time) return;
      const story = o.comet_sections?.content?.story;
      if (!story) return;
      const ts = Number(o.creation_time);
      if (!Number.isFinite(ts)) return;
      const id = String(o.post_id);
      const caption = story.message?.text || story.comet_sections?.message?.story?.message?.text || "";
      const images = [];
      const videos = [];
      let isVideo = false;
      walk(story.attachments || [], 0, (x) => {
        if (typeof x.first_frame_thumbnail === "string") images.push(x.first_frame_thumbnail);
        if (typeof x.image?.uri === "string") images.push(x.image.uri);
        if (typeof x.photo_image?.uri === "string") images.push(x.photo_image.uri);
        if (typeof x.preferred_thumbnail?.image?.uri === "string") images.push(x.preferred_thumbnail.image.uri);
        if (typeof x.browser_native_hd_url === "string") videos.push(x.browser_native_hd_url);
        else if (typeof x.browser_native_sd_url === "string") videos.push(x.browser_native_sd_url);
        if (x.__typename === "Video") isVideo = true;
      });
      found.push({
        id,
        page: "timeline",
        permalink: o.permalink_url || story.wwwURL || "",
        timestamp: ts,
        date: wibDate(ts),
        caption,
        images: uniqueImages(images),
        video: videos[0] || "",
        isVideo: isVideo || videos.length > 0,
      });
      pageTs.push(ts);
    });
  }
  return { pageInfo, pageTs, found, errors };
}

async function fetchGraphqlTimeline({ cookie, html, stopSec }) {
  const boot = extractGraphqlBootstrap(html);
  const userID = boot.vars.userID;
  const flags = {};
  for (const [k, v] of Object.entries(boot.vars)) if (k.startsWith("__relay_internal__")) flags[k] = v;
  let refetchDocId = await discoverRefetchDocId(html, cookie);
  if (refetchDocId) {
    console.log(`[fb] graphql refetch doc_id=${refetchDocId} (dari bundle)`);
  } else {
    refetchDocId = "28791212097224566";
    console.warn("[fb] graphql doc_id refetch tidak ditemukan di bundle; pakai cadangan");
  }

  let reqNo = 3;
  const headersFor = (friendly, host) => ({
    "user-agent": UA,
    accept: "*/*",
    "accept-language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    "content-type": "application/x-www-form-urlencoded",
    "sec-fetch-dest": "empty",
    "sec-fetch-mode": "cors",
    "sec-fetch-site": "same-origin",
    "x-fb-lsd": boot.lsd,
    "x-fb-friendly-name": friendly,
    ...(cookie ? { cookie } : {}),
    origin: host,
    referer: `${host}/${FB_PAGE}/`,
  });
  const call = async (host, friendly, docId, variables) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    try {
      const body = new URLSearchParams({
        av: "0",
        __user: "0",
        __a: "1",
        __req: String(reqNo++),
        dpr: "1",
        __ccg: boot.ccg,
        __comet_req: boot.cometReq,
        lsd: boot.lsd,
        jazoest: boot.jazoest,
        __spin_r: boot.spinR,
        __spin_b: "trunk",
        __spin_t: boot.spinT,
        fb_api_caller_class: "RelayModern",
        fb_api_req_friendly_name: friendly,
        variables: JSON.stringify(variables),
        server_timestamps: "true",
        doc_id: docId,
      });
      const res = await fetch(`${host}/api/graphql/`, {
        method: "POST",
        headers: headersFor(friendly, host),
        body,
        signal: ctrl.signal,
      });
      const text = await res.text();
      if (res.status !== 200) throw new Error(`graphql HTTP ${res.status}`);
      if (!text.trim()) throw new Error("graphql kosong");
      return text;
    } finally {
      clearTimeout(timer);
    }
  };

  const byId = new Map();
  const apply = (text) => {
    const parsed = parseGraphqlText(text);
    for (const p of parsed.found) mergePost(byId, p);
    return parsed;
  };

  // Rate limit anonim bisa berlaku per host/endpoint. Coba host alternatif
  // hanya bila respons pertama kosong karena rate limit (bukan error lain).
  const GQL_HOSTS = ["https://www.facebook.com", "https://web.facebook.com", "https://m.facebook.com"];
  let host = GQL_HOSTS[0];
  let first;
  for (const h of GQL_HOSTS) {
    let parsed;
    try {
      parsed = parseGraphqlText(await call(h, "ProfileCometTimelineFeedQuery", boot.initDocId, { ...boot.vars, count: 3 }));
    } catch (e) {
      console.warn(`[fb] graphql ${h} gagal: ${e.message}`);
      continue;
    }
    if (!first) first = parsed;
    if (parsed.found.length) {
      host = h;
      first = parsed;
      break;
    }
    if (parsed.errors.some((e) => /rate limit/i.test(e))) {
      console.warn(`[fb] graphql ${h} rate limit; coba host berikutnya`);
      continue;
    }
    break;
  }
  for (const p of first?.found || []) mergePost(byId, p);
  let pageInfo = first?.pageInfo || { cursor: "", hasNext: false };
  let lastPageTs = first?.pageTs || [];
  let pages = 1;
  let cursor = pageInfo.cursor;
  console.log(`[fb] graphql halaman 1 (${host}): posts=${first?.found.length || 0} hasNext=${pageInfo.hasNext}`);
  if (first?.errors.length) {
    console.warn(`[fb] graphql error: ${first.errors[0].replace(/\s+/g, " ").slice(0, 240)}`);
  }

  while (pageInfo.hasNext && cursor && pages < FB_MAX_PAGES) {
    if (lastPageTs.length && Math.max(...lastPageTs) < stopSec) break;
    const prevCursor = cursor;
    await sleep(900);
    let parsed;
    try {
      const txt = await call(host, "ProfileCometTimelineFeedRefetchQuery", refetchDocId, {
        ...flags,
        count: 3,
        cursor,
        feedLocation: "TIMELINE",
        feedbackSource: 0,
        omitPinnedPost: true,
        privacySelectorRenderLocation: "COMET_STREAM",
        renderLocation: "timeline",
        scale: 1,
        id: userID,
        run_with_continuation_key: false,
      });
      parsed = apply(txt);
    } catch (e) {
      console.warn(`[fb] graphql halaman ${pages + 1} gagal: ${e.message}; pakai hasil sejauh ini`);
      break;
    }
    if (parsed.errors.length) {
      console.warn(`[fb] graphql halaman ${pages + 1} error: ${parsed.errors[0].replace(/\s+/g, " ").slice(0, 240)}`);
    }
    pages++;
    lastPageTs = parsed.pageTs;
    if (!parsed.pageTs.length && !parsed.pageInfo.cursor) {
      console.warn(`[fb] graphql halaman ${pages}: respons tanpa post/page_info`);
      break;
    }
    if (parsed.pageInfo.cursor) pageInfo = parsed.pageInfo;
    if (parsed.pageInfo.cursor && parsed.pageInfo.cursor === prevCursor) break;
    if (parsed.pageInfo.cursor) cursor = parsed.pageInfo.cursor;
    if (!parsed.pageInfo.hasNext) break;
  }
  if (pages >= FB_MAX_PAGES && pageInfo.hasNext) {
    console.warn(`[fb] graphql berhenti di batas ${FB_MAX_PAGES} halaman (masih ada halaman berikutnya)`);
  }
  return [...byId.values()];
}

// --- LLM rewrite (cerminan crawl-ig.js) -------------------------------------

function parseLLMText(raw) {
  if (raw.trimStart().startsWith("data:")) {
    let out = "";
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice(5).trim();
      if (payload === "[DONE]") break;
      try {
        const j = JSON.parse(payload);
        const ch = j.choices && j.choices[0];
        out += (ch && (ch.delta?.content || (ch.message && ch.message.content))) || "";
      } catch {
        // abaikan chunk non-JSON
      }
    }
    return out;
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    const obj = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    body = JSON.parse(obj);
  }
  return body.choices && body.choices[0] && body.choices[0].message.content;
}

function extractJSON(text) {
  for (let s = 0; s < text.length; s++) {
    if (text[s] !== "{") continue;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = s; i < text.length; i++) {
      const ch = text[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(text.slice(s, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  throw new Error("LLM bukan JSON");
}

const REWRITE_PROMPT = `Kamu adalah penulis konten SEO dan copywriter profesional untuk website resmi "Visit Bantaragung", portal Desa Wisata Bantaragung (Kec. Sindangwangi, Majalengka, Jawa Barat).

Tugas: kembangkan caption media sosial mentah berbahasa Indonesia menjadi artikel profesional, natural, dan tidak terkesan template. Tulis ulang MURNI dengan gaya SEO profesional (mulai dari judul yang menarik, hook pembuka yang menjaring, narasi yang runtut, sampai isi yang informatif).

Aturan WAJIB:
1. PERTAHANKAN 100% fakta, pesan utama, nama tempat/pejabat/acara, tanggal, dan angka yang ada di caption. Jangan menambah klaim atau data baru yang tidak dijelaskan caption.
2. Dilarang pakai hashtag (#), emoji, tautan/link luar, atau menyebut platform seperti Instagram/Facebook/TikTok dan akun sumber. Konten murni menjadi bagian dari website ini.
3. Judul: 1 baris, informatif + menggoda, tanpa tanda kutip, huruf kapital wajar, tanpa tanda titik di akhir. Judul TIDAK BOLEH diawali sapaan/seruan seperti "Sampurasun", "Halo", "Ayo", atau kata seru lainnya.
4. Hook pembuka 1 kalimat yang langsung menarik pembaca; lalu narasi lanjutan; tutup dengan makna/manfaatan dan ajakan partisipasi yang wajar (tanpa tautan).
5. Bahasa Indonesia formal-casual yang mengalir alami. Variasi kalimat: gabungan kalimat panjang dan pendek.
6. Panjang isi: antara 2 sampai 4 paragraf. Setiap paragraf 40-90 kata.
7. Keluarkan HANYA JSON valid tanpa teks tambahan, format: {"title":"...","excerpt":"...","content":["paragraf1","paragraf2",...]}
   - "excerpt": kalimat ringkas (26-40 kata) yang merangkum esensi.
   - "content": array paragraf hasil tulis ulang.

Dibawah adalah caption mentah:`;

async function rewriteCaption(caption) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(LLM_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "VisitBantaragungBot/1.0 (+visitbantaragung.com)",
          Authorization: `Bearer ${LLM_API_KEY}`,
        },
        body: JSON.stringify({
          model: LLM_MODEL,
          temperature: 0.7,
          max_tokens: 4000,
          ...(LLM_NO_THINK ? { enable_thinking: false } : {}),
          messages: [
            { role: "system", content: REWRITE_PROMPT },
            { role: "user", content: caption },
          ],
        }),
      });
      if ((res.status === 503 || res.status === 429 || res.status >= 500) && attempt < 3) {
        await sleep(3000 * attempt);
        continue;
      }
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
      const text = parseLLMText(await res.text());
      if (!text || !text.trim()) throw new Error("LLM kosong");
      return extractJSON(text);
    } catch (e) {
      lastErr = e;
      await sleep(2000 * attempt);
    }
  }
  throw lastErr || new Error("LLM gagal");
}

async function assertLLMHealthy() {
  console.log(`[gate-model] cek respons model=${LLM_MODEL} ...`);
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(LLM_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "VisitBantaragungBot/1.0 (+visitbantaragung.com)",
          Authorization: `Bearer ${LLM_API_KEY}`,
        },
        body: JSON.stringify({
          model: LLM_MODEL,
          temperature: 0,
          max_tokens: 16,
          ...(LLM_NO_THINK ? { enable_thinking: false } : {}),
          messages: [{ role: "user", content: "Balas hanya dengan: OK" }],
        }),
      });
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
      const text = parseLLMText(await res.text());
      if (!text || !text.trim()) throw new Error("LLM kosong");
      console.log("[gate-model] OK");
      return;
    } catch (e) {
      lastErr = e;
      console.warn(`[gate-model] percobaan ${attempt}/3 gagal: ${e.message}`);
      await sleep(2000 * attempt);
    }
  }
  console.error(`FATAL [gate-model]: model tidak merespons (${lastErr && lastErr.message}); sync dibatalkan.`);
  process.exit(1);
}

// --- Cover & galeri ---------------------------------------------------------

async function downloadImageBuffer(url, cookie) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "user-agent": UA, referer: "https://www.facebook.com/", ...(cookie ? { cookie } : {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = (res.headers.get("content-type") || "").toLowerCase();
    if (!/(jpeg|jpg|png|webp)/.test(type)) throw new Error(`bukan gambar (${type})`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) throw new Error("gambar terlalu kecil/rusak");
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

// Thumbnail reel dari FB sering versi mini (1-4 KB) sementara gambar lain di
// node yang sama beresolusi penuh. Unduh semua kandidat, jadikan yang terbesar
// sebagai cover, sisanya galeri.
async function fetchMedia(post, slug, cookie) {
  if (!post.images.length) throw new Error("media tanpa URL gambar");
  if (DRY) return { cover: `/berita/${slug}/cover.jpg`, gallery: [] };
  const bufs = [];
  for (let i = 0; i < Math.min(post.images.length, 5); i++) {
    try {
      bufs.push({ i, buf: await downloadImageBuffer(post.images[i], cookie) });
    } catch (e) {
      console.warn(`gambar ${i} ${slug} dilewati: ${e.message}`);
    }
  }
  if (!bufs.length) throw new Error("gagal unduh semua gambar");
  let coverIdx = 0;
  for (let k = 1; k < bufs.length; k++) if (bufs[k].buf.length > bufs[coverIdx].buf.length) coverIdx = k;
  const dir = path.join(PUBLIC_DIR, slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "cover.jpg"), bufs[coverIdx].buf);
  const gallery = [];
  let n = 1;
  bufs.forEach((b, k) => {
    if (k === coverIdx || b.buf.length < 10000) return;
    fs.writeFileSync(path.join(dir, `${n}.jpg`), b.buf);
    gallery.push(`/berita/${slug}/${n}.jpg`);
    n++;
  });
  console.log(`[media] ${slug} cover=${(bufs[coverIdx].buf.length / 1024).toFixed(0)}KB gallery=${gallery.length}`);
  return { cover: `/berita/${slug}/cover.jpg`, gallery };
}

// --- Dedupe -----------------------------------------------------------------

const SKIP_FILE = path.join(ROOT, "scripts", "sync", "skip.json");
const DUP_WINDOW_DAYS = 10;
const DUP_TITLE_COV = 0.75;
const MIN_CAPTION_LEN = 40;
const STOPWORDS = new Set(
  "yang dan di ke dari untuk pada dengan dalam adalah ini itu sebagai oleh akan juga atau tidak ada agar bagi telah sudah para saat seperti karena bisa dapat harus lebih serta kami kita anda saya mereka ia dia nya pun per an the a of to in and for on is are with as at by this that it be or from".split(
    " "
  )
);

function tokenize(text) {
  const out = new Set();
  for (const raw of String(text || "").toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || []) {
    const t = raw.replace(/^-+|-+$/g, "");
    if (t.length >= 4 && !STOPWORDS.has(t) && !/^\d+$/.test(t)) out.add(t);
  }
  return [...out];
}

function dayOf(dateStr) {
  const t = Date.parse(`${String(dateStr || "").slice(0, 10)}T00:00:00+07:00`);
  return Number.isFinite(t) ? Math.floor(t / 1000) : NaN;
}

function readSkipMap() {
  try {
    const d = JSON.parse(fs.readFileSync(SKIP_FILE, "utf-8"));
    return d && typeof d === "object" ? d : {};
  } catch {
    return {};
  }
}

function recordSkip(map, slug, entry) {
  if (DRY) return;
  map[slug] = { ...entry, at: new Date().toISOString() };
  try {
    fs.mkdirSync(path.dirname(SKIP_FILE), { recursive: true });
    fs.writeFileSync(SKIP_FILE, JSON.stringify(map, null, 2) + "\n");
  } catch (e) {
    console.warn(`skip ${slug} tidak tersimpan (${e.message})`);
  }
}

function loadExisting() {
  const slugs = new Set();
  const sources = new Set();
  const articles = [];
  if (fs.existsSync(BERITA_DIR)) {
    for (const f of fs.readdirSync(BERITA_DIR)) {
      if (!f.endsWith(".json")) continue;
      try {
        const d = JSON.parse(fs.readFileSync(path.join(BERITA_DIR, f), "utf-8"));
        if (d.slug) slugs.add(d.slug);
        if (d.sourceUrl) sources.add(d.sourceUrl);
        if (d.slug && d.date) {
          const title = String(d.title || "");
          articles.push({
            slug: d.slug,
            day: dayOf(d.date),
            titleTokens: tokenize(title),
            textTokens: new Set(tokenize(`${title} ${String(d.excerpt || "")}`)),
          });
        }
      } catch {
        // abaikan file rusak
      }
    }
  }
  return { slugs, sources, articles };
}

function isExisting(post, existing, skipMap) {
  if (skipMap[`fb-${post.id}`]) return true;
  if (existing.slugs.has(`fb-${post.id}`)) return true;
  if (post.permalink && existing.sources.has(post.permalink)) return true;
  for (const s of existing.sources) {
    if (s && s.includes(`/${post.id}`)) return true;
  }
  return false;
}

// Postingan FB yang peristiwanya sudah diberitakan artikel lain (mis. hasil
// sync WordPress/IG) tidak boleh diimpor ulang walau ID FB-nya berbeda.
// Aturan: artikel dalam +-10 hari DAN (judul artikel mayoritas muncul di caption
// ATAU caption pendek mayoritas terserap di judul+ringkasan artikel).
// Ambang judul 0.75 (bukan 0.6) supaya seri postingan berbeda di hari yang sama
// (mis. beberapa ucapan prestasi dengan frasa "untuk Bantar Agung") tidak
// saling dianggap duplikat.
function findDuplicate(post, existing) {
  const cap = tokenize(cleanCaption(post.caption));
  if (!cap.length) return null;
  const capSet = new Set(cap);
  const postDay = dayOf(post.date);
  if (!Number.isFinite(postDay)) return null;
  for (const a of existing.articles) {
    if (!Number.isFinite(a.day)) continue;
    const dd = Math.round((postDay - a.day) / 86400);
    if (Math.abs(dd) > DUP_WINDOW_DAYS) continue;
    const sharedWithText = cap.filter((t) => a.textTokens.has(t)).length;
    const titleInCap = a.titleTokens.filter((t) => capSet.has(t));
    const titleCov = a.titleTokens.length ? titleInCap.length / a.titleTokens.length : 0;
    const capIn = cap.length ? sharedWithText / cap.length : 0;
    if (titleCov >= DUP_TITLE_COV && titleInCap.length >= 5) return { slug: a.slug, dd };
    if (capIn >= 0.5 && sharedWithText >= 4) return { slug: a.slug, dd };
  }
  return null;
}

// --- Main -------------------------------------------------------------------

async function main() {
  console.log(`[fb] halaman=${FB_PAGE} mode=${DRY ? "dry-run" : LLM_REWRITE ? "rewrite" : "cleaned"}`);
  const cookie = await getSessionCookie();
  const cookieNames = cookie.split(";").map((c) => c.split("=")[0].trim()).filter(Boolean);
  console.log(`[fb] cookie: ${cookieNames.join(",") || "(kosong)"}`);
  const existing = loadExisting();
  const skipMap = readSkipMap();

  // Pagination berhenti saat postingan sudah lebih tua dari tanggal artikel
  // terbaru di repo dikurangi buffer (default 45 hari).
  const latestDay = existing.articles.reduce((m, a) => (Number.isFinite(a.day) ? Math.max(m, a.day) : m), 0);
  let stopSec = latestDay
    ? latestDay - FB_LOOKBACK_DAYS * 86400
    : Math.floor(Date.now() / 1000) - FB_LOOKBACK_DAYS * 86400;
  if (SINCE_ARG) stopSec = Math.min(stopSec, Math.floor(SINCE_ARG.ms / 1000));

  const byId = new Map();
  let home = null;
  let gqlOk = false;
  if (FB_GRAPHQL) {
    try {
      home = await httpGet(`${BASE}/`, { cookie });
      if (home.status !== 200) throw new Error(`timeline HTTP ${home.status}`);
      for (const post of parsePosts(home.html, "timeline")) mergePost(byId, post);
      const found = await fetchGraphqlTimeline({ cookie, html: home.html, stopSec });
      for (const post of found) mergePost(byId, post);
      console.log(`[fb] graphql: posts=${found.length}`);
      gqlOk = found.length > 0;
    } catch (e) {
      console.warn(`[fb] graphql gagal: ${e.message}`);
    }
  }

  if (!gqlOk) {
    console.log("[fb] fallback SSR (timeline + reels)");
    const pages = [
      { url: `${BASE}/`, label: "timeline" },
      { url: `${BASE}/reels/`, label: "reels" },
    ];
    let okPages = 0;
    for (const p of pages) {
      let res;
      try {
        res = p.label === "timeline" && home && home.status === 200 ? home : await httpGet(p.url, { cookie });
      } catch (e) {
        console.warn(`[fb] ${p.label} gagal: ${e.message}`);
        continue;
      }
      if (res.status !== 200) {
        console.warn(`[fb] ${p.label} HTTP ${res.status}`);
        continue;
      }
      const found = parsePosts(res.html, p.label);
      console.log(`[fb] ${p.label}: html=${res.html.length}B posts=${found.length}`);
      if (found.length) okPages++;
      for (const post of found) mergePost(byId, post);
      if (p.label === "timeline") await sleep(1500);
    }
    if (!okPages) {
      console.error("FATAL [gate-fb]: tidak ada postingan terbaca (dinding login / markup berubah).");
      process.exit(1);
    }
  }

  if (!byId.size) {
    console.error("FATAL [gate-fb]: tidak ada postingan terbaca (dinding login / markup berubah).");
    process.exit(1);
  }

  const candidates = [];
  const ordered = [...byId.values()].sort((a, b) => b.timestamp - a.timestamp);
  for (const p of ordered) {
    if (p.timestamp < stopSec) continue;
    const slug = `fb-${p.id}`;
    if (isExisting(p, existing, skipMap)) continue;
    const cleanedLen = cleanCaption(p.caption).length;
    if (cleanedLen < MIN_CAPTION_LEN) {
      console.log(`[fb] lewati ${slug} (${p.date}): caption kosong/pendek (${cleanedLen} char)`);
      recordSkip(skipMap, slug, {
        reason: `caption kosong/terlalu pendek (${cleanedLen} char)`,
        sourceUrl: p.permalink || "",
      });
      continue;
    }
    const dup = findDuplicate(p, existing);
    if (dup) {
      console.log(`[fb] lewati ${slug} (${p.date}): duplikat ${dup.slug} (selisih ${dup.dd} hari)`);
      recordSkip(skipMap, slug, {
        reason: `duplikat ${dup.slug}`,
        sourceUrl: p.permalink || "",
      });
      continue;
    }
    if (SINCE_ARG && p.timestamp * 1000 < SINCE_ARG.ms) continue;
    candidates.push(p);
  }

  console.log(
    `[fb] total=${byId.size} baru=${candidates.length} akan diproses<=${FB_LIMIT}${SINCE_ARG ? ` since=${SINCE_ARG.raw}` : ""}`
  );
  if (!candidates.length) {
    console.log("tidak ada postingan FB baru; selesai tanpa perubahan.");
    return;
  }

  if (!DRY && LLM_REWRITE) await assertLLMHealthy();

  let added = 0;
  let failed = 0;
  for (const post of candidates.slice(0, FB_LIMIT)) {
    const slug = `fb-${post.id}`;
    const cleaned = cleanCaption(post.caption);
    const date = post.date.slice(0, 10);
    const article = {
      slug,
      title: cleaned.split("\n")[0].slice(0, 120),
      excerpt: cleaned.slice(0, 200),
      date,
      category: "berita desa",
      author: "Admin",
      cover: "",
      gallery: [],
      content: [cleaned],
      origin: "berita",
      tags: tagsFromCaption(post.caption),
      sourceUrl: post.permalink,
      sourcePublishedAt: wibStamp(post.timestamp),
      updatedAt: new Date().toISOString(),
      rewriteStatus: LLM_REWRITE ? "pending" : "disabled",
    };

    if (DRY) {
      console.log(`[dry-run] ${slug} ${date} ${post.isVideo ? "reel" : "foto"} cover=${post.images.length} vid=${post.video ? 1 : 0} link=${post.permalink ? 1 : 0} cap=${cleaned.length}ch`);
      continue;
    }

    if (LLM_REWRITE) {
      try {
        await sleep(500);
        const out = await rewriteCaption(cleaned);
        if (!out.title || !Array.isArray(out.content) || !out.content.length) {
          throw new Error("hasil rewrite tidak lengkap");
        }
        article.title = String(out.title).trim();
        article.excerpt = String(out.excerpt || "").trim();
        article.content = out.content.map((p) => String(p).replace(/\n+/g, " ").trim()).filter((p) => p.length > 20);
        article.rewriteStatus = "success";
      } catch (e) {
        failed++;
        console.warn(`rewrite gagal untuk ${slug}: ${e.message}; skip`);
        continue;
      }
    }

    try {
      const media = await fetchMedia(post, slug, cookie);
      article.cover = media.cover;
      article.gallery = media.gallery;
    } catch (e) {
      console.warn(`media gagal untuk ${slug}: ${e.message}; skip`);
      failed++;
      continue;
    }

    fs.mkdirSync(BERITA_DIR, { recursive: true });
    fs.writeFileSync(path.join(BERITA_DIR, `${slug}.json`), JSON.stringify(article, null, 4) + "\n");
    added++;
    console.log(`added ${slug}`);
  }

  console.log(`done. total=${byId.size} baru=${candidates.length} added=${added} failed=${failed}`);
  if (failed > 0) {
    console.error(`FATAL [gate-fb]: ${failed} postingan gagal diproses.`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error("FATAL:", e.message);
  process.exit(1);
});
