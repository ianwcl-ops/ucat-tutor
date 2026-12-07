// UCAT Prep – student app (no framework, works offline for the shell).
const $app = document.getElementById("app");
const store = {
  get token() { try { return localStorage.getItem("ucat.token"); } catch { return null; } },
  set token(v) { try { v ? localStorage.setItem("ucat.token", v) : localStorage.removeItem("ucat.token"); } catch {} },
  get timer() { try { return localStorage.getItem("ucat.timer") === "1"; } catch { return false; } },
  set timer(v) { try { localStorage.setItem("ucat.timer", v ? "1" : "0"); } catch {} },
};
const SUB_META = {
  VR: { name: "Verbal Reasoning", blurb: "Read closely, judge what the text really says" },
  DM: { name: "Decision Making", blurb: "Logic, puzzles, probability and arguments" },
  QR: { name: "Quantitative Reasoning", blurb: "Quick, accurate maths with real data" },
  SJ: { name: "Situational Judgement", blurb: "Doing the right thing in tricky situations" },
  MIX: { name: "Mixed practice", blurb: "A bit of everything" },
};
const LEVEL_NAMES = ["", "Foundation", "Building", "Developing", "Advanced", "UCAT standard"];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const paras = (t) => esc(t).split(/\n\n+/).map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");

async function api(path, body) {
  const res = await fetch(`/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(store.token ? { authorization: `Bearer ${store.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "login") { store.token = null; renderPin(); throw new Error("signed-out"); }
  if (!res.ok) throw new Error(data.error || "Couldn't connect. Check your internet and try again.");
  return data;
}

function showError(msg) {
  const el = document.createElement("div");
  el.className = "error";
  el.textContent = msg;
  $app.prepend(el);
  setTimeout(() => el.remove(), 5000);
}

// ---------------- PIN ----------------
function renderPin(message = "") {
  let pin = "";
  $app.innerHTML = `
    <section class="pin-wrap"><div>
      <div class="eyebrow">UCAT Prep</div>
      <h1>Enter your PIN</h1>
      <p class="muted">You only need to do this once on this device.</p>
      <div class="dots">${"<i class='dot'></i>".repeat(6)}</div>
      <div class="pin-err">${esc(message)}</div>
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
  $app.innerHTML = `<div class="loading">Loading…</div>`;
  let me;
  try { me = await api("me"); } catch (e) { if (e.message !== "signed-out") $app.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const bar = (l) => `<div class="levelbar">${[1,2,3,4,5].map((i) => `<i class="${i <= l ? "on" : ""}"></i>`).join("")}</div>`;
  $app.innerHTML = `
    <header class="home-head">
      <div><div class="eyebrow">${greet}</div><h1>Hi ${esc(me.name)}</h1></div>
    </header>
    <div class="stats">
      <div class="stat"><b>${me.sessionsThisWeek}</b><span>this week</span></div>
      <div class="stat"><b>${me.streak}</b><span>day streak</span></div>
      <div class="stat"><b>${me.sessionsDone}</b><span>sessions done</span></div>
      ${me.toReview ? `<div class="stat"><b>${me.toReview}</b><span>to revisit</span></div>` : ""}
    </div>
    <h2 style="margin-bottom:12px">Choose a practice</h2>
    <div class="grid">
      ${me.subtests.map((s) => `
        <button class="tile" style="--c: var(--${s.key})" data-s="${s.key}">
          <h3>${esc(SUB_META[s.key].name)}</h3>
          <p class="sub">${esc(SUB_META[s.key].blurb)}</p>
          ${bar(s.level)}
          <span class="lvl">Level ${s.level} · ${LEVEL_NAMES[s.level]}</span>
        </button>`).join("")}
      <button class="tile mix" data-s="MIX">
        <h3>Mixed practice</h3>
        <p class="sub">15 questions across all four areas, each at your level</p>
        <span class="lvl" style="margin-top:auto">About 15–20 minutes</span>
      </button>
    </div>
    <div class="settings">
      <label class="toggle"><span class="switch ${store.timer ? "on" : ""}" role="switch" aria-checked="${store.timer}"></span> Show timer</label>
      <button class="link" data-out>Sign out</button>
    </div>`;
  $app.querySelectorAll("[data-s]").forEach((b) => b.addEventListener("click", () => startSession(b.dataset.s)));
  $app.querySelector(".toggle").addEventListener("click", (e) => { e.preventDefault(); store.timer = !store.timer; e.currentTarget.querySelector(".switch").classList.toggle("on", store.timer); });
  $app.querySelector("[data-out]").addEventListener("click", () => { if (confirm("Sign out on this device?")) { store.token = null; renderPin(); } });
}

// ---------------- Session ----------------
let S = null; // current session state

async function startSession(subtest) {
  $app.innerHTML = `<div class="loading">Picking your questions…</div>`;
  try {
    const r = await api("session/start", { subtest });
    S = { ...r, i: 0, results: [], levelChanges: [] };
    renderQuestion();
  } catch (e) { if (e.message !== "signed-out") { await renderHome(); showError(e.message); } }
}

function stimulusHtml(stim, collapsed) {
  if (!stim) return "";
  const table = stim.table
    ? `<table><thead><tr>${stim.table.headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${stim.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
    : "";
  const long = (stim.text || "").length > 420;
  return `<aside class="stim ${collapsed && long ? "collapsed" : ""}">
    <h3>${esc(stim.title)}</h3><div class="stim-body">${paras(stim.text)}${table}</div>
    ${long ? `<button class="stim-toggle">${collapsed ? "Show full passage" : "Show less"}</button>` : ""}
  </aside>`;
}

function renderQuestion() {
  const q = S.questions[S.i];
  const stim = q.stimulus ? S.stimuli[q.stimulus] : null;
  const total = S.questions.length;
  const sameStimAsPrev = S.i > 0 && S.questions[S.i - 1].stimulus === q.stimulus && q.stimulus;
  let chosen = null, answered = false, t0 = Date.now(), tick;

  $app.innerHTML = `
    <div class="topbar">
      <button class="x" aria-label="Quit session">×</button>
      <div class="progress"><div style="width:${(S.i / total) * 100}%"></div></div>
      ${store.timer ? `<span class="timer">0:00</span>` : ""}
      <span class="count">${S.i + 1} / ${total}</span>
    </div>
    <div class="qlayout ${stim ? "has-stim" : ""}">
      ${stimulusHtml(stim, !!sameStimAsPrev)}
      <section>
        <span class="tag" style="--c: var(--${q.subtest})">${esc(SUB_META[q.subtest].name)} · L${q.level}</span>
        <div class="prompt">${esc(q.prompt)}</div>
        <div class="opts">${q.options.map((o, i) => `<button class="opt" data-i="${i}"><span class="k">${String.fromCharCode(65 + i)}</span><span>${esc(o)}</span></button>`).join("")}</div>
        <div class="fb"></div>
        <div class="actions"><button class="btn" disabled data-go>Check</button></div>
      </section>
    </div>`;
  window.scrollTo(0, 0);

  const go = $app.querySelector("[data-go]");
  const opts = [...$app.querySelectorAll(".opt")];
  if (store.timer) {
    const el = $app.querySelector(".timer");
    tick = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 1000);
  }
  $app.querySelector(".stim-toggle")?.addEventListener("click", (e) => {
    const box = e.target.closest(".stim");
    box.classList.toggle("collapsed");
    e.target.textContent = box.classList.contains("collapsed") ? "Show full passage" : "Show less";
  });
  $app.querySelector(".x").addEventListener("click", () => {
    if (confirm("Stop this session? Answers so far are saved.")) { clearInterval(tick); finish(); }
  });
  opts.forEach((b) => b.addEventListener("click", () => {
    if (answered) return;
    chosen = +b.dataset.i;
    opts.forEach((o) => o.classList.toggle("sel", o === b));
    go.disabled = false;
  }));

  go.addEventListener("click", async () => {
    if (!answered) {
      if (chosen === null) return;
      go.disabled = true;
      clearInterval(tick);
      try {
        const r = await api("session/answer", { sessionId: S.sessionId, questionId: q.id, chosen, ms: Date.now() - t0 });
        answered = true;
        S.results.push({ id: q.id, ...r });
        if (r.levelChange) S.levelChanges.push({ subtest: q.subtest, ...r.levelChange });
        opts.forEach((o, i) => {
          o.disabled = true;
          o.classList.remove("sel");
          if (i === r.answer) o.classList.add("right");
          else if (i === chosen) o.classList.add(r.close ? "near" : "wrong");
        });
        const kind = r.correct ? "good" : r.close ? "close" : "bad";
        const title = r.correct ? "Correct ✓" : r.close ? "Close: one step away" : `Not quite. The answer is ${String.fromCharCode(65 + r.answer)}`;
        const lv = r.levelChange
          ? `<div class="levelup">${r.levelChange.to > r.levelChange.from ? "🎉 Level up!" : "Level adjusted:"} ${SUB_META[q.subtest].name} is now Level ${r.levelChange.to}.</div>`
          : "";
        $app.querySelector(".fb").innerHTML = `<div class="feedback ${kind}"><h3>${title}</h3><p>${esc(r.explanation)}</p>${r.trap && !r.correct ? `<p class="trap"><b>Watch out:</b> ${esc(r.trap)}</p>` : ""}${lv}</div>`;
        go.textContent = S.i + 1 < total ? "Next" : "See results";
        go.disabled = false;
        $app.querySelector(".fb").scrollIntoView({ behavior: "smooth", block: "nearest" });
      } catch (e) { go.disabled = false; if (e.message !== "signed-out") showError(e.message); }
    } else {
      S.i++;
      S.i < total ? renderQuestion() : finish();
    }
  });
}

async function finish() {
  $app.innerHTML = `<div class="loading">Adding up…</div>`;
  let r;
  try { r = await api("session/finish", { sessionId: S.sessionId }); } catch (e) { if (e.message !== "signed-out") { renderHome(); showError(e.message); } return; }
  const pct = r.answered ? Math.round((r.score / r.answered) * 100) : 0;
  const C = 2 * Math.PI * 74;
  const msg = !r.answered ? "No answers this time." : pct >= 80 ? "Excellent work!" : pct >= 60 ? "Solid session." : pct >= 40 ? "Good effort. The explanations are where the learning happens." : "Tough set. That's how you get better.";
  const skills = Object.entries(r.bySkill).sort((a, b) => a[1].right / a[1].total - b[1].right / b[1].total);
  const SKILL = { "true-false-cant-tell": "True / False / Can't tell", "speed-distance-time": "Speed, distance, time", "data-reading": "Reading data" };
  const nice = (s) => SKILL[s] || s.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
  $app.innerHTML = `
    <section class="summary">
      <div class="eyebrow">Session complete</div>
      <h1>${msg}</h1>
      <div class="ring">
        <svg width="170" height="170"><circle cx="85" cy="85" r="74" fill="none" stroke="var(--line)" stroke-width="12"/>
        <circle cx="85" cy="85" r="74" fill="none" stroke="var(--accent)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct / 100)}"/></svg>
        <div class="num"><b>${r.score % 1 ? r.score.toFixed(1) : r.score}</b><span>out of ${r.answered}</span></div>
      </div>
      <div class="cards">
        ${S.levelChanges.map((c) => `<div class="card hl">${c.to > c.from ? "🎉" : "↘"} ${esc(SUB_META[c.subtest].name)}: Level ${c.from} → ${c.to}</div>`).join("")}
        ${skills.length ? `<div class="card"><div class="eyebrow" style="margin-bottom:6px">By skill</div>${skills.map(([k, v]) => `<div class="skillrow"><span>${esc(nice(k))}</span><b>${v.right % 1 ? v.right.toFixed(1) : v.right}/${v.total}</b></div>`).join("")}</div>` : ""}
        ${r.missed.length ? `<div class="card"><div class="eyebrow" style="margin-bottom:6px">These will come back for review</div><ul class="missed">${r.missed.slice(0, 6).map((m) => `<li>${esc((m.prompt || "").split("\n")[0].slice(0, 90))}${(m.prompt || "").length > 90 ? "…" : ""}</li>`).join("")}</ul></div>` : ""}
      </div>
      <div class="center-actions">
        <button class="btn secondary" data-home>Home</button>
        <button class="btn" data-again>Another session</button>
      </div>
    </section>`;
  const sub = S.subtest;
  $app.querySelector("[data-home]").addEventListener("click", renderHome);
  $app.querySelector("[data-again]").addEventListener("click", () => startSession(sub));
}

// ---------------- Boot ----------------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
store.token ? renderHome() : renderPin();
