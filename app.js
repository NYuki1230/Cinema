import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

// Cinema & Drama。ひな形(app-template)をもとに、Books の Insights と For You の作りを足したもの。
const cfg = window.APP_CONFIG || {};
const TABLE = "views";
const RECS = "cinema_recs";
const APP_NAME = "Cinema & Drama";
const FIELDS = ["type", "title", "director", "genre", "watched_on", "method", "rating", "runtime", "rewatch", "memo"];
const METHODS = ["Theater", "Netflix", "Prime Video", "U-NEXT", "Rental"];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }); // 日本時間の YYYY-MM-DD
const key = (t) => String(t || "").trim().toLowerCase();
// 古いデータ(書き出しファイルや For You)の Movie は、Cinema として扱う
const typeLabel = (t) => (t === "Movie" ? "Cinema" : t);

// 絞り込み。Year は観た日の年。日付のない記録は No Date
const yearOf = (v) => (v.watched_on ? v.watched_on.slice(0, 4) : "No Date");
const F = [
  { k: "type", l: "Type", get: (v) => v.type },
  { k: "genre", l: "Genre", get: (v) => v.genre },
  { k: "year", l: "Year", get: yearOf },
  { k: "method", l: "Method", get: (v) => v.method },
  { k: "rating", l: "Rating", get: (v) => (v.rating ? String(v.rating) : "Not Rated") },
  { k: "director", l: "Director", get: (v) => v.director },
];

let sb = null;
let views = [];
let recs = null;
let editId = null;
let confirmDelete = false;
let rewatchTouched = false;
let loggedIn = false;
let query = "";
const sel = Object.fromEntries(F.map((f) => [f.k, ""]));

/* ---------- お知らせ ---------- */
const msg = (kind, title, body = "") =>
  `<div class="msg ${kind}"><i></i><div><b>${esc(title)}</b>${body ? `<span>${esc(body)}</span>` : ""}</div></div>`;
let bannerTimer;
const banner = (html) => {
  clearTimeout(bannerTimer);
  $("banner").innerHTML = html;
  // 成功のお知らせだけ、数秒で消す。エラーとオフラインは出したままにする
  if (html.includes('class="msg ok"')) bannerTimer = setTimeout(() => { $("banner").innerHTML = ""; }, 4000);
};
const offlineMsg = () => msg("warn", "You're offline.", `Check your connection. ${APP_NAME} reloads when it's back.`);

function view(name) {
  $("auth").hidden = name !== "auth";
  $("app").hidden = name !== "app";
  $("bAdd").hidden = name !== "app";
  $("barNote").textContent = name === "app" ? `${views.length} Views` : "";
}

/* ---------- 起動 ---------- */
init();

function init() {
  registerSW();
  wireEvents();
  if (!cfg.url || !cfg.key) {
    view("auth");
    $("loginForm").querySelectorAll("input,button").forEach((e) => (e.disabled = true));
    banner(msg("warn", "Not connected.", "Add the Supabase Project URL and publishable key to config.js."));
    return;
  }
  sb = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((_event, session) => {
    // コールバックの中で Supabase を直接 await しない(待ちが固まることがあるため)
    setTimeout(() => (session ? enter() : leave()), 0);
  });
  sb.auth.getSession().then(({ data }) => { if (!data.session) leave(); });
}

function enter() {
  if (loggedIn) return;
  loggedIn = true;
  view("app");
  load();
}
function leave() {
  loggedIn = false;
  views = [];
  $("iPass").value = "";
  view("auth");
}

/* ---------- 読み込み ---------- */
function normalize(r) {
  return {
    id: String(r.id), type: r.type === "Drama" ? "Drama" : "Cinema", title: String(r.title || ""),
    director: String(r.director || ""), genre: String(r.genre || ""), watched_on: r.watched_on || "",
    method: String(r.method || ""),
    rating: r.rating ? +r.rating : 0, runtime: r.runtime ? +r.runtime : 0, rewatch: !!r.rewatch, memo: String(r.memo || ""),
    updated_at: r.updated_at || "",
  };
}

async function load() {
  if (!navigator.onLine) { banner(offlineMsg()); render(); return; }
  const { data, error } = await sb.from(TABLE).select("*").order("watched_on", { ascending: false, nullsFirst: false }).limit(5000);
  if (error) {
    banner(msg("err", "Couldn't load your log.", "Reload the page. If it keeps happening, sign in again."));
    return;
  }
  banner("");
  views = data.map(normalize);
  render();
  loadRecs();
}

/* ---------- For You ---------- */
// おすすめは cinema_recs 表にある(1人1行、JSON)。表や行がなければ、この欄は出さない。
async function loadRecs() {
  const { data, error } = await sb.from(RECS).select("content, updated_on").maybeSingle();
  recs = !error && data && data.content ? { ...data.content, updated_on: data.updated_on } : null;
  $("forYou").hidden = !recs;
  if (!recs) return;
  const list = (arr) => (arr || []).map((t) => `<li>${esc(t)}</li>`).join("");
  const picks = (items) => (items || []).map((i) =>
    `<div class="rec"><b>${esc(i.title)}</b><span class="m">${i.type ? `<span class="tag">${esc(typeLabel(i.type))}</span>` : ""}${i.genre ? `<span class="tag">${esc(i.genre)}</span>` : ""}</span>${i.reason ? `<p>${esc(i.reason)}</p>` : ""}</div>`).join("");
  const hist = (recs.history || []).filter((h) => h && (h.items || []).length);
  $("forYouBody").innerHTML =
    ((recs.items || []).length ? `<h3>Picks</h3>${picks(recs.items)}` : "") +
    ((recs.facts || []).length ? `<h3>From the Log</h3><ul>${list(recs.facts)}</ul>` : "") +
    ((recs.guesses || []).length ? `<h3>Inferred (Unverified)</h3><ul>${list(recs.guesses)}</ul>` : "") +
    (hist.length ? `<details class="past"><summary>Past Recommendations</summary>${hist.map((h) => `<p class="cap">${esc(h.updated || "")}</p>${picks(h.items)}`).join("")}</details>` : "");
  $("forYouDate").textContent = `Updated ${recs.updated_on}`;
}

// 貼り付けた JSON を保存する。形が違うときは、保存せずに理由を出す。前のおすすめは history に回す。
function parseRecs(text) {
  let c;
  try { c = JSON.parse(text); } catch { return { error: "This is not valid JSON.", hint: "Paste the whole text Claude gave you, from { to }." }; }
  if (!c || typeof c !== "object" || Array.isArray(c)) return { error: "The JSON must be an object.", hint: 'It should start with { "items": [ ... ].' };
  if (!Array.isArray(c.items) || !c.items.length) return { error: "No items found.", hint: '"items" must be a list with at least one title.' };
  const bad = c.items.findIndex((i) => !i || !i.title || !i.reason);
  if (bad >= 0) return { error: `Item ${bad + 1} is incomplete.`, hint: "Each item needs title and reason." };
  for (const k of ["facts", "guesses"]) if (c[k] != null && !Array.isArray(c[k])) return { error: `"${k}" must be a list.`, hint: 'Use [ "...", "..." ].' };
  return { content: { items: c.items, facts: c.facts || [], guesses: c.guesses || [] } };
}
async function saveRecs() {
  const r = parseRecs($("iRecs").value);
  if (r.error) { $("recsMsg").innerHTML = msg("err", r.error, r.hint); return; }
  if (!navigator.onLine) { $("recsMsg").innerHTML = offlineMsg(); return; }
  const { data: u } = await sb.auth.getUser();
  if (!u || !u.user) { $("recsMsg").innerHTML = msg("err", "You're signed out.", "Sign in again."); return; }
  const history = recs ? [{ updated: recs.updated_on, items: recs.items || [] }, ...(recs.history || [])].slice(0, 12) : [];
  const { error } = await sb.from(RECS).upsert({ user_id: u.user.id, content: { ...r.content, history }, updated_on: today() }, { onConflict: "user_id" });
  if (error) { $("recsMsg").innerHTML = msg("err", "Couldn't save.", "Try again. If it keeps happening, run sql/cinema_recs.sql in Supabase."); return; }
  $("dlgRecs").close();
  await loadRecs();
  $("forYou").querySelector("details").open = true;
  banner(msg("ok", "Updated.", "For You"));
}

/* ---------- 描画 ---------- */
// 並び順: 観た日の新しい順。日付のない記録は最後
const rank = (v) => (v.watched_on ? 0 : 1);
const cmp = (a, b) => rank(a) - rank(b) || (b.watched_on || "").localeCompare(a.watched_on || "") || b.id.localeCompare(a.id);
const hours = (rows) => rows.reduce((s, v) => s + (v.runtime || 0), 0) / 60;

function render() {
  $("barNote").textContent = `${views.length} Views`;
  const year = today().slice(0, 4);
  $("figs").innerHTML = [
    [views.length, "Views"],
    [new Set(views.map((v) => key(v.title))).size, "Titles"],
    [views.filter((v) => v.watched_on.startsWith(year)).length, "This Year"],
    [Math.round(hours(views)).toLocaleString("en-US"), "Hours Watched"],
  ].map(([n, l]) => `<div><p class="cap">${l}</p><div class="num">${n}</div></div>`).join("");

  renderFilters();
  renderList();
  renderInsights(views);

  const uniq = (f) => [...new Set(views.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja")).map((a) => `<option value="${esc(a)}">`).join("");
  $("dlTitle").innerHTML = uniq((v) => v.title);
  $("dlDirector").innerHTML = uniq((v) => v.director);
  $("dlGenre").innerHTML = uniq((v) => v.genre);
}

/* ---------- Insights ---------- */
const desc = (a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "ja");
const bars = (rows, empty) => {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  const mx = Math.max(1, ...rows.map((r) => r[1]));
  return rows.map(([k, n]) => `<div><span>${esc(k)}</span><div class="tr"><div class="fl" style="width:${(n / mx) * 100}%"></div></div><span class="v">${n}</span></div>`).join("");
};
// Cinema と Drama の積み上げ横棒。rows は [名前, [Cinema の数, Drama の数]]。合計の多い順に並べてから渡す
const sbars = (rows, empty) => {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  const mx = Math.max(1, ...rows.map(([, p]) => p[0] + p[1]));
  return rows.map(([k, [c, d]]) => `<div title="${esc(k)}: Cinema ${c} · Drama ${d}"><span>${esc(k)}</span><div class="tr">${c ? `<div class="fl s0" style="width:${(c / mx) * 100}%"></div>` : ""}${d ? `<div class="fl s1" style="width:${(d / mx) * 100}%"></div>` : ""}</div><span class="v">${c + d}</span></div>`).join("");
};
// 項目ごとに Cinema と Drama を数え、合計の多い順に並べる
const splitBy = (rows, f) => {
  const m = {};
  for (const v of rows) { const k = f(v); if (k) (m[k] ||= [0, 0])[v.type === "Drama" ? 1 : 0]++; }
  return Object.entries(m).sort((a, b) => b[1][0] + b[1][1] - (a[1][0] + a[1][1]) || String(a[0]).localeCompare(String(b[0]), "ja"));
};
// 縦棒。parts が2つなら、映画(下)とドラマ(上)の積み上げにする
const cols = (id, xl, rows, fmt) => {
  const tot = rows.map(([, p]) => p.reduce((s, n) => s + n, 0));
  const mx = Math.max(1, ...tot);
  const top = tot.lastIndexOf(Math.max(...tot)); // 最大の年(同数なら新しい年)だけ、グラデーションにする
  $(id).innerHTML = rows.map(([y, p], i) => {
    const title = p.length > 1 ? ` title="${esc(y)}: Cinema ${p[0]} · Drama ${p[1]}"` : "";
    const segs = p.map((n, j) => (n ? `<div class="c s${j}" style="height:${(n / mx) * 85}%"></div>` : "")).reverse().join("");
    return `<div${title}${i === top ? ' class="peak"' : ""}><span class="v">${fmt(tot[i])}</span>${segs || '<div class="c" style="height:0"></div>'}</div>`;
  }).join("");
  $(xl).innerHTML = rows.map(([y]) => `<span>${esc(y)}</span>`).join("");
};
function renderInsights(rows) {
  $("insights").hidden = views.length === 0;
  const dated = rows.filter((v) => v.watched_on);
  const years = [...new Set(dated.map((v) => v.watched_on.slice(0, 4)))].sort();
  const inYear = (y) => dated.filter((v) => v.watched_on.startsWith(y));
  cols("chViews", "xlViews", years.map((y) => { const r = inYear(y); return [y, [r.filter((v) => v.type === "Cinema").length, r.filter((v) => v.type === "Drama").length]]; }), String);
  cols("chHours", "xlHours", years.map((y) => [y, [hours(inYear(y))]]), (n) => Math.round(n).toLocaleString("en-US"));
  $("byGenre").innerHTML = sbars(splitBy(views, (v) => v.genre).slice(0, 8), "No genres yet.");
  $("byMethod").innerHTML = sbars(splitBy(views, (v) => v.method), "No methods yet.");
  // 月ごと(年はまとめる)。1月から12月の順に並べ、0件の月も出す
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  $("byMonth").innerHTML = dated.length ? bars(MONTHS.map((m, i) => [m, dated.filter((v) => +v.watched_on.slice(5, 7) === i + 1).length]), "") : '<p class="empty">No dated views yet.</p>';
  // 監督は作品数(同じ作品名は1本)で数える
  const dirTitles = {};
  for (const v of views) if (v.director) (dirTitles[v.director] ||= new Set()).add(key(v.title));
  $("byDirector").innerHTML = bars(Object.entries(dirTitles).map(([d, s]) => [d, s.size]).filter((x) => x[1] > 1).sort(desc).slice(0, 12), "No director with 2 or more titles yet.");
}

function renderFilters() {
  const parts = F.map((f) => {
    const opts = [...new Set(views.map(f.get))].filter((o) => o !== "" && o != null);
    const last = { year: ["No Date"], rating: ["Not Rated"] }[f.k] || [];
    opts.sort((a, b) =>
      last.includes(a) ? 1 : last.includes(b) ? -1
      : f.k === "year" || f.k === "rating" ? b - a
      : f.k === "method" ? METHODS.indexOf(a) - METHODS.indexOf(b)
      : String(a).localeCompare(String(b), "ja"));
    if (sel[f.k] && !opts.includes(sel[f.k])) sel[f.k] = "";
    return `<select data-k="${f.k}" aria-label="${f.l}" class="${sel[f.k] ? "on" : ""}"><option value="">${f.l}</option>${opts.map((o) =>
      `<option value="${esc(o)}"${sel[f.k] === o ? " selected" : ""}>${esc(o)} (${views.filter((v) => f.get(v) === o).length})</option>`).join("")}</select>`;
  });
  const any = Object.values(sel).some(Boolean);
  $("filters").innerHTML = parts.join("") + (any ? `<button class="btn" id="bClear" type="button">Clear Filters</button>` : "");
}

const SHOW = 5;
let expanded = false;
function renderList() {
  const q = key(query);
  const all = views.filter((v) => F.every((f) => !sel[f.k] || f.get(v) === sel[f.k]) && (!q || key(v.title).includes(q))).sort(cmp);
  const rs = expanded ? all : all.slice(0, SHOW);
  $("list").innerHTML = rs.length
    ? rs.map((v) => {
        const extra = [v.director, v.method, v.runtime ? v.runtime + " min" : "", v.rating ? "Rating " + v.rating : ""].filter(Boolean).join(" · ");
        const right = v.watched_on || "-";
        return `<button class="row" type="button" data-id="${esc(v.id)}"><span><span class="t">${esc(v.title)}${v.rewatch ? ' <span class="tag">Rewatch</span>' : ""}</span><span class="m"><span class="tag">${esc(v.type)}</span>${v.genre ? `<span class="tag">${esc(v.genre)}</span>` : ""}${esc(extra)}</span>${v.memo ? `<span class="m">${esc(v.memo)}</span>` : ""}</span><span class="r">${right}</span></button>`;
      }).join("")
    : `<p class="empty">${views.length ? "No titles match." : "Nothing yet. Tap + Add Title."}</p>`;
  $("cnt").textContent = views.length ? `${all.length} of ${views.length} Views` : "";
  $("more").hidden = all.length <= SHOW;
  $("more").textContent = expanded ? "Show Less" : `Show All (${all.length})`;
}

/* ---------- フォーム ---------- */
// iPhone の日付欄は、空のとき何も出ない。空かどうかを印にして、薄い案内を出す
function syncDates() { $("iWatched").classList.toggle("empty", !$("iWatched").value); }
function openForm(id) {
  const it = id ? views.find((x) => x.id === id) : null;
  editId = it ? it.id : null;
  confirmDelete = false;
  rewatchTouched = !!it;
  const v = it || { type: "Cinema", watched_on: today() };
  $("iTitle").value = v.title || "";
  $("iType").value = v.type || "Cinema";
  $("iDirector").value = v.director || "";
  $("iGenre").value = v.genre || "";
  $("iWatched").value = v.watched_on || "";
  syncDates();
  $("iMethod").value = v.method || "";
  $("iRating").value = v.rating ? String(v.rating) : "";
  $("iRuntime").value = v.runtime || "";
  $("iRewatch").checked = !!v.rewatch;
  $("iMemo").value = v.memo || "";
  $("fTitle").textContent = it ? "Edit Title" : "Add Title";
  $("bSave").textContent = it ? "Save" : "Add Title";
  $("bDelete").hidden = !it;
  $("bDelete").textContent = "Delete";
  $("formMsg").innerHTML = "";
  $("dlg").showModal();
  $("iTitle").focus();
}

// 新しく追加するとき、同じ作品名の記録があれば Rewatch に印を付ける(外すこともできる)
function autoRewatch() {
  if (editId || rewatchTouched) return;
  const t = key($("iTitle").value);
  $("iRewatch").checked = !!t && views.some((v) => key(v.title) === t);
}

// 全角の括弧は、半角に直す
const clean = (s) => s.trim().replace(/（/g, "(").replace(/）/g, ")");

async function save(e) {
  e.preventDefault();
  if (!sb) return;
  const v = {
    title: clean($("iTitle").value), type: $("iType").value,
    director: clean($("iDirector").value), genre: clean($("iGenre").value), watched_on: $("iWatched").value || null,
    method: $("iMethod").value, rating: $("iRating").value ? +$("iRating").value : null,
    runtime: $("iRuntime").value ? Math.round(+$("iRuntime").value) : null, rewatch: $("iRewatch").checked, memo: clean($("iMemo").value),
  };
  if (!v.title) { $("formMsg").innerHTML = msg("err", "Enter a Title.", "It is required."); return; }
  if (v.runtime !== null && !(v.runtime > 0)) { $("formMsg").innerHTML = msg("err", "Check the Runtime.", "Enter minutes as a whole number above 0."); return; }
  if (!navigator.onLine) { $("formMsg").innerHTML = offlineMsg(); return; }
  $("bSave").disabled = true;
  v.updated_at = new Date().toISOString();
  const { error } = await (editId ? sb.from(TABLE).update(v).eq("id", editId) : sb.from(TABLE).insert(v));
  $("bSave").disabled = false;
  if (error) { $("formMsg").innerHTML = msg("err", "Couldn't save.", "Try again. If it keeps happening, reload the page."); return; }
  $("dlg").close();
  await load(); // 先に読み直してから、お知らせを出す(読み直しがお知らせを消すため)
  banner(msg("ok", editId ? "Updated." : "Added.", v.title));
}

async function remove() {
  if (!editId || !sb) return;
  if (!confirmDelete) { confirmDelete = true; $("bDelete").textContent = "Tap again to delete"; return; }
  if (!navigator.onLine) { $("formMsg").innerHTML = offlineMsg(); return; }
  const it = views.find((x) => x.id === editId);
  const { error } = await sb.from(TABLE).delete().eq("id", editId);
  if (error) { $("formMsg").innerHTML = msg("err", "Couldn't delete.", "Try again."); return; }
  $("dlg").close();
  await load();
  banner(msg("ok", "Deleted.", it ? it.title : ""));
}

/* ---------- JSON の読み込み・書き出し ---------- */
const int = (x) => { const n = parseInt(x, 10); return Number.isFinite(n) ? n : null; };
const dateOrNull = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || "")) ? x : null);

async function importJson(file) {
  let rows;
  try {
    const j = JSON.parse(await file.text());
    rows = Array.isArray(j) ? j : j.views;
    if (!Array.isArray(rows)) throw new Error("no views");
  } catch { banner(msg("err", "Couldn't read the file.", "Choose a Cinema & Drama JSON file.")); return; }
  const out = rows.filter((r) => r && r.id && r.title).map((r) => ({
    id: String(r.id), type: r.type === "Drama" ? "Drama" : "Cinema", title: clean(String(r.title)),
    director: String(r.director || ""), genre: String(r.genre || ""), watched_on: dateOrNull(r.watched_on),
    method: String(r.method || ""),
    rating: [1, 2, 3, 4, 5].includes(int(r.rating)) ? int(r.rating) : null, runtime: int(r.runtime) > 0 ? int(r.runtime) : null,
    rewatch: r.rewatch === true || r.rewatch === "true", memo: clean(String(r.memo || "")),
  }));
  if (!out.length) { banner(msg("err", "Nothing to import.")); return; }
  if (!confirm(`Import ${out.length} views? Views with an existing id are skipped.`)) return;
  if (!navigator.onLine) { banner(offlineMsg()); return; }
  const { data, error } = await sb.from(TABLE).upsert(out, { onConflict: "id", ignoreDuplicates: true }).select("id");
  if (error) { banner(msg("err", "Couldn't import.", "Try again.")); return; }
  await load();
  banner(msg("ok", `Imported ${data.length} views.`, `Skipped ${out.length - data.length} already in the log.`));
}

function exportJson() {
  const d = today();
  const body = { exported_at: d, source: APP_NAME, views: views.map((v) => ({ id: v.id, ...Object.fromEntries(FIELDS.map((k) => [k, k === "rating" || k === "runtime" ? v[k] || null : k === "watched_on" ? v[k] || null : v[k]])) })) };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(body, null, 1)], { type: "application/json" }));
  a.download = `Cinema Export_${d.slice(2).replace(/-/g, "")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- イベント ---------- */
function wireEvents() {
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sb) return;
    const email = $("iEmail").value.trim();
    const password = $("iPass").value;
    if (!email || !password) { banner(msg("err", "Enter your email and password.")); return; }
    if (!navigator.onLine) { banner(offlineMsg()); return; }
    $("bLogin").disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    $("bLogin").disabled = false;
    if (error) { banner(msg("err", "Couldn't sign in.", "Email or password is wrong. Try again.")); return; }
    $("iPass").value = "";
    banner("");
  });

  $("bAdd").addEventListener("click", () => openForm(null));
  $("viewForm").addEventListener("submit", save);
  $("iWatched").addEventListener("input", syncDates);
  $("iTitle").addEventListener("input", autoRewatch);
  $("iRewatch").addEventListener("change", () => { rewatchTouched = true; });
  $("bCancel").addEventListener("click", () => $("dlg").close());
  $("bDelete").addEventListener("click", remove);
  $("bRecs").addEventListener("click", () => { $("iRecs").value = ""; $("recsMsg").innerHTML = ""; $("dlgRecs").showModal(); $("iRecs").focus(); });
  $("bRecsCancel").addEventListener("click", () => $("dlgRecs").close());
  $("recsForm").addEventListener("submit", (e) => { e.preventDefault(); saveRecs(); });

  $("q").addEventListener("input", () => { query = $("q").value; renderList(); });
  $("more").addEventListener("click", () => { expanded = !expanded; renderList(); if (!expanded) $("list").scrollIntoView({ block: "start" }); });
  $("filters").addEventListener("change", (e) => {
    const s = e.target.closest("select");
    if (!s) return;
    sel[s.dataset.k] = s.value;
    renderFilters();
    renderList();
  });
  $("filters").addEventListener("click", (e) => {
    if (e.target.id !== "bClear") return;
    for (const k in sel) sel[k] = "";
    renderFilters();
    renderList();
  });
  const open = (e) => { const t = e.target.closest("[data-id]"); if (t) openForm(t.dataset.id); };
  $("list").addEventListener("click", open);

  $("bImport").addEventListener("click", () => $("fImport").click());
  $("fImport").addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) importJson(f); });
  $("bExport").addEventListener("click", exportJson);
  $("bOut").addEventListener("click", async () => { if (sb) await sb.auth.signOut(); });

  addEventListener("offline", () => { if (loggedIn) banner(offlineMsg()); });
  addEventListener("online", () => { if (loggedIn) load(); else banner(""); });
}

function registerSW() {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}
