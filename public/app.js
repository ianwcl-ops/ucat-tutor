// UCAT Prep – student app (no framework; the app shell works offline).
import { icon, trophy } from "/icons.js";

const $app = document.getElementById("app");
const store = {
  get token() { try { return localStorage.getItem("ucat.token"); } catch { return null; } },
  set token(v) { try { v ? localStorage.setItem("ucat.token", v) : localStorage.removeItem("ucat.token"); } catch {} },
  get timer() { try { return localStorage.getItem("ucat.timer") === "1"; } catch { return false; } },
  set timer(v) { try { localStorage.setItem("ucat.timer", v ? "1" : "0"); } catch {} },
};
const META = {
  VR: { name: "Verbal Reasoning", short: "Verbal" },
  DM: { name: "Decision Making", short: "Decisions" },
  QR: { name: "Quantitative Reasoning", short: "Numbers" },
  SJ: { name: "Situational Judgement", short: "Judgement" },
  MIX: { name: "Mixed practice", short: "Mixed" },
  REVIEW: { name: "Revisit mistakes", short: "Revisit" },
};
const LEVEL_NAMES = ["", "Foundation", "Building", "Developing", "Advanced", "UCAT standard"];
const SKILL = { "true-false-cant-tell": "True / False / Can't tell", "speed-distance-time": "Speed, distance, time", "data-reading": "Reading data" };
const nice = (s) => SKILL[s] || String(s).replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const paras = (t) => esc(t).split(/\n\n+/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
const fmt = (n) => (n % 1 ? n.toFixed(1) : String(n));
let ME = null;

async function api(path, body) {
  const res = await fetch(`/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(store.token ? { authorization: `Bearer ${store.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "login") { store.token = null; renderPin(data.error); throw new Error("signed-out"); }
  if (!res.ok) throw new Error(data.error || "Couldn't connect. Check your internet and try again.");
  return data;
}

function toast(msg) {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div");
  el.className = "toast glass";
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 3500);
}

function nav(active) {
  document.querySelector(".nav")?.remove();
  document.body.classList.remove("no-nav");
  const el = document.createElement("nav");
  el.className = "nav glass";
  el.innerHTML = `
    <button data-n="home" class="${active === "home" ? "on" : ""}" aria-label="Home">${icon("home", 24)}</button>
    <button data-n="review" aria-label="Revisit mistakes">${icon("revisit", 24)}</button>
    <button data-n="mix" class="center" aria-label="Start mixed practice"><span>${icon("play", 26)}</span></button>
    <button data-n="timer" class="${store.timer ? "on" : ""}" aria-label="Show timer" aria-pressed="${store.timer}">${icon("clock", 24)}</button>
    <button data-n="out" aria-label="Sign out">${icon("out", 24)}</button>`;
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const n = b.dataset.n;
    if (n === "home") renderHome();
    if (n === "review") startSession("REVIEW");
    if (n === "mix") startSession("MIX");
    if (n === "timer") { store.timer = !store.timer; b.classList.toggle("on", store.timer); toast(store.timer ? "Timer on: you'll see your pace" : "Timer off"); }
    if (n === "out" && confirm(`Sign out ${ME?.name ? ME.name + " " : ""}on this device? Another profile can then sign in with their own PIN.`)) { store.token = null; renderPin(); }
  });
  document.body.append(el);
}
const noNav = () => { document.querySelector(".nav")?.remove(); document.body.classList.add("no-nav"); };

// ---------------- PIN ----------------
function renderPin(message = "") {
  noNav();
  ME = null; // never show the previous profile's data after signing out
  let pin = "";
  $app.innerHTML = `
    <section class="pin-wrap"><div class="pin-card glass">
      <div class="avatar">${icon("lock", 36, 2.2)}</div>
      <div class="eyebrow">UCAT Prep</div>
      <h1 style="margin-top:4px">Enter your PIN</h1>
      <p class="muted" style="font-size:14px;margin-top:4px">You only need to do this once on this device.</p>
      <div class="dots">${"<i class='dot'></i>".repeat(6)}</div>
      <div class="pin-err">${esc(message === "Please sign in" ? "" : message)}</div>
      <div class="pad">
        ${[1,2,3,4,5,6,7,8,9].map((n) => `<button data-n="${n}">${n}</button>`).join("")}
        <span></span><button data-n="0">0</button><button class="ghost" data-del>Delete</button>
      </div>
    </div></section>`;
  const dots = [...$app.querySelectorAll(".dot")];
  const err = $app.querySelector(".pin-err");
  const draw = () => dots.forEach((d, i) => d.classList.toggle("on", i < pin.length));
  $app.querySelector(".pad").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-del")) pin = pin.slice(0, -1);
    else if (pin.length < 6) pin += b.dataset.n;
    draw();
    if (pin.length === 6) {
      try {
        const r = await api("login", { pin });
        store.token = r.token;
        renderHome();
      } catch (ex) {
        err.textContent = ex.message;
        $app.querySelector(".dots").classList.add("shake");
        setTimeout(() => { pin = ""; draw(); $app.querySelector(".dots")?.classList.remove("shake"); }, 400);
      }
    }
  });
}

// ---------------- Home ----------------
async function renderHome() {
  nav("home");
  if (!ME) $app.innerHTML = `<div class="loading">Loading…</div>`;
  try { ME = await api("me"); } catch (e) { if (e.message !== "signed-out") $app.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }
  const me = ME;
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const avg = me.subtests.reduce((a, s) => a + s.level, 0) / me.subtests.length;
  const overall = LEVEL_NAMES[Math.round(avg)];

  $app.innerHTML = `
    <div class="topline">
      <span class="pill glass"><span class="dotic" style="background:var(--grad)">${icon("gem", 15, 2.2)}</span>${me.points.toLocaleString("en-AU")}</span>
      <span class="pill glass"><span class="dotic" style="background:var(--QR-g)">${icon("flame", 15, 2.2)}</span>${me.streak} day${me.streak === 1 ? "" : "s"}</span>
    </div>
    <div class="home">
      <div class="col">
        <section class="profile glass">
          <div class="avatar">${esc((me.name || "?")[0].toUpperCase())}</div>
          <div class="wash">
            <div class="eyebrow">${greet}</div>
            <h1 style="margin-top:2px">${esc(me.name)}</h1>
            <p class="sub">${me.isTest ? `<span class="testbadge">Test profile</span> ` : ""}UCAT prep · ${me.sessionsDone} session${me.sessionsDone === 1 ? "" : "s"} completed</p>
            <div class="mini">
              <div><span class="icon-sq g-VR">${icon("calendar", 20)}</span><div><b>${me.sessionsThisWeek} this week</b><span>sessions</span></div></div>
              <div><span class="icon-sq g-DM">${icon("target", 20)}</span><div><b>${me.toReview} to revisit</b><span>questions</span></div></div>
            </div>
          </div>
        </section>

        <section class="board">
          <i class="deco" style="width:10px;height:56px;left:20px;top:70px"></i>
          <i class="deco" style="width:60px;height:10px;right:-10px;top:150px"></i>
          <header><h2>Practice</h2><p>15 questions, matched to your level</p></header>
          <div class="hero">
            ${trophy(150)}
            <span class="pill"><span class="dotic">${icon("gem", 14, 2.2)}</span>${me.points.toLocaleString("en-AU")}</span>
          </div>
          <div class="tray">
            <div class="notch"><span>${icon("trophy", 22)}</span></div>
            <div class="areas">
              ${me.subtests.map((s) => `
                <button class="area" data-s="${s.key}">
                  <span class="icon-sq g-${s.key}">${icon(s.key, 28, 2)}</span>
                  <b>${META[s.key].short}</b><small>Level ${s.level}</small>
                </button>`).join("")}
            </div>
            <div class="cta"><button class="btn" data-s="MIX">${icon("play", 18)} Mixed practice</button></div>
          </div>
        </section>


      </div>

      <div class="col">


        <section class="score">
          <div class="row">
            <div><h2>Your levels</h2><p class="meta">Overall: ${overall}</p></div>
            <span class="lv">Level ${fmt(Math.round(avg * 10) / 10)} <i>${icon("trophy", 13, 2.4)}</i></span>
          </div>
          <div class="lvrows">
            ${me.subtests.map((s) => `<div class="lvrow"><span>${META[s.key].short}</span><span class="track"><i style="width:${s.level * 20}%"></i></span><span>L${s.level}</span></div>`).join("")}
          </div>
        </section>

        <section class="list glass">
          <h2>Quick picks</h2>
          <button class="row-card" data-s="REVIEW">
            <span class="icon-sq g-violet">${icon("revisit", 22)}</span>
            <div><b>Revisit mistakes</b><span>${me.toReview ? `${me.toReview} question${me.toReview === 1 ? "" : "s"} to try again` : "Nothing to revisit yet"}</span></div>
            <span class="go">›</span>
          </button>
          ${me.subtests.slice().sort((a, b) => a.level - b.level).slice(0, 2).map((s) => `
            <button class="row-card" data-s="${s.key}">
              <span class="icon-sq g-${s.key}">${icon(s.key, 22)}</span>
              <div><b>${META[s.key].name}</b><span>Level ${s.level} · ${LEVEL_NAMES[s.level]}. Good one to build up</span></div>
              <span class="go">›</span>
            </button>`).join("")}
        </section>
      </div>
    </div>`;
  $app.querySelectorAll("[data-s]").forEach((b) => b.addEventListener("click", () => startSession(b.dataset.s)));
}

// ---------------- Session ----------------
let S = null;

async function startSession(subtest) {
  noNav();
  $app.innerHTML = `<div class="loading">Picking your questions…</div>`;
  try {
    const r = await api("session/start", { subtest });
    S = { ...r, i: 0, levelChanges: [] };
    renderQuestion();
  } catch (e) { if (e.message !== "signed-out") { await renderHome(); toast(e.message); } }
}

function stimulusHtml(stim, collapsed) {
  if (!stim) return "";
  const table = stim.table
    ? `<table><thead><tr>${stim.table.headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${stim.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
    : "";
  const long = (stim.text || "").length > 420;
  return `<aside class="stim glass ${collapsed && long ? "collapsed" : ""}">
    <h3>${esc(stim.title)}</h3><div class="stim-body">${paras(stim.text)}${table}</div>
    ${long ? `<button class="stim-toggle">${collapsed ? "Show full passage" : "Show less"}</button>` : ""}
  </aside>`;
}

function renderQuestion() {
  const q = S.questions[S.i];
  const stim = q.stimulus ? S.stimuli[q.stimulus] : null;
  const total = S.questions.length;
  const samePassage = S.i > 0 && q.stimulus && S.questions[S.i - 1].stimulus === q.stimulus;
  let chosen = null, answered = false, tick;
  const t0 = Date.now();

  $app.innerHTML = `
    <div class="topbar glass">
      <button class="x" aria-label="Stop session">${icon("x", 18, 2.4)}</button>
      <div class="progress"><div style="width:${(S.i / total) * 100}%"></div></div>
      ${store.timer ? `<span class="timer">${icon("clock", 14)}<span>0:00</span></span>` : ""}
      <span class="count">${S.i + 1}/${total}</span>
    </div>
    <div class="qlayout ${stim ? "has-stim" : ""}">
      ${stimulusHtml(stim, samePassage)}
      <section class="qcard glass">
        <span class="tag"><span class="icon-sq g-${q.subtest}">${icon(q.subtest, 15, 2.2)}</span>${esc(META[q.subtest].name)} · Level ${q.level}</span>
        <div class="prompt">${esc(q.prompt)}</div>
        <div class="opts">${q.options.map((o, i) => `<button class="opt" data-i="${i}"><span class="k">${String.fromCharCode(65 + i)}</span><span>${esc(o)}</span></button>`).join("")}</div>
        <div class="fb"></div>
        <div class="actions"><button class="btn" disabled data-go>Check answer</button></div>
      </section>
    </div>`;
  window.scrollTo(0, 0);

  const go = $app.querySelector("[data-go]");
  const opts = [...$app.querySelectorAll(".opt")];
  if (store.timer) {
    const el = $app.querySelector(".timer span");
    tick = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 1000);
  }
  $app.querySelector(".stim-toggle")?.addEventListener("click", (e) => {
    const box = e.target.closest(".stim");
    box.classList.toggle("collapsed");
    e.target.textContent = box.classList.contains("collapsed") ? "Show full passage" : "Show less";
  });
  $app.querySelector(".x").addEventListener("click", () => {
    if (confirm("Stop this session? Your answers so far are saved.")) { clearInterval(tick); finish(); }
  });
  opts.forEach((b) => b.addEventListener("click", () => {
    if (answered) return;
    chosen = +b.dataset.i;
    opts.forEach((o) => o.classList.toggle("sel", o === b));
    go.disabled = false;
  }));

  go.addEventListener("click", async () => {
    if (answered) { S.i++; return S.i < total ? renderQuestion() : finish(); }
    if (chosen === null) return;
    go.disabled = true;
    clearInterval(tick);
    try {
      const r = await api("session/answer", { sessionId: S.sessionId, questionId: q.id, chosen, ms: Date.now() - t0 });
      answered = true;
      if (r.levelChange) S.levelChanges.push({ subtest: q.subtest, ...r.levelChange });
      opts.forEach((o, i) => {
        o.disabled = true;
        o.classList.remove("sel");
        if (i === r.answer) o.classList.add("right");
        else if (i === chosen) o.classList.add(r.close ? "near" : "wrong");
      });
      const kind = r.correct ? "good" : r.close ? "close" : "bad";
      const title = r.correct ? `${icon("check", 20, 2.6)} Correct!` : r.close ? "So close: one step away" : `Not quite. The answer is ${String.fromCharCode(65 + r.answer)}`;
      const lv = r.levelChange
        ? `<div class="levelup"><i>${icon("trophy", 13, 2.4)}</i>${r.levelChange.to > r.levelChange.from ? "Level up!" : "Level adjusted:"} ${META[q.subtest].short} is now Level ${r.levelChange.to}</div>`
        : "";
      $app.querySelector(".fb").innerHTML = `<div class="feedback ${kind}"><h3>${title}</h3><p>${esc(r.explanation)}</p>${r.trap && !r.correct ? `<p class="trap"><b>Watch out:</b> ${esc(r.trap)}</p>` : ""}${lv}</div>`;
      go.textContent = S.i + 1 < total ? "Next question" : "See results";
      go.disabled = false;
      $app.querySelector(".fb").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (e) { go.disabled = false; if (e.message !== "signed-out") toast(e.message); }
  });
}

async function finish() {
  noNav();
  $app.innerHTML = `<div class="loading">Adding up…</div>`;
  let r;
  try { r = await api("session/finish", { sessionId: S.sessionId }); } catch (e) { if (e.message !== "signed-out") { renderHome(); toast(e.message); } return; }
  const pct = r.answered ? Math.round((r.score / r.answered) * 100) : 0;
  const C = 2 * Math.PI * 64;
  const head = !r.answered ? "See you soon!" : pct >= 80 ? "Congratulations!" : pct >= 60 ? "Great session!" : pct >= 40 ? "Good effort!" : "Keep going!";
  const sub = !r.answered ? "No answers this time." : pct >= 80 ? "You smashed it." : pct >= 60 ? "Solid work. Check the ones you missed." : pct >= 40 ? "The explanations are where the learning happens." : "Tough set. That's how you get better.";
  const skills = Object.entries(r.bySkill).sort((a, b) => a[1].right / a[1].total - b[1].right / b[1].total);
  $app.innerHTML = `
    <section class="summary">
      <div class="congrats">
        <i class="deco" style="width:10px;height:60px;left:18px;top:30px"></i>
        <i class="deco" style="width:54px;height:10px;right:-8px;top:120px"></i>
        <svg class="rays" width="44" height="26" viewBox="0 0 44 26" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"><path d="M22 3v14M8 8l6 10M36 8l-6 10"/></svg>
        <h1>${head}</h1>
        <p>${sub}</p>
        <div class="ring">
          <svg width="150" height="150"><circle cx="75" cy="75" r="64" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="12"/>
          <circle cx="75" cy="75" r="64" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct / 100)}"/></svg>
          <div class="num"><b>${fmt(r.score)}</b><span>out of ${r.answered}</span></div>
        </div>
      </div>
      ${S.levelChanges.map((c) => `<div class="card glass hl">${icon("trophy", 20)} ${esc(META[c.subtest].name)}: Level ${c.from} → ${c.to}</div>`).join("")}
      ${skills.length ? `<div class="card glass"><div class="eyebrow" style="margin-bottom:6px">By skill</div>${skills.map(([k, v]) => `<div class="skillrow"><span>${esc(nice(k))}</span><span class="track" style="background:rgba(124,58,237,.1)"><i style="width:${(v.right / v.total) * 100}%"></i></span><b>${fmt(v.right)}/${v.total}</b></div>`).join("")}</div>` : ""}
      ${r.missed.length ? `<div class="card glass"><div class="eyebrow" style="margin-bottom:4px">These will come back for review</div><ul class="missed">${r.missed.slice(0, 6).map((m) => `<li>${esc((m.prompt || "").split("\n").filter(Boolean).pop().slice(0, 90))}</li>`).join("")}</ul></div>` : ""}
      <div class="center-actions">
        <button class="btn ghost" data-home>${icon("home", 18)} Home</button>
        <button class="btn" data-again>${icon("play", 18)} Another session</button>
      </div>
    </section>`;
  const again = S.subtest;
  $app.querySelector("[data-home]").addEventListener("click", renderHome);
  $app.querySelector("[data-again]").addEventListener("click", () => startSession(again));
}

// ---------------- Boot ----------------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
store.token ? renderHome() : renderPin();
