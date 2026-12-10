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
const EXAM_PACE = { VR: 30, DM: 63, QR: 43, SJ: 23 };
const LEVEL_NAMES = ["", "Foundation", "Building", "Developing", "Advanced", "UCAT standard"];
const SKILL = { "true-false-cant-tell": "True / False / Can't tell", "speed-distance-time": "Speed, distance, time", "data-reading": "Reading data" };
const STATE = { mastered: "Mastered", close: "Nearly there", learning: "Learning", new: "Not started" };
const nice = (s) => SKILL[s] || String(s).replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const paras = (t) => esc(t).split(/\n\n+/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
const fmt = (n) => (n % 1 ? n.toFixed(1) : String(n));
const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;
const applyTheme = (t) => { document.documentElement.dataset.theme = t && t !== "lavender" ? t : ""; };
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
  const b = (n, ic, label) => `<button data-n="${n}" class="${active === n ? "on" : ""}" aria-label="${label}">${icon(ic, 24)}</button>`;
  el.innerHTML = `${b("home", "home", "Home")}${b("awards", "trophy", "Awards")}
    <button data-n="mix" class="center" aria-label="Start mixed practice"><span>${icon("play", 26)}</span></button>
    ${b("skills", "chart", "Skill map")}${b("me", "SJ", "Profile and settings")}`;
  el.addEventListener("click", (e) => {
    const n = e.target.closest("button")?.dataset.n;
    if (n === "home") renderHome();
    if (n === "awards") renderAwards();
    if (n === "mix") startSession("MIX");
    if (n === "skills") renderSkills();
    if (n === "me") renderMe();
  });
  document.body.append(el);
}
const noNav = () => { document.querySelector(".nav")?.remove(); document.body.classList.add("no-nav"); };

// ---------------- PIN ----------------
function renderPin(message = "") {
  noNav();
  ME = null; // never show the previous profile's data after signing out
  applyTheme(null);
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
function goalRing(done, goal, size = 44) {
  const r = size / 2 - 5, C = 2 * Math.PI * r, p = Math.min(1, done / goal);
  return `<span class="ringnum"><svg width="${size}" height="${size}"><defs><linearGradient id="gg"><stop offset="0" stop-color="#8B7CF6"/><stop offset="1" stop-color="#E879F9"/></linearGradient></defs>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(124,58,237,.14)" stroke-width="6"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#gg)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p)}"/></svg><b>${Math.min(done, goal)}/${goal}</b></span>`;
}

async function renderHome() {
  nav("home");
  if (!ME) $app.innerHTML = `<div class="loading">Loading…</div>`;
  try { ME = await api("me"); } catch (e) { if (e.message !== "signed-out") $app.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }
  const me = ME;
  applyTheme(me.theme);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const avg = me.subtests.reduce((a, s) => a + s.level, 0) / me.subtests.length;
  const overall = LEVEL_NAMES[Math.round(avg)];
  const goalMet = me.weekly.done >= me.weekly.goal;

  $app.innerHTML = `
    <div class="topline">
      <span class="pill glass"><span class="dotic" style="background:var(--grad)">${icon("gem", 15, 2.2)}</span>${me.points.toLocaleString("en-AU")}</span>
      <span class="pill glass" title="Streak savers left this month: ${me.saversLeft}"><span class="dotic" style="background:var(--QR-g)">${icon("flame", 15, 2.2)}</span>${me.streak} day${me.streak === 1 ? "" : "s"}<span class="savers">${[0, 1].map((i) => `<i class="${i < me.saversLeft ? "on" : ""}"></i>`).join("")}</span></span>
    </div>
    <div class="home">
      <div class="col">
        <section class="profile glass">
          <div class="avatar">${esc((me.name || "?")[0].toUpperCase())}</div>
          <div class="wash">
            <div class="eyebrow">${greet}</div>
            <h1 style="margin-top:2px">${esc(me.name)}</h1>
            <p class="sub">${me.isTest ? `<span class="testbadge">Test profile</span> ` : ""}${me.sessionsDone} full session${me.sessionsDone === 1 ? "" : "s"} · ${me.badgesEarned} badge${me.badgesEarned === 1 ? "" : "s"}</p>
            <div class="mini">
              <div class="goal">${goalRing(me.weekly.done, me.weekly.goal)}<div><b>${goalMet ? "Goal met!" : "Weekly goal"}</b><span>${goalMet ? "Great week" : `${me.weekly.goal - me.weekly.done} more this week`}</span></div></div>
              <div><span class="icon-sq g-DM">${icon("target", 20)}</span><div><b>${me.toReview} to revisit</b><span>questions</span></div></div>
            </div>
          </div>
        </section>

        <button class="daily ${me.dailyDoneToday ? "done" : ""}" data-daily>
          <span class="icon-sq g-QR">${icon(me.dailyDoneToday ? "check" : "flame", 22)}</span>
          <div><b>Daily challenge</b><span>${me.dailyDoneToday ? "Done for today. See you tomorrow!" : "5 quick questions · +50 bonus points"}</span></div>
          <span class="go">${me.dailyDoneToday ? "Done ✓" : "Start"}</span>
        </button>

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
          <button class="row-card" data-exam>
            <span class="icon-sq g-SJ">${icon("clock", 22)}</span>
            <div><b>Exam mode</b><span>Timed, at real UCAT pace. Answers at the end</span></div>
            <span class="go">›</span>
          </button>
          ${me.nextTheme ? `<div class="row-card" style="box-shadow:none">
            <span class="icon-sq g-QR">${icon("gem", 22)}</span>
            <div><b>Next theme: ${esc(me.nextTheme.name)}</b><span>${(me.nextTheme.points - me.points).toLocaleString("en-AU")} more points to unlock</span></div>
          </div>` : ""}
        </section>
      </div>
    </div>`;
  $app.querySelectorAll("[data-s]").forEach((b) => b.addEventListener("click", () => startSession(b.dataset.s)));
  $app.querySelector("[data-daily]").addEventListener("click", () => (me.dailyDoneToday ? toast("Already done today. Come back tomorrow!") : startSession("MIX", "daily")));
  $app.querySelector("[data-exam]").addEventListener("click", renderExamPicker);
}

// ---------------- Awards ----------------
async function renderAwards() {
  nav("awards");
  $app.innerHTML = `<div class="loading">Loading awards…</div>`;
  let a;
  try { a = await api("awards"); } catch (e) { if (e.message !== "signed-out") toast(e.message); return; }
  const b = a.bests, earned = a.badges.filter((x) => x.earned).length;
  $app.innerHTML = `
    <div class="page-head"><span class="icon-sq g-violet">${icon("trophy", 22)}</span><div><div class="eyebrow">Awards</div><h1>${earned} of ${a.badges.length} badges</h1></div></div>
    <section class="bests">
      <div class="best glass"><b>${b.bestStreak}</b><span>Longest streak (days)</span></div>
      <div class="best glass"><b>${b.bestScore == null ? "–" : b.bestScore + "%"}</b><span>Best session score</span></div>
      <div class="best glass"><b>${b.fullSessions}</b><span>Full sessions</span></div>
      <div class="best glass"><b>${b.answered.toLocaleString("en-AU")}</b><span>Questions answered</span></div>
      <div class="best glass"><b>${b.dailyDone}</b><span>Daily challenges</span></div>
      <div class="best glass"><b>${b.weeksGoalMet}</b><span>Weekly goals hit</span></div>
    </section>
    <section class="badges">
      ${a.badges.map((x) => `<div class="badge-card glass ${x.earned ? "" : "locked"}">
        <span class="medal">${icon(x.earned ? x.icon : "lock", 26, 2.2)}</span>
        <b>${esc(x.name)}</b><small>${esc(x.desc)}</small>
        ${x.earned ? `<small style="color:var(--violet);font-weight:700">${new Date(x.at).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}</small>` : ""}
      </div>`).join("")}
    </section>`;
}

// ---------------- Skill map ----------------
async function renderSkills() {
  nav("skills");
  $app.innerHTML = `<div class="loading">Loading skill map…</div>`;
  let a;
  try { a = await api("awards"); } catch (e) { if (e.message !== "signed-out") toast(e.message); return; }
  const all = a.skills.flatMap((g) => g.skills), mastered = all.filter((s) => s.state === "mastered").length;
  $app.innerHTML = `
    <div class="page-head"><span class="icon-sq g-VR">${icon("chart", 22)}</span><div><div class="eyebrow">Skill map</div><h1>${mastered} of ${all.length} skills mastered</h1></div></div>
    <div class="legend"><span class="state mastered">Mastered: 80%+ over 6+ answers</span><span class="state close">Nearly there: 60%+</span><span class="state learning">Learning</span><span class="state new">Not started</span></div>
    ${a.skills.map((g) => `<section class="skillgroup glass">
      <h2><span class="icon-sq g-${g.subtest}" style="width:34px;height:34px;border-radius:11px">${icon(g.subtest, 17)}</span>${META[g.subtest].name}</h2>
      ${g.skills.map((s) => `<div class="sk"><b>${esc(nice(s.skill))}</b><span class="state ${s.state}">${STATE[s.state]}${s.accuracy != null ? ` · ${s.accuracy}%` : ""}</span>
        <span class="track"><i style="width:${s.accuracy || 0}%"></i></span></div>`).join("")}
    </section>`).join("")}
    <p class="examnote">Based on your last 10 answers for each skill.</p>`;
}

// ---------------- Profile & settings ----------------
async function renderMe() {
  nav("me");
  $app.innerHTML = `<div class="loading">Loading…</div>`;
  let a;
  try { a = await api("awards"); } catch (e) { if (e.message !== "signed-out") toast(e.message); return; }
  const swatch = { lavender: "linear-gradient(135deg,#8B7CF6,#E879F9)", ocean: "linear-gradient(135deg,#38BDF8,#6366F1)", sunset: "linear-gradient(135deg,#FB923C,#DB2777)", mint: "linear-gradient(135deg,#34D399,#0D9488)", galaxy: "linear-gradient(135deg,#4C1D95,#DB2777)" };
  $app.innerHTML = `
    <div class="page-head"><div class="avatar" style="width:58px;height:58px;font-size:26px;border-width:4px">${esc((ME?.name || "?")[0])}</div><div><div class="eyebrow">Profile</div><h1>${esc(ME?.name || "")}</h1></div></div>
    <section class="list glass">
      <h2>Themes</h2>
      <p class="muted" style="font-size:13.5px;margin:-6px 0 12px">Unlock new colours as your points grow. You have ${a.bests.points.toLocaleString("en-AU")} points.</p>
      <div class="themes">${a.themes.map((t) => `<button class="theme ${t.id === a.theme ? "on" : ""}" data-theme="${t.id}" ${t.unlocked ? "" : "disabled"}>
        <div class="sw" style="background:${swatch[t.id]}"></div><b>${esc(t.name)}</b><small>${t.unlocked ? (t.id === a.theme ? "In use" : "Tap to use") : `${t.points.toLocaleString("en-AU")} points`}</small></button>`).join("")}</div>
    </section>
    <section class="list glass" style="margin-top:16px">
      <h2>Settings</h2>
      <div class="setrow">Show timer in practice<button class="switch ${store.timer ? "on" : ""}" data-timer aria-label="Show timer"></button></div>
      <div class="setrow">Sign out on this device<button class="btn ghost" data-out style="min-width:0;padding:10px 18px">${icon("out", 16)} Sign out</button></div>
    </section>`;
  $app.querySelectorAll("button[data-theme]").forEach((b) => b.addEventListener("click", async () => {
    try { await api("awards", { theme: b.dataset.theme }); applyTheme(b.dataset.theme); if (ME) ME.theme = b.dataset.theme; renderMe(); } catch (e) { if (e.message !== "signed-out") toast(e.message); }
  }));
  $app.querySelector("[data-timer]").addEventListener("click", (e) => { store.timer = !store.timer; e.currentTarget.classList.toggle("on", store.timer); });
  $app.querySelector("[data-out]").addEventListener("click", () => {
    if (confirm(`Sign out ${ME?.name ? ME.name + " " : ""}on this device? Another profile can then sign in with their own PIN.`)) { store.token = null; renderPin(); }
  });
}

// ---------------- Exam mode ----------------
function renderExamPicker() {
  nav("home");
  const lv = Object.fromEntries((ME?.subtests || []).map((s) => [s.key, s.level]));
  $app.innerHTML = `
    <div class="page-head"><span class="icon-sq g-SJ">${icon("clock", 22)}</span><div><div class="eyebrow">Exam mode</div><h1>Practise under real timing</h1></div></div>
    <section class="list glass">
      <p style="font-size:15px">15 questions from one area, at the real UCAT pace. There's no feedback until the end, just like the real test. Then you'll see every answer with its explanation. If time runs out, the set ends.</p>
      <div class="exam-areas">${["VR", "DM", "QR", "SJ"].map((k) => `<button class="exam-area glass" data-x="${k}">
        <span class="icon-sq g-${k}">${icon(k, 22)}</span><b>${META[k].name}</b><span>${mmss(EXAM_PACE[k] * 15)} for 15 · ${EXAM_PACE[k]}s each · Level ${lv[k] || ""}</span></button>`).join("")}</div>
      <p class="examnote">Tip: exam mode is hardest. Most students start using it from Year 11.</p>
    </section>`;
  $app.querySelectorAll("[data-x]").forEach((b) => b.addEventListener("click", () => startSession(b.dataset.x, "exam")));
}

// ---------------- Session ----------------
let S = null;

async function startSession(subtest, mode = "practice") {
  noNav();
  $app.innerHTML = `<div class="loading">Picking your questions…</div>`;
  try {
    const r = await api("session/start", { subtest, mode });
    S = { ...r, i: 0, levelChanges: [], deadline: r.timeLimit ? Date.now() + r.timeLimit * 1000 : null, ended: false };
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
  const exam = S.mode === "exam";
  const stim = q.stimulus ? S.stimuli[q.stimulus] : null;
  const total = S.questions.length;
  const samePassage = S.i > 0 && q.stimulus && S.questions[S.i - 1].stimulus === q.stimulus;
  let chosen = null, answered = false, tick;
  const t0 = Date.now();
  const showClock = exam || store.timer;
  const label = S.mode === "daily" ? "Daily challenge" : exam ? "Exam mode" : null;

  $app.innerHTML = `
    <div class="topbar glass">
      <button class="x" aria-label="Stop session">${icon("x", 18, 2.4)}</button>
      <div class="progress"><div style="width:${(S.i / total) * 100}%"></div></div>
      ${showClock ? `<span class="timer">${icon("clock", 14)}<span>${exam ? mmss(Math.round((S.deadline - Date.now()) / 1000)) : "0:00"}</span></span>` : ""}
      <span class="count">${S.i + 1}/${total}</span>
    </div>
    <div class="qlayout ${stim ? "has-stim" : ""}">
      ${stimulusHtml(stim, samePassage)}
      <section class="qcard glass">
        <span class="tag"><span class="icon-sq g-${q.subtest}">${icon(q.subtest, 15, 2.2)}</span>${label ? `${label} · ` : ""}${esc(META[q.subtest].name)} · Level ${q.level}</span>
        <div class="prompt">${esc(q.prompt)}</div>
        <div class="opts">${q.options.map((o, i) => `<button class="opt" data-i="${i}"><span class="k">${String.fromCharCode(65 + i)}</span><span>${esc(o)}</span></button>`).join("")}</div>
        <div class="fb"></div>
        <div class="actions"><button class="btn" disabled data-go>${exam ? (S.i + 1 < total ? "Next" : "Finish") : "Check answer"}</button></div>
      </section>
    </div>`;
  window.scrollTo(0, 0);

  const go = $app.querySelector("[data-go]");
  const opts = [...$app.querySelectorAll(".opt")];
  if (showClock) {
    const el = $app.querySelector(".timer span"), box = $app.querySelector(".timer");
    tick = setInterval(() => {
      if (exam) {
        const left = Math.round((S.deadline - Date.now()) / 1000);
        el.textContent = mmss(left);
        box.classList.toggle("low", left <= 60);
        if (left <= 0) { clearInterval(tick); if (!S.ended) { S.ended = true; toast("Time's up!"); finish(); } }
      } else { el.textContent = mmss(Math.floor((Date.now() - t0) / 1000)); }
    }, 500);
  }
  $app.querySelector(".stim-toggle")?.addEventListener("click", (e) => {
    const box = e.target.closest(".stim");
    box.classList.toggle("collapsed");
    e.target.textContent = box.classList.contains("collapsed") ? "Show full passage" : "Show less";
  });
  $app.querySelector(".x").addEventListener("click", () => {
    if (confirm("Stop this session? Your answers so far are saved.")) { clearInterval(tick); S.ended = true; finish(); }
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
    try {
      const r = await api("session/answer", { sessionId: S.sessionId, questionId: q.id, chosen, ms: Date.now() - t0 });
      if (r.levelChange) S.levelChanges.push({ subtest: q.subtest, ...r.levelChange });
      if (exam) { // no feedback until the end
        clearInterval(tick);
        if (S.ended) return;
        S.i++;
        if (S.i < total) return renderQuestion();
        S.ended = true;
        return finish();
      }
      clearInterval(tick);
      answered = true;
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

function celebrate(badges) {
  if (!badges.length) return;
  const conf = document.createElement("div");
  conf.className = "confetti";
  const cols = ["#8B7CF6", "#E879F9", "#22D3EE", "#FBBF24", "#34D399"];
  conf.innerHTML = Array.from({ length: 70 }, (_, i) =>
    `<i style="left:${Math.random() * 100}%;background:${cols[i % 5]};--dx:${(Math.random() - 0.5) * 200}px;--r:${Math.random() * 720}deg;animation-duration:${2 + Math.random() * 2}s;animation-delay:${Math.random() * 0.6}s"></i>`).join("");
  document.body.append(conf);
  setTimeout(() => conf.remove(), 5000);
  let i = 0;
  const show = () => {
    const b = badges[i];
    const el = document.createElement("div");
    el.className = "celebrate";
    el.innerHTML = `<div class="card glass"><div class="medal">${icon(b.icon, 42, 2)}</div><div class="eyebrow">New badge${badges.length > 1 ? ` · ${i + 1} of ${badges.length}` : ""}</div>
      <h1 style="margin:4px 0 6px">${esc(b.name)}</h1><p class="muted">${esc(b.desc)}</p><button class="btn" style="margin-top:18px">${i + 1 < badges.length ? "Next" : "Awesome!"}</button></div>`;
    el.querySelector("button").addEventListener("click", () => { el.remove(); i++; if (i < badges.length) show(); });
    document.body.append(el);
  };
  show();
}

async function finish() {
  noNav();
  $app.innerHTML = `<div class="loading">Adding up…</div>`;
  let r;
  try { r = await api("session/finish", { sessionId: S.sessionId }); } catch (e) { if (e.message !== "signed-out") { renderHome(); toast(e.message); } return; }
  const pct = r.answered ? Math.round((r.score / r.answered) * 100) : 0;
  const C = 2 * Math.PI * 64;
  const head = !r.answered ? "See you soon!" : pct >= 80 ? "Congratulations!" : pct >= 60 ? "Great session!" : pct >= 40 ? "Good effort!" : "Keep going!";
  const sub = r.mode === "exam" ? `Exam mode · ${r.answered} of ${r.total} answered` : !r.answered ? "No answers this time." : pct >= 80 ? "You smashed it." : pct >= 60 ? "Solid work. Check the ones you missed." : pct >= 40 ? "The explanations are where the learning happens." : "Tough set. That's how you get better.";
  const skills = Object.entries(r.bySkill).sort((a, b) => a[1].right / a[1].total - b[1].right / b[1].total);
  const L = (i) => (i == null ? "–" : String.fromCharCode(65 + i));
  const progress = `<div class="card glass" style="display:flex;gap:14px;align-items:center;justify-content:space-around;flex-wrap:wrap">
      <div class="goal">${goalRing(r.weekly.done, r.weekly.goal)}<div><b>${r.weekly.done >= r.weekly.goal ? "Weekly goal met!" : "Weekly goal"}</b><span class="muted" style="font-size:12.5px;display:block">${r.fullSession ? "This session counted" : r.mode === "daily" ? "Daily challenges add bonus points" : "Finish every question to count"}</span></div></div>
      <div class="goal"><span class="icon-sq g-QR">${icon("flame", 20)}</span><div><b>${r.streak}-day streak</b><span class="muted" style="font-size:12.5px;display:block">Best: ${r.bestStreak}</span></div></div>
      ${r.bonus ? `<div class="goal"><span class="icon-sq g-violet">${icon("gem", 20)}</span><div><b>+${r.bonus} bonus</b><span class="muted" style="font-size:12.5px;display:block">Daily challenge</span></div></div>` : ""}
    </div>`;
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
          <div class="num"><b>${fmt(r.score)}</b><span>out of ${r.mode === "exam" ? r.total : r.answered}</span></div>
        </div>
      </div>
      ${progress}
      ${S.levelChanges.map((c) => `<div class="card glass hl">${icon("trophy", 20)} ${esc(META[c.subtest].name)}: Level ${c.from} → ${c.to}</div>`).join("")}
      ${skills.length ? `<div class="card glass"><div class="eyebrow" style="margin-bottom:6px">By skill</div>${skills.map(([k, v]) => `<div class="skillrow"><span>${esc(nice(k))}</span><span class="track" style="background:rgba(124,58,237,.1)"><i style="width:${(v.right / v.total) * 100}%"></i></span><b>${fmt(v.right)}/${v.total}</b></div>`).join("")}</div>` : ""}
      ${r.review ? `<div class="eyebrow" style="margin-top:4px">Review your answers</div>${r.review.map((q, i) => `
        <div class="rv glass card">
          <div class="q">${i + 1}. ${esc(q.prompt.split("\n").filter(Boolean).pop())}</div>
          <p>${q.correct ? `<b style="color:var(--good)">✓ Correct (${L(q.answer)})</b>` : q.chosen == null ? `<b style="color:var(--close)">Not answered</b> · Answer: <b>${L(q.answer)}. ${esc(q.options[q.answer])}</b>` : `<b style="color:var(--bad)">You chose ${L(q.chosen)}</b> · Answer: <b>${L(q.answer)}. ${esc(q.options[q.answer])}</b>`}</p>
          <p class="muted">${esc(q.explanation)}</p>
        </div>`).join("")}` : ""}
      ${!r.review && r.missed.length ? `<div class="card glass"><div class="eyebrow" style="margin-bottom:4px">These will come back for review</div><ul class="missed">${r.missed.slice(0, 6).map((m) => `<li>${esc((m.prompt || "").split("\n").filter(Boolean).pop().slice(0, 90))}</li>`).join("")}</ul></div>` : ""}
      <div class="center-actions">
        <button class="btn ghost" data-home>${icon("home", 18)} Home</button>
        ${r.mode === "daily" ? "" : `<button class="btn" data-again>${icon("play", 18)} Another session</button>`}
      </div>
    </section>`;
  const again = { s: S.subtest, m: S.mode === "review" ? "practice" : S.mode };
  $app.querySelector("[data-home]").addEventListener("click", renderHome);
  $app.querySelector("[data-again]")?.addEventListener("click", () => startSession(again.s, again.m));
  celebrate(r.newBadges || []);
}

// ---------------- Boot ----------------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
store.token ? renderHome() : renderPin();
