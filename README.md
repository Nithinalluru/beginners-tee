# Beginner's Tee

**The operating system for your first year of golf.** A free, calm, ordered path from your first grip to your first 9 holes, plus interactive tools that plan your practice, fix your miss, calm first-tee nerves and build a budget starter bag.

Phase 1 MVP, built with **Astro 7 (static output) + Tailwind CSS 4 + tiny vanilla-TypeScript islands**. No framework runtime, no accounts, no database. All progress is saved in the visitor's browser (`localStorage`). About 60 KB of JS in total across all pages.

> ⚠️ **Before making this public:** the owner works at Capital One, whose Code of Conduct requires **pre-approval for outside work**, including side businesses, publishing and paid social media. Get that approval *before* buying the domain, connecting the newsletter, enabling affiliate links or deploying publicly. Local development and private previews are fine meanwhile.

---

## What's inside

| Route | What it is |
|---|---|
| `/` | Home: positioning, live path-progress card, tools, newsletter signup |
| `/path/` | **Zero-to-First-Round Guided Path**: 8 ordered steps, 32 checkbox tasks saved in `localStorage`, milestone progress bar (Solid Contact, Short-Game Starter, Course Ready, First 9 Holes) and the **"First 9 Holes Ready"** checklist |
| `/path/step-1/` … `/path/step-8/` | Full lessons per step, tasks (synced with the hub), checkpoint, linked drills and guides, HowTo schema |
| `/practice-plan/` | **No-Handicap Practice Plan Builder**: stage × weekly time × practice access × biggest struggle → a 4-week plan with specific drills, reps and success targets; print/PDF, copy as text, shareable link, auto-restores the last plan |
| `/first-round/` | **First Round Survival Mode**: booking, 1st-tee scripts (tap to copy), 8 pace/ready-golf rules, packing checklist, 5-scenario 1st-tee simulator, pre-round checklist (`localStorage`) and a full-screen, one-card-at-a-time "Survival Mode" for the day itself |
| `/fix-my-miss/` | **Fix My Miss triage**: slice, topping, chunking, shanks, 3-putts, bunker panic → plain-English cause, ONE vetted drill and a 3-minute range reset with a built-in timer. Deep-linkable (`/fix-my-miss/#slice`) |
| `/starter-bag/` | **Budget Starter Bag Builder**: $150–$800 slider + used/new → the minimal set, what to skip, a 10-point used-club inspection checklist and clearly marked affiliate placeholder slots |
| `/guides/` + 11 guides | Content collection of SEO-ready beginner articles (Article + FAQPage schema, key takeaways, table of contents, internal links into tools and path steps) |
| `/drills/` + 11 drills | Filterable drill library (skill / where), each with reps, success target, steps (HowTo schema) and links to path steps and Fix My Miss |
| `/newsletter/` | Weekly newsletter + **"Play Your First 9 Holes in 30 Days"** challenge, embed-ready form |
| `/about/`, `/disclosure/`, `/privacy/`, `404` | Trust pages (review before launch) |

SEO: canonical URLs, Open Graph/Twitter tags, JSON-LD (WebSite, BreadcrumbList, Article, FAQPage, HowTo, WebApplication, Course, ItemList), `sitemap-index.xml` via `@astrojs/sitemap`, and `robots.txt`.

## Local development

Requires Node 24 (`.nvmrc`) and npm 11.

```bash
npm install
npm run dev          # http://localhost:4321
npm run build        # astro check (types) + astro build + internal link check
npm run preview      # serve dist/ locally
```

`npm run build` fails on any TypeScript/Astro error or any broken internal link or `#anchor` (see `scripts/check-links.mjs`). Use `npm run build:fast` to skip the checks.

## Project structure

```
src/
  content/guides/*.md      # beginner guides (content collection)
  content/drills/*.md      # drill pages (content collection)
  content.config.ts        # collection schemas (zod)
  data/path.ts             # the 8-step path, milestones, readiness checklist
  data/drillLibrary.ts     # structured drills used by the plan builder
  data/misses.ts           # Fix My Miss triage content
  data/firstRound.ts       # booking, scripts, pace rules, packing, simulator
  data/bag.ts              # starter bag items, skip list, used-club checklist
  data/affiliates.ts       # <- paste affiliate links here
  lib/site.ts              # <- site name, URL, newsletter + beehiiv config
  lib/planner.ts           # rules-based practice plan generator
  scripts/checklists.ts    # shared localStorage checklist/progress engine
  components/, layouts/, pages/
scripts/check-links.mjs    # post-build internal link checker
```

To add a guide or drill, drop a new `.md` file in `src/content/guides` or `src/content/drills`. The schema in `src/content.config.ts` tells you if a field is missing.

## Plugging in beehiiv (newsletter)

The signup component is `src/components/NewsletterForm.astro`, used across the site. It has three modes:

1. **Embed (recommended):** in beehiiv go to *Grow → Subscribe Forms*, create or choose a form, click *Get embed code* and copy the iframe's `src` URL (it looks like `https://embeds.beehiiv.com/xxxxxxxx-...`). Then either:
   - set `PUBLIC_BEEHIIV_EMBED_URL` in Cloudflare Pages → *Settings → Environment variables* (and in a local `.env`, see `.env.example`), **or**
   - paste it into `BEEHIIV.embedUrl` in `src/lib/site.ts`.
   Every signup box then renders beehiiv's official embed.
2. **Hosted subscribe page:** set `PUBLIC_BEEHIIV_PUBLICATION_URL` (e.g. `https://beginnerstee.beehiiv.com`). The built-in form opens your beehiiv subscribe page with the email prefilled. This also turns on the "Read past issues" link on `/newsletter/`.
3. **Neither set (current state):** the form validates the email and shows a "launching soon" note. Nothing is sent or stored anywhere.

The "Play Your First 9 Holes in 30 Days" challenge maps to a 4-email automation (one per week; see `/newsletter/`). beehiiv automations may need a paid plan, so confirm before promising the cohort.

## Affiliate links

Edit `src/data/affiliates.ts`. Each slot (`boxSet`, `usedIrons`, `putter`, `wedge`, `hybrid`, `usedDriver`, `bag`, `balls`, `glove`, …) has a `url`. While `url` is empty, the site shows a dashed "Affiliate slot" placeholder that links nowhere. Once filled in, it becomes a `rel="sponsored nofollow"` link. Update `/disclosure/` when programs go live (it currently says they are not active).

## Deploying to Cloudflare Pages

1. Push this repo to GitHub.
2. Cloudflare dashboard → *Workers & Pages → Create → Pages → Connect to Git* → pick the repo.
3. Build settings: **Framework preset** Astro, **Build command** `npm run build`, **Build output directory** `dist`, environment variable `NODE_VERSION=24`.
4. Optional env vars: `SITE_URL` (your domain, used for canonical URLs and the sitemap), `PUBLIC_BEEHIIV_EMBED_URL`, `PUBLIC_BEEHIIV_PUBLICATION_URL`.
5. Add your custom domain under *Custom domains*, and update `public/robots.txt` if it isn't `beginnerstee.com`.
6. Turn on Cloudflare Web Analytics (cookie-free) and submit `/sitemap-index.xml` to Google Search Console.

Every push to `main` deploys production, and pull requests get preview URLs, so content changes can be reviewed before publishing. `public/_headers` sets basic security and long-cache headers.

## Launch checklist

- [ ] **Capital One outside-activity pre-approval received** (Step 0, before anything public)
- [ ] Buy the domain (beginnerstee.com suggested) and set `SITE_URL`
- [ ] Connect beehiiv (embed URL) and pick the newsletter day (Sunday morning proposed)
- [ ] Review all guides and drills, plus the privacy and disclosure pages
- [ ] Connect Cloudflare Pages, Search Console and Web Analytics
- [ ] Add affiliate links only after programs approve

## Notes on content

Instruction follows widely taught fundamentals and always recommends a qualified coach for fundamentals. Research figures (NGF, GOLF.com, r/golf quotes) come from the Beginner's Tee consumer-research blueprint. Gear prices are rough 2026 US estimates and are labeled as such in the UI.
