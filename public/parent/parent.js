// UCAT Prep – parent dashboard. Cloudflare Access handles sign-in before this page loads.
import { icon } from "/icons.js";

const $app = document.getElementById("app");
const $tip = document.getElementById("tip");
const NAMES = { VR: "Verbal Reasoning", DM: "Decision Making", QR: "Quantitative Reasoning", SJ: "Situational Judgement", MIX: "Mixed", REVIEW: "Revisit mistakes" };
const LEVELS = ["", "Foundation", "Building", "Developing", "Advanced", "UCAT standard"];
const SKILL = { "true-false-cant-tell": "True / False / Can't tell", "speed-distance-time": "Speed, distance, time", "data-reading": "Reading data" };
const nice = (s) => SKILL[s] || String(s || "").replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmtDate = (t) => new Date(t).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" });
const fmtTime = (t) => new Date(t).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const pct = (v) => (v == null ? "–" : `${v}%`);
const ago = (t) => { if (!t) return "No sessions yet"; const d = Math.floor((Date.now() - t) / 864e5); return d === 0 ? "Last: today" : d === 1 ? "Last: yesterday" : `Last: ${d} days ago`; };
const sq = (k, name, size = 20) => `<span class="icon-sq g-${k}">${icon(name || k, size)}</span>`;

let data, pinInfo = { pinSet: true }, filter = { subtest: "ALL", open: true };

// Parent sign-in (password mode). The token is kept on this device only.
const tok = {
  get() { try { return localStorage.getItem("ucat.parent"); } catch { return null; } },
  set(v) { try { v ? localStorage.setItem("ucat.parent", v) : localStorage.removeItem("ucat.parent"); } catch {} },
};
const authed = (url, opts = {}) => fetch(url, { ...opts, headers: { "content-type": "application/json", ...(tok.get() ? { authorization: `Bearer ${tok.get()}` } : {}), ...(opts.headers || {}) } });

async function load() {
  const [res, pinRes] = await Promise.all([authed("/api/parent/summary"), authed("/api/parent/pin")]);
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) { tok.set(null); return signIn(); }
  if (!res.ok) { $app.innerHTML = `<div class="error">${esc(body.error || "Couldn't load the dashboard.")}</div>`; return; }
  data = body;
  if (pinRes.ok) pinInfo = await pinRes.json();
  render();
}

async function signIn(message = "") {
  const st = await fetch("/api/parent/login").then((r) => r.json()).catch(() => ({ passwordSet: true }));
  const create = !st.passwordSet;
  $app.innerHTML = `
    <section class="pin-wrap"><form class="pin-card glass" autocomplete="on">
      <div class="avatar">${icon("lock", 36, 2.2)}</div>
      <div class="eyebrow">UCAT Prep · Parents</div>
      <h1 style="margin-top:4px">${create ? "Create a parent password" : "Parent sign-in"}</h1>
      <p class="muted" style="font-size:14px;margin:6px 0 18px">${create ? "This protects the progress page and lets you set Chloe's PIN. Use at least 8 characters, and share it only with her parents." : "Enter the parent password."}</p>
      <input type="text" name="username" value="parent" autocomplete="username" hidden>
      <input class="pw" type="password" name="password" autocomplete="${create ? "new-password" : "current-password"}" placeholder="Password" required minlength="${create ? 8 : 1}">
      ${create ? `<input class="pw" type="password" name="confirm" autocomplete="new-password" placeholder="Type it again" required minlength="8">` : ""}
      <div class="pin-err" style="margin:10px 0">${esc(message)}</div>
      <button class="btn" type="submit" style="width:100%">${create ? "Create password" : "Sign in"}</button>
    </form></section>`;
  $app.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, err = $app.querySelector(".pin-err");
    if (create && f.password.value !== f.confirm.value) { err.textContent = "The two passwords don't match."; return; }
    const res = await fetch("/api/parent/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: f.password.value, create }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { err.textContent = body.error || "Couldn't sign in."; return; }
    tok.set(body.token);
    $app.innerHTML = `<div class="loading">Loading progress…</div>`;
    load();
  });
}

function weeklyChart(weeks) {
  const W = 560, H = 210, padL = 28, padB = 26, padT = 20;
  const max = Math.max(4, ...weeks.map((w) => w.sessions));
  const step = Math.ceil(max / 4), top = step * 4;
  const bw = (W - padL) / weeks.length;
  const y = (v) => padT + (H - padT - padB) * (1 - v / top);
  const bars = weeks.map((w, i) => {
    const x = padL + i * bw + bw * 0.24, width = bw * 0.52, h = y(0) - y(w.sessions);
    const r = Math.min(4, h / 2, width / 2);
    const path = h > 0 ? `M${x},${y(0)} V${y(w.sessions) + r} Q${x},${y(w.sessions)} ${x + r},${y(w.sessions)} H${x + width - r} Q${x + width},${y(w.sessions)} ${x + width},${y(w.sessions) + r} V${y(0)} Z` : "";
    const last = i === weeks.length - 1;
    const label = last ? "This wk" : new Date(w.weekStart + "T00:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" });
    return `<g class="col" data-i="${i}">
      <rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT}" fill="transparent"/>
      ${path ? `<path class="bar" d="${path}" fill="url(#bg)"/>` : ""}
      ${last && w.sessions ? `<text class="val" x="${x + width / 2}" y="${y(w.sessions) - 7}" text-anchor="middle">${w.sessions}</text>` : ""}
      <text x="${x + width / 2}" y="${H - 6}" text-anchor="middle">${label}</text></g>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sessions completed per week, last 8 weeks">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C77DF5"/><stop offset="1" stop-color="#8B7CF6"/></linearGradient></defs>
    <g class="grid">${[0, 1, 2, 3, 4].map((i) => i * step).map((t) => `<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join("")}</g>
    ${bars}</svg>
  <table class="sr-only"><caption>Sessions per week</caption><tr><th>Week starting</th><th>Sessions</th><th>Accuracy</th></tr>
  ${weeks.map((w) => `<tr><td>${w.weekStart}</td><td>${w.sessions}</td><td>${pct(w.accuracy)}</td></tr>`).join("")}</table>`;
}

function bindChart() {
  $app.querySelectorAll(".chart .col").forEach((g) => {
    const w = data.weeks[+g.dataset.i];
    const show = (e) => {
      const p = e.touches ? e.touches[0] : e;
      const start = new Date(w.weekStart + "T00:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" });
      $tip.innerHTML = `Week of ${start}<br><b>${w.sessions}</b> session${w.sessions === 1 ? "" : "s"} · ${pct(w.accuracy)} correct`;
      $tip.classList.add("on");
      $tip.style.left = Math.min(window.innerWidth - $tip.offsetWidth - 8, p.clientX + 12) + "px";
      $tip.style.top = p.clientY - 54 + "px";
    };
    g.addEventListener("mousemove", show);
    g.addEventListener("mouseleave", () => $tip.classList.remove("on"));
    g.addEventListener("touchstart", show, { passive: true });
    g.addEventListener("touchend", () => setTimeout(() => $tip.classList.remove("on"), 1500));
  });
}

function pinPanel() {
  if (pinInfo.fromEnv) return "";
  const first = !pinInfo.pinSet;
  return `<section class="panel glass ${first ? "setup" : ""}" id="pin">
    <h2>${sq("violet", "lock", 18)} ${first ? `Set ${esc(data.student)}'s PIN to get started` : `${esc(data.student)}'s PIN`}</h2>
    <p class="note" style="${first ? "color:var(--ink-2)" : ""}">${first ? "She'll enter this 6-digit PIN once on her iPad or iPhone." : "Changing it signs her out on every device until she enters the new one."} Avoid birthdays.</p>
    <form class="pinform" data-student="chloe" autocomplete="off">
      <input inputmode="numeric" pattern="\\d{6}" maxlength="6" placeholder="••••••" aria-label="New 6-digit PIN for ${esc(data.student)}" required>
      <button class="btn" type="submit">${first ? "Set PIN" : "Change PIN"}</button>
    </form>
    <div class="pinmsg"></div>
  </section>`;
}

// Dad's test profile: same app, separate PIN and data, never counted in this dashboard.
function dadPanel() {
  const set = pinInfo.dadPinSet;
  return `<section class="panel glass" id="dad">
    <h2>${sq("QR", "SJ", 18)} Test profile: Dad</h2>
    <p class="note">Try the practice sessions yourself. Open ${esc(location.origin)} and enter Dad's PIN. Dad's levels, answers and mistakes are kept completely separate and aren't shown on this page. It must be different from ${esc(data.student)}'s PIN.</p>
    <form class="pinform" data-student="dad" autocomplete="off">
      <input inputmode="numeric" pattern="\\d{6}" maxlength="6" placeholder="••••••" aria-label="New 6-digit PIN for Dad" required>
      <button class="btn ${set ? "ghost" : ""}" type="submit">${set ? "Change Dad's PIN" : "Set Dad's PIN"}</button>
    </form>
    <div class="pinmsg"></div>
  </section>`;
}

function render() {
  const d = data, t = d.totals;
  const head = `<header class="p-head">
      <div class="who"><div class="avatar">${esc(d.student[0])}</div><div><div class="eyebrow">Parent view</div><h1>${esc(d.student)}'s progress</h1></div></div>
      <button class="pill glass viewer" data-signout title="Sign out on this device"><span class="dotic" style="background:var(--grad)">${icon("out", 14, 2.2)}</span>Sign out</button>
    </header>`;
  if (!t.answered) {
    $app.innerHTML = head + pinPanel() + `<section class="panel glass empty">No practice sessions yet. Once ${esc(d.student)} finishes her first session, her results will show up here.</section>` + dadPanel();
    bindPin();
    return;
  }
  $app.innerHTML = head + (pinInfo.pinSet ? "" : pinPanel()) + `
    <section class="tiles">
      <div class="kpi glass">${sq("VR", "calendar")}<div><b>${t.sessions}</b><span>sessions done</span><small>${ago(t.lastSession)}</small></div></div>
      <div class="kpi glass">${sq("DM", "flame")}<div><b>${t.sessionsThisWeek}</b><span>last 7 days</span></div></div>
      <div class="kpi glass">${sq("QR", "check")}<div><b>${t.answered}</b><span>questions answered</span></div></div>
      <div class="kpi glass">${sq("SJ", "target")}<div><b>${pct(t.accuracy30)}</b><span>correct, 30 days</span><small>All time: ${pct(t.accuracy)}</small></div></div>
    </section>

    ${rewardsPanel()}

    <div class="two">
      <section class="panel glass chart">
        <h2>Sessions per week</h2>
        <p class="note">Last 8 weeks. Tap or hover a bar to see accuracy.</p>
        ${weeklyChart(d.weeks)}
      </section>
      <section class="panel glass">
        <h2>Level changes</h2>
        <p class="note">Up after 8 of her last 10 answers at that level are right; down at 4 or fewer.</p>
        ${d.levelHistory.length ? `<ul class="hist">${d.levelHistory.slice(-7).reverse().map((h) => `<li><span><span class="updown g-${h.subtest}">${h.to_level > h.from_level ? "↑" : "↓"}</span>${NAMES[h.subtest].split(" ")[0]}: Level ${h.from_level} → ${h.to_level}</span><span class="muted" style="font-size:13px">${fmtDate(h.at)}</span></li>`).join("")}</ul>` : `<p class="muted">No level changes yet.</p>`}
      </section>
    </div>

    <section class="panel glass">
      <h2>By area</h2>
      <p class="note">Level 1 is about Year 8 standard; Level 5 is real UCAT standard.</p>
      <div class="areas-list">${d.subtests.map((s) => `
        <div class="area-row">
          ${sq(s.key, s.key, 22)}
          <div><b>${s.name}</b><div class="stats">${pct(s.accuracy30)} last 30 days · ${pct(s.accuracy)} all time · ${s.answered} answered${s.avgSeconds == null ? "" : ` · ${s.avgSeconds}s avg`}</div>
          <div class="minibar">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= s.level ? "on" : ""}"></i>`).join("")}</div></div>
          <div class="lvl"><strong>L${s.level}</strong><span>${LEVELS[s.level]}</span></div>
        </div>`).join("")}</div>
      ${focus()}
    </section>

    ${skillPanel()}

    <section class="panel glass" id="missed">
      <h2>Questions she got wrong</h2>
      <p class="note">Tap one to see her answer, the right answer and the explanation. Missed questions come back in later sessions.</p>
      <div class="chips">
        ${["ALL", "VR", "DM", "QR", "SJ"].map((k) => `<button class="chip ${filter.subtest === k ? "on" : ""}" data-sub="${k}">${k === "ALL" ? "All areas" : NAMES[k].split(" ")[0]}</button>`).join("")}
        <button class="chip ${filter.open ? "on" : ""}" data-open>Not yet mastered</button>
      </div>
      <div>${missedList()}</div>
    </section>

    <section class="panel glass">
      <h2>Recent sessions</h2>
      <table class="recent"><thead><tr><th>When</th><th>Area</th><th>Score</th><th>Time</th></tr></thead>
      <tbody>${d.recentSessions.map((s) => `<tr><td>${fmtTime(s.at)}</td><td>${s.mode === "daily" ? "Daily challenge" : s.mode === "exam" ? `Exam · ${NAMES[s.subtest]}` : NAMES[s.subtest] || s.subtest}</td><td><b>${s.score % 1 ? s.score.toFixed(1) : s.score}</b> / ${s.total}</td><td>${s.minutes} min</td></tr>`).join("")}</tbody></table>
    </section>
    ${pinInfo.pinSet ? pinPanel() : ""}
    ${dadPanel()}`;

  bindChart();
  bindPin();
  $app.querySelectorAll("[data-sub]").forEach((b) => b.addEventListener("click", () => { filter.subtest = b.dataset.sub; render(); document.getElementById("missed").scrollIntoView(); }));
  $app.querySelector("[data-open]").addEventListener("click", () => { filter.open = !filter.open; render(); document.getElementById("missed").scrollIntoView(); });
}

function bindPin() {
  $app.querySelector("[data-signout]")?.addEventListener("click", () => { tok.set(null); signIn(); });
  $app.querySelectorAll(".pinform").forEach((form) => form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const student = form.dataset.student;
    const input = form.querySelector("input"), msg = form.parentElement.querySelector(".pinmsg");
    if (!/^\d{6}$/.test(input.value)) { msg.textContent = "Please enter exactly 6 digits."; return; }
    const res = await authed("/api/parent/pin", { method: "POST", body: JSON.stringify({ pin: input.value, student }) });
    const body = await res.json().catch(() => ({}));
    input.value = "";
    if (!res.ok) { msg.textContent = body.error || "Couldn't save the PIN."; return; }
    if (student === "dad") { pinInfo.dadPinSet = true; msg.textContent = "✓ Dad's PIN saved. Sign in with it in the app to try it out."; }
    else { pinInfo.pinSet = true; msg.textContent = "✓ PIN saved. Let her know the new PIN in person."; }
  }));
}

function rewardsPanel() {
  const r = data.rewards;
  if (!r) return "";
  const got = r.badges.filter((b) => b.earned);
  return `<section class="panel glass">
    <h2>Habits and awards</h2>
    <p class="note">A day counts towards her streak when she finishes a full session. She gets 2 streak savers a month, so one missed day doesn't reset it. Weekly goal: ${r.weekly.goal} full sessions (Mon–Sun).</p>
    <div class="tiles" style="margin-bottom:12px">
      <div class="kpi glass">${sq("QR", "flame")}<div><b>${r.streak}</b><span>day streak</span><small>Best: ${r.bestStreak} · ${r.saversLeft} saver${r.saversLeft === 1 ? "" : "s"} left</small></div></div>
      <div class="kpi glass">${sq("VR", "target")}<div><b>${Math.min(r.weekly.done, r.weekly.goal)}/${r.weekly.goal}</b><span>weekly goal</span><small>Met ${r.weeksGoalMet} week${r.weeksGoalMet === 1 ? "" : "s"} so far</small></div></div>
      <div class="kpi glass">${sq("DM", "trophy")}<div><b>${got.length}/${r.badges.length}</b><span>badges</span><small>${r.dailyDone} daily challenge${r.dailyDone === 1 ? "" : "s"} · ${r.examsDone} exam${r.examsDone === 1 ? "" : "s"}</small></div></div>
      <div class="kpi glass">${sq("SJ", "gem")}<div><b>${r.points.toLocaleString("en-AU")}</b><span>points</span><small>Best session: ${r.bestScore == null ? "–" : r.bestScore + "%"}</small></div></div>
    </div>
    ${got.length ? `<div class="chips" style="margin:0">${got.map((b) => `<span class="chip on" title="${esc(b.desc)}">${icon(b.icon, 13)} ${esc(b.name)}</span>`).join("")}</div>` : `<p class="muted">No badges yet. Her first comes after her first full session.</p>`}
  </section>`;
}

function skillPanel() {
  const r = data.rewards;
  if (!r) return "";
  const label = { mastered: "Mastered", close: "Nearly there", learning: "Learning", new: "Not started" };
  return `<section class="panel glass">
    <h2>Skill map</h2>
    <p class="note">From her last 10 answers on each skill. Mastered = 80%+ over at least 6 answers.</p>
    <div class="areas-list">${r.skills.map((g) => `<div class="area-row" style="grid-template-columns:auto 1fr">
      ${sq(g.subtest, g.subtest, 20)}
      <div><b>${NAMES[g.subtest]}</b><div class="chips" style="margin:8px 0 0">${g.skills.map((k) => `<span class="badge ${k.state === "mastered" ? "fixed" : k.state === "close" ? "close" : k.state === "learning" ? "open" : ""}" style="${k.state === "new" ? "background:rgba(124,58,237,.08);color:var(--ink-3)" : ""}">${esc(nice(k.skill))}: ${label[k.state]}${k.accuracy != null ? ` ${k.accuracy}%` : ""}</span>`).join("")}</div></div>
    </div>`).join("")}</div>
  </section>`;
}

function focus() {
  const s = data.skills.filter((x) => x.answered >= 4).sort((a, b) => a.accuracy - b.accuracy).slice(0, 3);
  if (!s.length) return "";
  return `<div class="focus">Skills to focus on: ${s.map((x) => `<b>${esc(nice(x.skill))}</b> (${NAMES[x.subtest].split(" ")[0]}, ${pct(x.accuracy)})`).join(" · ")}</div>`;
}

function missedList() {
  const seen = new Set();
  const rows = data.missed.filter((m) => {
    if (seen.has(m.questionId)) return false;
    seen.add(m.questionId);
    if (filter.subtest !== "ALL" && m.subtest !== filter.subtest) return false;
    if (filter.open && m.sinceCorrected) return false;
    return true;
  });
  if (!rows.length) return `<p class="empty">${filter.open ? "Nothing outstanding. Every missed question has since been answered correctly." : "No missed questions."}</p>`;
  return rows.map((m) => `
    <details class="miss">
      <summary>
        ${sq(m.subtest, m.subtest, 18)}
        <div><div class="q">${esc(m.prompt.split("\n").filter(Boolean).slice(-1)[0])}</div>
        <div class="meta">${NAMES[m.subtest]} · L${m.level} · ${esc(nice(m.skill))}${m.stimulusTitle ? ` · “${esc(m.stimulusTitle)}”` : ""} · ${fmtDate(m.at)}</div></div>
        <span class="badge ${m.sinceCorrected ? "fixed" : m.close ? "close" : "open"}">${m.sinceCorrected ? "Since corrected" : m.close ? "Close" : "To review"}</span>
      </summary>
      <div class="body">
        ${m.prompt.includes("\n") ? `<p>${esc(m.prompt.split("\n\n")[0])}</p>` : ""}
        <p>Her answer: <span class="ans-wrong">${esc(m.options[m.chosen])}</span></p>
        <p>Correct answer: <span class="ans-right">${esc(m.options[m.answer])}</span></p>
        <p class="muted">${esc(m.explanation)}</p>
      </div>
    </details>`).join("");
}

load();
