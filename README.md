# Beginner's Tee — V3

A visual-first golf studio for beginners. Every tab opens straight into a live instrument: a sculpted, rigged 3D golfer (Three.js / WebGL2) that shows grip, setup, ball position and swing, club by club. No accounts, no tracking: everything stays in the browser.

Live: https://nithinalluru.github.io/beginners-tee/ · Spec: `V3_REBUILD_SPEC.md` · Team: `TEAM_CONTEXT.md`

## Routes (5 instrument tabs + 1 trust page)

| Tab | Route | Status |
|---|---|---|
| Swing | `/` | **M1 live:** 3D studio, 6-club switcher (5W / 4H sub-toggle), RH/LH mirror, Face-on / Down-the-line / to-scale Overhead setup with a synced face-on inset |
| Fix | `/fix/` | M4 (D-Plane ball-flight lab) |
| Drills | `/drills/` | M5 (visual drills + 3:1 tempo) |
| Clubs | `/clubs/` | M6 (first-club buyer + verified deals) |
| Range | `/range/` | M7 (range card + strike logger) |
| About | `/about/` | Privacy, no-affiliate disclosure, 3D asset licenses |

Legacy routes (`/swing-lab/`, `/diagnose/`, `/session/`, `/fix-my-miss/`, `/starter-bag/`, `/practice-plan/`, `/first-round/`, `/path/`, `/guides/`, `/newsletter/`, `/privacy/`, `/disclosure/`) are noindex meta-refresh redirects and are excluded from the sitemap. The sitemap lists exactly the 6 routes above.

Deep links: `/?club=driver&view=setup&hand=lh` (`club` = driver | wood | iron7 | wedge | chip | putter, `wood` = 5w | 4h, `view` = face | dtl | setup).

## Architecture

- **Astro 7** static output, **Tailwind 4** + CSS design tokens (`src/styles/global.css`, spec §3.2). Inter Variable everywhere (tabular numbers), Fraunces for at most one headline per screen. Zero inline `style=` attributes; dynamic values go through CSS variables set from TS.
- **`src/studio/`**: the shared Three.js Studio (renderer, ACES, three-point lights, soft contact shadows, spring-damped camera presets with orbit + 1-tap reset, `prefers-reduced-motion` cuts), the code-posed golfer (`golfer.ts`, analytic IK, every angle a number), the 6 modeled clubs (`clubs.ts`), mat / ball / tee (`environment.ts`), and a screen-space label collision solver.
- **`src/content/setups.ts`**: Coach Marcus's 6-club setup table, the single source of truth. The 3D geometry (feet, ball, tee, lean, tilt, weight) **and** every label on the stage and in the sheet are generated from these numbers, so they cannot disagree.
- **`src/config.ts`**: `MONETIZATION_ENABLED = false` (Capital One outside-work rule; flipping it is the owner's decision after approval).

## 3D asset pipeline

`tools/golfer/build_golfer.py` (Python + NumPy, deterministic) builds `public/models/golfer.glb` from CC0 MakeHuman sources in `tools/mh-src/`: macro targets → 74-bone golf rig with full hands → CC0 skin weights → linen apparel regions, lead glove, lofted shoes → one subdivision pass → skinned glTF, then meshopt-compressed. `scripts/render-posters.mjs` pre-renders the no-WebGL fallback stills into `public/posters/` from the real 3D scene.

## Commands

```bash
npm install
npm run dev                         # local dev
npm run build                       # astro check + build + base-path prefix + internal link check
node scripts/render-posters.mjs     # after a build: re-render public/posters/*.jpg, then build again
```

QA (headless Chrome, 390×844 @3x and 1440×900 @2x): console errors/warnings, horizontal overflow, ≥ 44×44 px tap targets, HUD/label collisions, non-blank WebGL. Reports and screenshots live in `/workspace/beginners-tee-qa/v3/`.

## Deploy

1. Commit source to `main` and `git push origin main`.
2. `npm run build`, then publish `dist/` (plus an empty `.nojekyll`) to the `gh-pages` branch.

**Never commit `.github/workflows/`**: the `gh` token has no `workflow` scope (`.github/` is in `.git/info/exclude`).
