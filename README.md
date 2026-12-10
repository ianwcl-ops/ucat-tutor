# UCAT Prep

A private UCAT ANZ practice app for Chloe. It has adaptive 15-question sessions, an explanation after
every answer, and a parent dashboard. It runs free on Cloudflare Pages, with questions written and
double-checked by Claude Code on Ian's home PC.

```
GitHub (private repo) ──push──▶ Cloudflare Pages ──▶ chloe's link (PIN)  +  /parent (emailed code)
        ▲                          │ D1 database: sessions, answers, levels
        │                          ▼
Home PC: npm run factory → writer agent → blind checker agent → npm run review → push
```

## One-time setup (about 20 minutes)

### 1. Deploy to Cloudflare Pages
1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** tab (or "Looking to deploy Pages?") → **Connect to Git**.
2. Choose the `ucat-tutor` repo.
3. **Project name:** choose something hard to guess, e.g. `chloe-ucat-7k2m`. This becomes `chloe-ucat-7k2m.pages.dev`.
4. **Build command:** `npm run build` · **Build output directory:** `public` · then **Save and Deploy**.

### 2. Create the database
1. **Storage & Databases → D1 → Create** and name it `ucat`.
2. Pages project → **Settings → Bindings → Add → D1 database**. Variable name `DB`, database `ucat`.
   The tables create themselves on first use.

### 3. Add settings (Pages project → Settings → Variables and secrets, Production)
| Name | Value |
|---|---|
| `STUDENT_NAME` | `Chloe` |
| `START_LEVEL` | `2` (optional, 1–5) |

No secrets are needed. The app creates its own signing key on first use, and a parent sets Chloe's
6-digit PIN on the parent dashboard (which also lets you change it later, signing her out everywhere).

### 4. Parent page
Go to `https://chloe-ucat-q7m4.pages.dev/parent/`. On the **first visit** you create the parent password
(8+ characters). From then on, parents sign in with it. In the dashboard you set Chloe's 6-digit PIN, and
you can change it later. Changing it signs her out on every device.
Wrong passwords lock the page for 15 minutes after 5 tries.

*Optional upgrade:* if you later turn on Cloudflare Zero Trust (free plan, needs a card on file), add an Access
application for the `parent` and `api/parent` paths and set `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` and
`PARENT_EMAILS`. The app then uses emailed one-time codes instead of the password.

### 5. Put it on Chloe's iPad/iPhone
Open the link in **Safari** → **Share** → **Add to Home Screen** → open it from the icon → enter the PIN once.
The bottom bar has Home, Revisit mistakes, a big Play button for mixed practice, a timer switch and sign out.

### 6. Test profile for parents ("Dad")
On the parent page, scroll to **Test profile: Dad** and set a 6-digit PIN (it must differ from Chloe's).
Then open the same app link and enter Dad's PIN. Dad gets his own levels, sessions and "revisit" list,
shows a **Test profile** badge, and is never counted on the parent dashboard or in Chloe's levels.
To switch profiles on one device, tap **Sign out** in the bottom bar and enter the other PIN.

### 7. Rewards and extras
- **Streak:** a day counts when a full session is finished; 2 streak savers a month cover a missed day.
- **Weekly goal:** 3 full sessions (Mon–Sun), shown as a ring on the home screen.
- **17 badges** with a celebration screen, plus personal bests (Awards tab).
- **Daily challenge:** 5 mixed questions once a day for +50 points (doesn't count as a full session).
- **Skill map:** each skill is Mastered (80%+ over 6+ answers), Nearly there, Learning or Not started (Skills tab).
- **Themes:** Ocean (500 pts), Sunset (1,500), Mint (3,000), Galaxy (6,000), under Profile. Points are never spent.
- **Exam mode:** 15 questions from one area at real UCAT ANZ pace (VR 30s, DM 63s, QR 43s, SJ 23s per question), no feedback until a full review at the end.
- Parents see Chloe's streak, weekly goal, badges and skill map on the dashboard.

## Topping up questions (home PC)

Needs Node 18+, git, and Claude Code signed in.

```bash
git clone https://github.com/ianwcl-ops/ucat-tutor.git && cd ucat-tutor
npm run factory -- --max 10      # 10 batches of ~8 questions; each is written, then solved blind by a second agent
npm run review                   # lists what passed and shows 5 random questions to spot-check
npm run review -- --approve all  # merges, validates, commits and pushes → live in ~1 minute
```

- The default target is **30 questions per subtest per level** (600 total). Change it with `--target 40`.
- Choose one area with `--only QR --level 3`.
- Questions where the checker disagrees, or flags a problem, go to `factory/rejected/` with the reason. They are never published.
- Writing guidelines for the agents are in `factory/GUIDE.md`.
- To run it monthly: on Windows use **Task Scheduler** (`npm run factory -- --max 10` in the repo folder). On Mac/Linux use cron:
  `0 20 1 * * cd ~/ucat-tutor && npm run factory -- --max 10 >> factory/factory.log 2>&1`.
  Then run `npm run review` when you get a chance.

## How it adapts
- Each area has its own level, from 1 (Year 8 standard) to 5 (real UCAT). Everyone starts at `START_LEVEL`.
- A session is 15 questions: about 80% at her level, about 20% one level up, and up to 2 she got wrong before.
- She moves **up** after 8 of her last 10 answers at that level are right, and **down** at 4 or fewer.
- In Situational Judgement, an answer one rating away counts as half right, as UCAT partial marks do.
- Practice is untimed. A "Show timer" switch lets her see her pace when she's ready.

## Local testing
```bash
npm install && cp .dev.vars.example .dev.vars && npm run dev   # http://localhost:8788; set a PIN at /parent/ first
```
