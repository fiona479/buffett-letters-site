"use strict";

/* Principle topics: every summary principle is tagged with one of these. */
const TOPICS = {
  value:        ["Price vs. value", "Paying less than a business is worth: intrinsic value, bargains and margin of safety."],
  arbitrage:    ["Work-outs & arbitrage", "Profiting from announced mergers, sales and liquidations, not from the market."],
  temperament:  ["Temperament & market moods", "Mr. Market, fear and greed, and why forecasting is futile."],
  managers:     ["Great managers & culture", "Finding able, honest people and letting them run their businesses."],
  compounding:  ["Compounding & patience", "Why time, retained earnings and holding great businesses do the heavy lifting."],
  yardsticks:   ["Measuring performance honestly", "Choosing the right yardstick and judging results over years, not months."],
  incentives:   ["Incentives & governance", "Boards, pay, and treating shareholders as partners."],
  risk:         ["Debt, risk & liquidity", "Real risk is the chance of loss, not volatility, and debt can be lethal."],
  moats:        ["Durable competitive advantages", "Franchises, moats and why some businesses are simply better."],
  competence:   ["Circle of competence & focus", "Know what you understand, and concentrate when you do."],
  accounting:   ["Honest accounting", "Look-through earnings, owner earnings, options, and seeing past GAAP."],
  acquisitions: ["Buying whole businesses", "What Berkshire looks for, and why most acquisitions disappoint."],
  mistakes:     ["Owning mistakes", "Admitting errors openly and correcting them quickly."],
  costs:        ["Fees, costs & index funds", "Why most investors should own a low-cost index fund."],
  capital:      ["Capital allocation", "Return on equity, retained earnings, and putting every dollar to its best use."],
  buybacks:     ["Buybacks & dividends", "When to return cash to owners, and when repurchases help or hurt."],
  insurance:    ["Insurance & float", "How disciplined insurance created Berkshire's low-cost funding."],
  america:      ["Betting on America", "The long-term tailwind behind American business."],
  life:         ["Life & character", "Luck, kindness, heroes and how to live."],
  inflation:    ["Inflation & taxes", "Real returns after inflation and taxes are what count."],
};
const TOPIC_KEYS = Object.keys(TOPICS);
const hue = (tag) => Math.round((TOPIC_KEYS.indexOf(tag) * 360) / TOPIC_KEYS.length + 150) % 360;

const ERAS = [
  { key: "partnership", label: "Partnership", title: "The Partnership Years", range: "1957–1970", test: (l) => l.series === "partnership" },
  { key: "70s80s", label: "1977–89", title: "Building Berkshire", range: "1977–1989", test: (l) => l.series === "berkshire" && l.year < 1990 },
  { key: "90s", label: "1990s", title: "The 1990s", range: "1990–1999", test: (l) => l.series === "berkshire" && l.year >= 1990 && l.year < 2000 },
  { key: "00s", label: "2000s", title: "The 2000s", range: "2000–2009", test: (l) => l.series === "berkshire" && l.year >= 2000 && l.year < 2010 },
  { key: "10s", label: "2010s", title: "The 2010s", range: "2010–2019", test: (l) => l.series === "berkshire" && l.year >= 2010 && l.year < 2020 },
  { key: "20s", label: "2020s", title: "The 2020s", range: "2020–2024", test: (l) => l.series === "berkshire" && l.year >= 2020 },
  { key: "final", label: "Final words", title: "Final Messages", range: "2025–2026", test: (l) => l.series === "final" },
];

const $main = document.getElementById("main");
const state = { catalog: null, letters: [], byId: {}, era: "all", query: "", key: null, textCache: {} };
// Older cached HTML may not have the new audio script yet; keep reading usable.
const narration = typeof LibraryAudio !== "undefined" ? new LibraryAudio(async (file) => {
  const key = state.key;
  if (!key || !/^[a-f0-9]{64}\.txt$/.test(file)) throw new Error("Audio unavailable");
  const res = await fetch(`data/audio/${file}?v=${state.lockfile.build}`);
  if (!res.ok) throw new Error("Audio unavailable");
  return new Blob([await decryptBytes(key, await res.text())], { type: "audio/mpeg" });
}) : { button: () => "", bind() {}, close() {} };

function audioKey() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (!parts.length) return "home";
  if (parts[0] === "letter") return `${parts[2] === "read" ? "letter" : "summary"}:${parts[1]}`;
  if (parts[0] === "principle") return `principle:${parts[1]}`;
  return parts[0];
}

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  fwd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
};
const pct = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
const readMins = (w) => Math.max(1, Math.round(w / 230));
const progressOf = (id) => parseFloat(localStorage.getItem("bl-prog-" + id) || "0");

function yearLabel(l) {
  if (l.series === "berkshire") return { big: l.year, small: "" };
  const m = l.date.match(/^([A-Z][a-z]+)/);
  const month = m && !/^\d/.test(l.date) ? m[1].slice(0, 3) : "";
  return { big: l.year, small: month };
}

function perfLine(l) {
  const s = l.stats;
  if (!s) return "";
  if (l.series === "partnership") return `${l.statsYear}: Partnership ${pct(s.bpl)} · Dow ${pct(s.dow)}`;
  if (s.bv !== undefined) return `Book value ${pct(s.bv)} · S&P ${pct(s.sp)}`;
  return `Stock ${pct(s.mv)} · S&P ${pct(s.sp)}`;
}

function setNav(name) {
  document.querySelectorAll(".tabbar a").forEach((a) => {
    if (a.dataset.nav === name) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

function render(html, opts = {}) {
  document.body.classList.toggle("reading", !!opts.reading);
  document.body.classList.toggle("has-letter-nav", !!opts.letterNav);
  $main.innerHTML = html;
  if (state.catalog) {
    const button = narration.button(audioKey());
    if (button) {
      const heading = $main.querySelector(".l-head, .hero, .prose h1");
      if (heading) heading.insertAdjacentHTML("afterend", `<div class="listen-action">${button}</div>`);
      narration.bind($main);
    }
  }
  document.title = opts.title ? `${opts.title} · Buffett's Letters` : "Buffett's Letters";
  if (!opts.keepScroll) window.scrollTo(0, 0);
}

/* ---------- data ---------- */
async function loadLock() {
  const res = await fetch("data/catalog.json", { cache: "no-store" });
  state.lockfile = await res.json();
}

async function openCatalog() {
  state.catalog = JSON.parse(await decrypt(state.key, state.lockfile.data));
  narration.tracks = state.catalog.audio?.tracks || {};
  state.letters = state.catalog.letters;
  state.explainers = {};
  (state.catalog.principles || []).forEach((e) => { state.explainers[e.tag] = e; });
  state.letters.forEach((l, i) => {
    l.index = i;
    state.byId[l.id] = l;
    l.hay = [l.title, l.date, l.year, l.heading, l.nutshell, l.quote, ...l.happened,
      ...l.principles.flatMap((p) => [p.name, p.idea, p.example, TOPICS[p.tag]?.[0]])].join(" ").toLowerCase();
  });
}

/* ---------- views ---------- */
function letterCard(l) {
  const y = yearLabel(l);
  const prog = progressOf(l.id);
  const tags = l.tags.slice(0, 2).map((t) => `<span class="chip" style="--h:${hue(t)}"><span class="dot"></span>${esc(TOPICS[t][0])}</span>`).join("");
  const perf = perfLine(l);
  return `<a class="card letter-card" href="#/letter/${l.id}">
    ${prog > 0.9 ? '<span class="badge-read" title="Read"></span>' : prog > 0.02 ? '<span class="badge-read part" title="In progress"></span>' : ""}
    <div class="yr">${y.big}${y.small ? `<small>${y.small}</small>` : ""}</div>
    <div>
      <h3>${esc(l.heading)}</h3>
      <p>${esc(l.nutshell)}</p>
      <div class="meta-row">${perf ? `<span class="perf">${esc(perf)}</span>` : ""}${tags}</div>
    </div></a>`;
}

function viewHome() {
  setNav("letters");
  const chips = [{ key: "all", label: "All" }, ...ERAS].map((e) =>
    `<button type="button" data-era="${e.key}" aria-pressed="${state.era === e.key}">${esc(e.label)}</button>`).join("");
  render(`
    <section class="hero">
      <p class="eyebrow">1957 – 2026 · ${state.letters.length} letters</p>
      <h1>Every letter Warren Buffett wrote to his partners and shareholders.</h1>
      <p class="lede">Plain-English summaries, the principles behind each letter with real examples, and the full text, in order.</p>
    </section>
    <div class="search"><label>${icon.search}<span class="sr">Search letters</span>
      <input id="q" type="search" placeholder="Search: GEICO, buybacks, 1987…" value="${esc(state.query)}" autocomplete="off" enterkeyhint="search"></label></div>
    <div class="chips" role="group" aria-label="Filter by era">${chips}</div>
    <div id="results"></div>`, { keepScroll: true });
  const $q = document.getElementById("q");
  $q.addEventListener("input", () => { state.query = $q.value; drawResults(); });
  document.querySelectorAll(".chips button").forEach((b) => b.addEventListener("click", () => {
    state.era = b.dataset.era;
    document.querySelectorAll(".chips button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    drawResults();
  }));
  drawResults();
}

function drawResults() {
  const q = state.query.trim().toLowerCase();
  const terms = q.split(/\s+/).filter(Boolean);
  const match = (l) => terms.every((t) => l.hay.includes(t));
  let html = "";
  for (const era of ERAS) {
    if (state.era !== "all" && state.era !== era.key) continue;
    const items = state.letters.filter((l) => era.test(l) && match(l));
    if (!items.length) continue;
    html += `<div class="era"><h2>${esc(era.title)}</h2><span>${era.range} · ${items.length}</span></div>
      <div class="list">${items.map(letterCard).join("")}</div>`;
  }
  document.getElementById("results").innerHTML = html || `<p class="empty">No letters match “${esc(state.query)}”.</p>`;
}

function statsBlock(l) {
  const s = l.stats;
  if (!s) return "";
  const cell = (label, v) => `<div class="stat"><b class="${v >= 0 ? "up" : "down"}">${pct(v)}</b><span>${label}</span></div>`;
  let cells, note;
  if (l.series === "partnership") {
    cells = cell("Partnership", s.bpl) + cell("Limited partners", s.lp) + cell("Dow Jones", s.dow);
    note = `Results for ${l.statsYear}, from Buffett's January 1969 letter. Partnership figures are before his share of profits.`;
  } else {
    cells = (s.bv !== undefined ? cell("Book value", s.bv) : "") + cell("Stock price", s.mv) + cell("S&P 500", s.sp);
    note = `Change during ${l.statsYear}, from Berkshire's own performance table.${s.bv === undefined ? " Berkshire stopped reporting book value changes after 2018." : ""}`;
  }
  return `<div class="stats">${cells}</div><p class="stats-note">${esc(note)}</p>`;
}

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
function navLabel(l) {
  if (l.series === "berkshire") return String(l.year);
  const m = l.date.match(/^([A-Z][a-z]+)\b/);
  return m && MONTHS.includes(m[1].slice(0, 3)) ? `${m[1].slice(0, 3)} ${l.year}` : String(l.year);
}

/* Always-visible previous / next bar at the bottom of the screen. */
function navBar(prev, next, pos, total, label, cls = "") {
  const btn = (x, dir) => x
    ? `<a class="ln-btn ${dir}" href="${x.href}" aria-label="${dir === "prev" ? "Previous" : "Next"}: ${esc(x.full)}">
        ${dir === "prev" ? icon.back : ""}<span class="ln-label">${esc(x.short)}</span>${dir === "next" ? icon.fwd : ""}</a>`
    : `<span class="ln-btn ${dir} off" aria-hidden="true"></span>`;
  return `<nav class="letter-nav ${cls}" aria-label="${esc(label)}">${btn(prev, "prev")}
    <span class="ln-pos">${pos} of ${total}</span>${btn(next, "next")}</nav>`;
}

function letterNav(l, suffix = "") {
  const item = (x) => x && { href: `#/letter/${x.id}${suffix}`, short: navLabel(x), full: shortTitle(x) };
  return navBar(item(state.letters[l.index - 1]), item(state.letters[l.index + 1]), l.index + 1, state.letters.length, "Move between letters");
}

function topicOrder() {
  const counts = {};
  state.letters.forEach((l) => l.principles.forEach((p) => { counts[p.tag] = (counts[p.tag] || 0) + 1; }));
  return { counts, keys: TOPIC_KEYS.slice().sort((a, b) => (counts[b] || 0) - (counts[a] || 0)) };
}

const TOPIC_SHORT = {
  value: "Price vs. value", arbitrage: "Work-outs", temperament: "Temperament", managers: "Managers & culture",
  compounding: "Compounding", yardsticks: "Measuring results", incentives: "Incentives", risk: "Debt & risk",
  moats: "Moats", competence: "Competence", accounting: "Honest accounting", acquisitions: "Acquisitions",
  mistakes: "Owning mistakes", costs: "Fees & index funds", capital: "Capital allocation", buybacks: "Buybacks",
  insurance: "Insurance & float", america: "Betting on America", life: "Life & character", inflation: "Inflation & taxes",
};

function principleNav(tag) {
  const { keys } = topicOrder();
  const i = keys.indexOf(tag);
  const item = (k) => k && { href: `#/principle/${k}`, short: TOPIC_SHORT[k] || TOPICS[k][0], full: TOPICS[k][0] };
  return navBar(item(keys[i - 1]), item(keys[i + 1]), i + 1, keys.length, "Move between principles", "topics");
}

function pager(l, suffix = "") {
  const prev = state.letters[l.index - 1], next = state.letters[l.index + 1];
  const a = (x, cls, lab) => x ? `<a class="card ${cls}" href="#/letter/${x.id}${suffix}"><small>${lab}</small><span>${esc(shortTitle(x))}</span></a>` : "<span></span>";
  return `<nav class="pager" aria-label="Other letters">${a(prev, "prev", "Previous")}${a(next, "next", "Next")}</nav>`;
}
const shortTitle = (l) => l.series === "berkshire" ? `${l.year} letter` : l.series === "final" ? `${l.title}, ${l.year}` : `${l.date}`;

function letterHeader(l, tab) {
  const label = l.series === "partnership" ? "Buffett Partnership" : l.series === "final" ? "Message to shareholders" : "Berkshire Hathaway";
  return `<a class="backlink" href="#/">${icon.back}All letters</a>
    <header class="l-head">
      <p class="eyebrow">${esc(label)} · ${esc(l.series === "berkshire" ? l.title : l.date)}</p>
      <h1>${esc(l.heading)}</h1>
    </header>
    <nav class="seg" aria-label="Letter view">
      <a href="#/letter/${l.id}" ${tab === "summary" ? 'aria-current="page"' : ""}>Summary</a>
      <a href="#/letter/${l.id}/read" ${tab === "read" ? 'aria-current="page"' : ""}>Read letter · ${readMins(l.words)} min</a>
    </nav>`;
}

function principleCard(p, l, showFrom) {
  return `<article class="card pcard">
    ${showFrom ? "" : `<a class="chip" href="#/principle/${p.tag}" style="--h:${hue(p.tag)}"><span class="dot"></span>${esc(TOPICS[p.tag][0])}</a>`}
    <h3>${esc(p.name)}</h3>
    <p>${esc(p.idea)}</p>
    <div class="example"><b>Example from the letter</b>${esc(p.example)}</div>
    ${showFrom ? `<a class="from" href="#/letter/${l.id}">${esc(l.series === "berkshire" ? l.year + " letter" : l.date)}: ${esc(l.heading)} →</a>` : ""}
  </article>`;
}

function viewLetter(id) {
  const l = state.byId[id];
  if (!l) return viewMissing();
  setNav("letters");
  const source = l.source
    ? `<a class="btn" href="${esc(l.source)}" target="_blank" rel="noopener">${icon.ext}Official copy</a>`
    : `<p class="stats-note">Buffett never published the Partnership letters officially, so there is no official online copy.</p>`;
  render(`${letterHeader(l, "summary")}
    ${statsBlock(l)}
    <section class="section"><h2>In a nutshell</h2><p class="nutshell">${esc(l.nutshell)}</p></section>
    <section class="section"><h2>What happened</h2><ul class="happened">${l.happened.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></section>
    <section class="section"><h2>Key principles</h2><div class="principles">${l.principles.map((p) => principleCard(p, l)).join("")}</div></section>
    <section class="section"><h2>In his words</h2><blockquote class="pull"><p>“${esc(l.quote)}”</p><footer>${esc(l.series === "berkshire" ? l.title : l.date)}</footer></blockquote></section>
    <div class="actions"><a class="btn primary" href="#/letter/${l.id}/read">${icon.book}Read the full letter</a>${source}</div>
    ${pager(l)}
    ${letterNav(l)}`, { title: shortTitle(l), letterNav: true });
}

/* ---------- reader ---------- */
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(pass) {
  const lock = state.lockfile.lock;
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: b64(lock.salt), iterations: lock.iterations },
    base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
}

async function decrypt(key, text) {
  return new TextDecoder().decode(await decryptBytes(key, text));
}

async function decryptBytes(key, text) {
  const raw = b64(text.trim());
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, key, raw.slice(12));
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

async function unlock(pass) {
  const key = await deriveKey(pass);
  const ok = await decrypt(key, state.lockfile.lock.check).then((t) => t === "buffett-letters-ok", () => false);
  if (!ok) return false;
  state.key = key;
  await openCatalog();
  localStorage.setItem("bl-pass", pass);
  document.body.classList.remove("locked");
  return true;
}

function renderBlocks(blocks) {
  let html = "", inList = false;
  for (const b of blocks) {
    if (b.t !== "li" && inList) { html += "</ul>"; inList = false; }
    if (b.t === "p") html += `<p>${esc(b.x)}</p>`;
    else if (b.t === "h") html += `<h3>${esc(b.x)}</h3>`;
    else if (b.t === "li") { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${esc(b.x)}</li>`; }
    else if (b.t === "hr") html += "<hr>";
    else if (b.t === "pre") html += `<div class="table-wrap" tabindex="0" aria-label="Table, scrolls sideways"><pre>${esc(b.x)}</pre></div>`;
    else if (b.t === "table") html += `<div class="table-wrap" tabindex="0"><table>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  if (inList) html += "</ul>";
  return html;
}

async function viewRead(id) {
  const l = state.byId[id];
  if (!l) return viewMissing();
  setNav("letters");
  render(`${letterHeader(l, "read")}
    <div class="reader-tools" role="toolbar" aria-label="Reading options">
      <div class="grp"><button type="button" data-fs="-1" aria-label="Smaller text">A−</button><button type="button" data-fs="1" aria-label="Larger text">A+</button></div>
      <span class="perf">${readMins(l.words)} min read · ${l.words.toLocaleString()} words</span>
    </div>
    <article class="letter-text" id="text"><p class="loading">Opening the letter…</p></article>
    ${pager(l, "/read")}
    ${letterNav(l, "/read")}
    <div class="progress" id="progress"></div>`, { title: shortTitle(l), reading: true, letterNav: true });
  document.querySelectorAll("[data-fs]").forEach((b) => b.addEventListener("click", () => {
    const cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--reader-fs")) || 18;
    const next = Math.min(26, Math.max(14, cur + Number(b.dataset.fs)));
    document.documentElement.style.setProperty("--reader-fs", next + "px");
    localStorage.setItem("bl-fs", next);
  }));
  try {
    if (!state.textCache[id]) {
      const res = await fetch(`data/text/${id}.txt?v=${state.lockfile.build || ""}`);
      state.textCache[id] = JSON.parse(await decrypt(state.key, await res.text()));
    }
  } catch (e) {
    document.getElementById("text").innerHTML = `<p class="empty">Sorry, this letter couldn't be opened. Check your connection and try again.</p>`;
    return;
  }
  if (location.hash !== `#/letter/${id}/read`) return; // user navigated away meanwhile
  const $t = document.getElementById("text");
  $t.innerHTML = renderBlocks(state.textCache[id]);
  $t.querySelectorAll(".table-wrap").forEach((w) => {
    if (w.scrollWidth > w.clientWidth + 4) w.insertAdjacentHTML("afterend", '<p class="scroll-hint">← Swipe the table sideways →</p>');
  });
  const saved = progressOf(id);
  if (saved > 0.02 && saved < 0.98) {
    requestAnimationFrame(() => window.scrollTo(0, saved * (document.documentElement.scrollHeight - innerHeight)));
  }
  trackProgress(id);
}

let progressHandler = null;
function trackProgress(id) {
  if (progressHandler) removeEventListener("scroll", progressHandler);
  let pending = false;
  progressHandler = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const bar = document.getElementById("progress");
      if (!bar) return;
      const max = document.documentElement.scrollHeight - innerHeight;
      const ratio = max > 0 ? Math.min(1, scrollY / max) : 1;
      bar.style.width = ratio * 100 + "%";
      if (ratio > progressOf(id) || ratio < 0.98) localStorage.setItem("bl-prog-" + id, ratio.toFixed(3));
    });
  };
  addEventListener("scroll", progressHandler, { passive: true });
  progressHandler();
}

function viewLock() {
  document.body.classList.add("locked");
  render(`<section class="lock">
      <div class="seal"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg></div>
      <h1>Private library</h1>
      <p>Enter the passphrase to open the letters. This device will remember it.</p>
      <form id="lock">
        <label class="sr" for="pass">Passphrase</label>
        <input id="pass" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" placeholder="Passphrase" required>
        <p class="err" id="err" role="alert"></p>
        <button class="btn primary" type="submit">Unlock</button>
      </form>
    </section>`, { title: "Private library" });
  const form = document.getElementById("lock");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button");
    btn.disabled = true; btn.textContent = "Unlocking…";
    let ok = false;
    try { ok = await unlock(document.getElementById("pass").value.trim()); } catch (err) { ok = false; }
    if (ok) route();
    else { document.getElementById("err").textContent = "That passphrase didn't work. Please try again."; btn.disabled = false; btn.textContent = "Unlock"; }
  });
}

/* ---------- principles ---------- */
const letterLabel = (l) => l.series === "berkshire" ? `${l.year} letter` : l.series === "final" ? `${l.title}, ${l.date}` : `Partnership letter, ${l.date}`;

function viewPrinciples() {
  setNav("principles");
  const { counts, keys } = topicOrder();
  render(`<section class="hero"><p class="eyebrow">${keys.length} themes</p>
    <h1>The principles, explained</h1>
    <p class="lede">Each theme explains the idea in plain English, works through a simple example, shows how Buffett used it in his letters, and collects every related lesson in order.</p></section>
    <div class="p-index">${keys.map((k) => {
      const ex = state.explainers[k];
      return `<a class="card" href="#/principle/${k}" style="--h:${hue(k)}">
        <h3><span class="dot"></span>${esc(TOPICS[k][0])}</h3><span class="count">${counts[k] || 0} lessons</span>
        <p>${esc(ex ? ex.short : TOPICS[k][1])}</p>
        <span class="more">Read the explainer →</span></a>`;
    }).join("")}</div>`,
  { title: "Principles" });
}

function viewPrinciple(tag) {
  if (!TOPICS[tag]) return viewMissing();
  setNav("principles");
  const ex = state.explainers[tag];
  const items = state.letters.flatMap((l) => l.principles.filter((p) => p.tag === tag).map((p) => ({ p, l })));
  const span = items.length ? `${items[0].l.year}–${items[items.length - 1].l.year}` : "";
  let body = "";
  if (ex) {
    const illus = ex.illustration ? `<div class="illus"><p class="illus-label">${esc(ex.illustration.title)}</p>
        <ol>${ex.illustration.steps.map((st) => `<li>${esc(st)}</li>`).join("")}</ol></div>` : "";
    const examples = ex.examples.map((e) => {
      const l = state.byId[e.id];
      return `<article class="card ex-card">
        <a class="ex-src" href="#/letter/${e.id}">${esc(l ? letterLabel(l) : e.id)} →</a>
        <p>${esc(e.text)}</p>
        ${e.quote ? `<blockquote><p>“${esc(e.quote)}”</p></blockquote>` : ""}
      </article>`;
    }).join("");
    body = `
      <section class="section explainer"><h2>The idea</h2><p>${esc(ex.idea)}</p></section>
      <section class="section explainer"><h2>How it works</h2><p>${esc(ex.how)}</p>${illus}</section>
      <section class="section"><h2>In the letters</h2><div class="ex-list">${examples}</div></section>
      <section class="section explainer"><h2>Where it can go wrong</h2><p>${esc(ex.risks)}</p></section>
      ${ex.evolution ? `<section class="section explainer"><h2>How his thinking changed</h2><p>${esc(ex.evolution)}</p></section>` : ""}
      <aside class="takeaway"><b>The takeaway</b><p>${esc(ex.takeaway)}</p></aside>`;
  }
  render(`<a class="backlink" href="#/principles">${icon.back}All principles</a>
    <header class="l-head"><p class="eyebrow">${items.length} lessons · ${span}</p>
    <h1>${esc(TOPICS[tag][0])}</h1><p class="lede">${esc(ex ? ex.short : TOPICS[tag][1])}</p></header>
    ${body}
    <section class="section"><h2>Every lesson on this theme</h2>
    <p class="stats-note" style="margin:-4px 0 12px">${items.length} lessons from the letters, in order.</p>
    <div class="timeline">${items.map(({ p, l }) => `<div><p class="yr-tag">${esc(l.series === "berkshire" ? l.year : l.date)}</p>${principleCard(p, l, true)}</div>`).join("")}</div></section>
    ${principleNav(tag)}`,
  { title: TOPICS[tag][0], letterNav: true });
}

/* ---------- about ---------- */
function viewAbout() {
  setNav("about");
  const unlocked = !!localStorage.getItem("bl-pass");
  render(`<section class="prose">
    <p class="eyebrow">About this site</p><h1>How this collection works</h1>
    <p class="lede">A personal reading library of Warren Buffett's letters, from his first partnership letter in 1957 to his final message in 2026.</p>
    <h2>What's here</h2>
    <ul>
      <li><b>29 Buffett Partnership letters</b> (1957–1970), written to the partners of his investment partnership before Berkshire.</li>
      <li><b>48 Berkshire Hathaway annual letters</b> (1977–2024), from Berkshire's own archive.</li>
      <li><b>3 final messages</b> (2025–2026) from Berkshire's news releases.</li>
    </ul>
    <h2>The summaries</h2>
    <p>Each summary was written for this site. Every quotation was checked word for word against the letter, and every name and figure in the summaries was checked against that letter's text. Performance figures come from Berkshire's own tables and from Buffett's January 1969 partnership letter.</p>
    <h2>Privacy</h2>
    <p>This is a private library. Everything on the site, the summaries and the letters, is encrypted and opens only with the passphrase. Berkshire's letters are always free to read at <a href="https://www.berkshirehathaway.com/letters/letters.html" target="_blank" rel="noopener">berkshirehathaway.com</a>.</p>
    ${unlocked ? `<p><button class="btn" type="button" id="forget">Lock and forget passphrase on this device</button></p>` : ""}
    <h2>Reading tips</h2>
    <ul><li>Use <b>A−</b> and <b>A+</b> in the reader to change text size. Your choice is remembered.</li>
    <li>Your place in each letter is saved automatically. A filled dot on a letter means you've finished it.</li>
    <li>Add this site to your home screen to open it like an app.</li></ul>
  </section>`, { title: "About" });
  document.getElementById("forget")?.addEventListener("click", () => {
    narration.close(); narration.tracks = {};
    localStorage.removeItem("bl-pass"); state.key = null; state.catalog = null; state.textCache = {}; location.hash = "#/"; route();
  });
}

function viewMissing() {
  render(`<p class="empty">That page doesn't exist. <a href="#/">Back to all letters</a></p>`);
}

/* ---------- router ---------- */
async function route() {
  if (!state.lockfile) {
    try { await loadLock(); } catch (e) { render(`<p class="empty">Couldn't load the letters. Please check your connection and reload.</p>`); return; }
  }
  if (!state.catalog) {
    const saved = localStorage.getItem("bl-pass");
    let ok = false;
    if (saved) { try { ok = await unlock(saved); } catch (e) { ok = false; } }
    if (!ok) return viewLock();
  }
  if (progressHandler && !location.hash.endsWith("/read")) { removeEventListener("scroll", progressHandler); progressHandler = null; }
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (!parts.length) return viewHome();
  if (parts[0] === "letter" && parts[2] === "read") return viewRead(parts[1]);
  if (parts[0] === "letter") return viewLetter(parts[1]);
  if (parts[0] === "principles") return viewPrinciples();
  if (parts[0] === "principle") return viewPrinciple(parts[1]);
  if (parts[0] === "about") return viewAbout();
  viewMissing();
}
addEventListener("hashchange", route);
addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || /input|textarea|select|button|audio/i.test(e.target.tagName) || e.target.closest(".audio-player")) return;
  const btn = e.key === "ArrowLeft" ? document.querySelector(".ln-btn.prev[href]") : e.key === "ArrowRight" ? document.querySelector(".ln-btn.next[href]") : null;
  if (btn) location.hash = btn.getAttribute("href");
});
route();

/* theme toggle: dark by default; the choice is remembered */
const themeBtn = document.getElementById("theme-btn");
const syncThemeLabel = () => themeBtn.setAttribute("aria-label",
  document.documentElement.dataset.theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
themeBtn.addEventListener("click", () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("bl-theme", root.dataset.theme);
  document.querySelector('meta[name="theme-color"]').content = root.dataset.theme === "dark" ? "#16140f" : "#f7f3ec";
  syncThemeLabel();
});
syncThemeLabel();
