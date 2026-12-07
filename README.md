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

### 4. Protect the parent dashboard (Cloudflare Access, free)
1. Dashboard → **Zero Trust**. The first time, choose a team name and the **Free** plan.
2. **Access → Applications → Add an application → Self-hosted**.
   - Application domain: `chloe-ucat-7k2m.pages.dev`, path `parent`
   - Add a second domain entry: same domain, path `api/parent`
3. Policy: **Allow** · Include → **Emails** → the parents' addresses.
4. After saving, open the application and copy its **Application Audience (AUD) Tag**.
5. Back in the Pages variables, add:

| Name | Value |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `<your-team-name>.cloudflareaccess.com` |
| `ACCESS_AUD` | the AUD tag |
| `PARENT_EMAILS` | comma-separated parent emails (a second check) |

Retry the deployment again. Then go to `https://chloe-ucat-7k2m.pages.dev/parent/`, enter their email and get a
one-time code, then **set Chloe's PIN** in the panel at the top. Until this step is done, the parent pages stay locked.

### 5. Put it on Chloe's iPad/iPhone
Open the link in **Safari** → **Share** → **Add to Home Screen** → open it from the icon → enter the PIN once.
The bottom bar has Home, Revisit mistakes, a big Play button for mixed practice, a timer switch and sign out.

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
