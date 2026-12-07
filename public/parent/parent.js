// UCAT Prep – parent dashboard. Sign-in is handled by Cloudflare Access before this page loads.
const $app = document.getElementById("app");
const $tip = document.getElementById("tip");
const NAMES = { VR: "Verbal Reasoning", DM: "Decision Making", QR: "Quantitative Reasoning", SJ: "Situational Judgement", MIX: "Mixed" };
const LEVELS = ["", "Foundation", "Building", "Developing", "Advanced", "UCAT standard"];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmtDate = (t) => new Date(t).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" });
const fmtTime = (t) => new Date(t).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const SKILL = { "true-false-cant-tell": "True / False / Can't tell", "speed-distance-time": "Speed, distance, time", "data-reading": "Reading data" };
const nice = (s) => SKILL[s] || String(s || "").replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
const pct = (v) => (v == null ? "–" : `${v}%`);
const ago = (t) => {
  if (!t) return "Never";
  const d = Math.floor((Date.now() - t) / 864e5);
  return d === 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
};

let data, filter = { subtest: "ALL", open: true };

async function load() {
  const res = await fetch("/api/parent/summary", { credentials: "include" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    $app.innerHTML = `<div class="error">${esc(body.error || "Couldn't load the dashboard.")}</div>`;
    return;
  }
  data = body;
  render();
}

function weeklyChart(weeks) {
  const W = 560, H = 200, padL = 28, padB = 26, padT = 18;
  const max = Math.max(4, ...weeks.map((w) => w.sessions));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const bw = (W - padL) / weeks.length;
  const y = (v) => padT + (H - padT - padB) * (1 - v / top);
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const bars = weeks.map((w, i) => {
    const x = padL + i * bw + bw * 0.22, width = bw * 0.56, h = y(0) - y(w.sessions);
    const r = Math.min(4, h / 2, width / 2);
    // Rounded top, square base anchored on the baseline.
    const path = h > 0
      ? `M${x},${y(0)} V${y(w.sessions) + r} Q${x},${y(w.sessions)} ${x + r},${y(w.sessions)} H${x + width - r} Q${x + width},${y(w.sessions)} ${x + width},${y(w.sessions) + r} V${y(0)} Z`
      : "";
    const label = new Date(w.weekStart + "T00:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" });
    const isLast = i === weeks.length - 1;
    return `<g class="col" data-i="${i}">
      <rect x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padT}" fill="transparent"/>
      ${path ? `<path class="bar" d="${path}"/>` : ""}
      ${isLast && w.sessions ? `<text class="val" x="${x + width / 2}" y="${y(w.sessions) - 6}" text-anchor="middle">${w.sessions}</text>` : ""}
      <text x="${x + width / 2}" y="${H - 6}" text-anchor="middle">${isLast ? "This wk" : label}</text>
    </g>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sessions completed per week, last 8 weeks">
    <g class="grid">${ticks.map((t) => `<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join("")}</g>
    ${bars}
  </svg>
  <table class="sr-only"><caption>Sessions per week</caption><tr><th>Week starting</th><th>Sessions</th><th>Accuracy</th></tr>
  ${weeks.map((w) => `<tr><td>${w.weekStart}</td><td>${w.sessions}</td><td>${pct(w.accuracy)}</td></tr>`).join("")}</table>`;
}

function bindChartHover() {
  const svg = $app.querySelector(".chart svg");
  if (!svg) return;
  svg.querySelectorAll(".col").forEach((g) => {
    const w = data.weeks[+g.dataset.i];
    const show = (e) => {
      g.querySelector(".bar")?.classList.add("hover");
      const start = new Date(w.weekStart + "T00:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" });
      $tip.innerHTML = `Week of ${start}<br><b>${w.sessions}</b> session${w.sessions === 1 ? "" : "s"} · ${pct(w.accuracy)} correct`;
      $tip.classList.add("on");
      const p = e.touches ? e.touches[0] : e;
      $tip.style.left = Math.min(window.innerWidth - $tip.offsetWidth - 8, p.clientX + 12) + "px";
      $tip.style.top = p.clientY - 52 + "px";
    };
    const hide = () => { g.querySelector(".bar")?.classList.remove("hover"); $tip.classList.remove("on"); };
    g.addEventListener("mousemove", show);
    g.addEventListener("mouseleave", hide);
    g.addEventListener("touchstart", show, { passive: true });
    g.addEventListener("touchend", () => setTimeout(hide, 1500));
  });
}

function render() {
  const d = data, t = d.totals;
  if (!t.answered) {
    $app.innerHTML = `<header class="p-head"><div><div class="eyebrow">Parent view</div><h1>${esc(d.student)}'s progress</h1></div></header>
      <div class="panel empty">No practice sessions yet. Once ${esc(d.student)} finishes her first session, her results will show up here.</div>`;
    return;
  }
  $app.innerHTML = `
    <header class="p-head">
      <div><div class="eyebrow">Parent view</div><h1>${esc(d.student)}'s progress</h1></div>
      <div class="viewer">Signed in as ${esc(d.viewer)}</div>
    </header>
    <section class="tiles">
      <div class="kpi"><b>${t.sessions}</b><span>sessions completed</span><small>Last: ${ago(t.lastSession)}</small></div>
      <div class="kpi"><b>${t.sessionsThisWeek}</b><span>in the last 7 days</span></div>
      <div class="kpi"><b>${t.answered}</b><span>questions answered</span></div>
      <div class="kpi"><b>${pct(t.accuracy30)}</b><span>correct, last 30 days</span><small>All time: ${pct(t.accuracy)}</small></div>
    </section>

    <div class="two">
      <section class="panel chart">
        <h2>Sessions per week</h2>
        <p class="note">Last 8 weeks. Tap or hover a bar for accuracy.</p>
        ${weeklyChart(d.weeks)}
      </section>
      <section class="panel">
        <h2>Level changes</h2>
        <p class="note">Levels go up after 8 of her last 10 answers at that level are right.</p>
        ${d.levelHistory.length ? `<ul class="hist">${d.levelHistory.slice(-8).reverse().map((h) => `<li><span><span class="sw" style="--c:var(--${h.subtest})"></span>${NAMES[h.subtest]}: ${h.from_level} → ${h.to_level} ${h.to_level > h.from_level ? "↑" : "↓"}</span><span class="muted">${fmtDate(h.at)}</span></li>`).join("")}</ul>` : `<p class="muted">No level changes yet.</p>`}
      </section>
    </div>

    <section class="panel">
      <h2>By area</h2>
      <p class="note">Level 1 is about Year 8 standard; Level 5 is real UCAT standard.</p>
      <table class="sub">
        <thead><tr><th>Area</th><th>Current level</th><th>Last 30 days</th><th>All time</th><th>Answered</th><th>Avg time</th></tr></thead>
        <tbody>${d.subtests.map((s) => `<tr style="--c:var(--${s.key})">
          <td><span class="sw"></span>${s.name}</td>
          <td><span class="minibar">${[1,2,3,4,5].map((i) => `<i class="${i <= s.level ? "on" : ""}"></i>`).join("")}</span>${s.level} · ${LEVELS[s.level]}</td>
          <td>${pct(s.accuracy30)}</td><td>${pct(s.accuracy)}</td><td>${s.answered}</td><td>${s.avgSeconds == null ? "–" : s.avgSeconds + "s"}</td>
        </tr>`).join("")}</tbody>
      </table>
      ${weakSkills()}
    </section>

    <section class="panel" id="missed">
      <h2>Questions she got wrong</h2>
      <p class="note">Tap a question to see her answer, the right answer and the explanation. Missed questions come back in later sessions.</p>
      <div class="chips">
        ${["ALL", "VR", "DM", "QR", "SJ"].map((k) => `<button class="chip ${filter.subtest === k ? "on" : ""}" data-sub="${k}">${k === "ALL" ? "All areas" : NAMES[k].split(" ")[0]}</button>`).join("")}
        <button class="chip ${filter.open ? "on" : ""}" data-open>Not yet mastered only</button>
      </div>
      <div class="misslist">${missedList()}</div>
    </section>

    <section class="panel">
      <h2>Recent sessions</h2>
      <table class="sub recent">
        <thead><tr><th>When</th><th>Area</th><th>Score</th><th>Time</th></tr></thead>
        <tbody>${d.recentSessions.map((s) => `<tr><td>${fmtTime(s.at)}</td><td>${NAMES[s.subtest]}</td><td>${s.score % 1 ? s.score.toFixed(1) : s.score} / ${s.total}</td><td>${s.minutes} min</td></tr>`).join("")}</tbody>
      </table>
    </section>`;

  bindChartHover();
  $app.querySelectorAll("[data-sub]").forEach((b) => b.addEventListener("click", () => { filter.subtest = b.dataset.sub; render(); location.hash = "missed"; }));
  $app.querySelector("[data-open]").addEventListener("click", () => { filter.open = !filter.open; render(); location.hash = "missed"; });
}

function weakSkills() {
  const s = data.skills.filter((x) => x.answered >= 4).sort((a, b) => a.accuracy - b.accuracy).slice(0, 3);
  if (!s.length) return "";
  return `<p class="note" style="margin:14px 0 0">Skills to focus on (4+ questions answered): ${s.map((x) => `<b>${esc(nice(x.skill))}</b> (${NAMES[x.subtest].split(" ")[0]}, ${pct(x.accuracy)})`).join(", ")}</p>`;
}

function missedList() {
  // One row per question (most recent miss), filtered.
  const seen = new Set();
  const rows = data.missed.filter((m) => {
    if (seen.has(m.questionId)) return false;
    seen.add(m.questionId);
    if (filter.subtest !== "ALL" && m.subtest !== filter.subtest) return false;
    if (filter.open && m.sinceCorrected) return false;
    return true;
  });
  if (!rows.length) return `<p class="empty">${filter.open ? "Nothing outstanding here. Every missed question has since been answered correctly." : "No missed questions."}</p>`;
  return rows.map((m) => `
    <details class="miss">
      <summary>
        <div><div class="q">${esc(m.prompt.split("\n").filter(Boolean).slice(-1)[0])}</div>
        <div class="meta"><span class="sw" style="--c:var(--${m.subtest})"></span>${NAMES[m.subtest]} · L${m.level} · ${esc(nice(m.skill))}${m.stimulusTitle ? ` · “${esc(m.stimulusTitle)}”` : ""} · ${fmtDate(m.at)}</div></div>
        <span class="badge ${m.sinceCorrected ? "fixed" : "open"}">${m.sinceCorrected ? "Since corrected" : m.close ? "Close" : "To review"}</span>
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
