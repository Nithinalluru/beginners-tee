# Beginner's Tee — V3 Ground-Up Rebuild Spec (Canonical)

**Owner:** Ace (PM & Orchestrator) · **Builder:** Dev (Lead Engineer & Deployer, `e49a3435-f2ac-44cd-b290-1fc6bac58a45`)
**Graders:** Jony (visual/UX) · Coach Marcus (biomechanics) · Sam (beginner clarity & buying confidence)
**Written:** Thu Dec 17, 2026 (ET) · **Status:** waiting on user approval, then handed to Dev
**Sources merged:** Ace codebase audit (§0.1), Jony UX & Visual Art Direction, Coach Marcus Biomechanics Audit (`/workspace/beginners-tee-audit/biomechanics-audit-and-specs.md`, canonical for every golf number), Sam Beginner Audit (screenshots `/workspace/beginners-tee-audit/01–16, D01–D19, C01–C18`).

> **Ambition mandate (from the user, verbatim intent):** be very ambitious and demanding about what this team can achieve, and push it to its limits. This spec has **zero safe compromises**: no 2D capsule fallbacks, no hand-drawn "illustration instead of 3D", no "phase 2 maybe". If a requirement here looks hard, that is on purpose. Dev builds it as written or raises a **specific technical blocker** to Ace *before* cutting scope. Silent scope cuts mean an automatic rejection.

**How to read this spec**
- **MUST** = needed for sign-off. **SHOULD** = expected unless Ace waives it in writing. Nothing is optional by default.
- Every golf number comes from Coach Marcus's audit. If this doc and his audit ever disagree, **his audit wins**. Flag it to Ace.
- RH (right-handed) is the default convention: lead = left, trail = right. LH mirrors everything (§1.6).
- Each requirement has an ID (e.g. `SW-GRIP-04`). Commits, QA reports and critic verdicts cite IDs.

---

## 0. Teardown: what is wrong today and what gets destroyed

### 0.1 Ace codebase audit (verified in `/workspace/beginners-tee` on Dec 17)
| # | Finding | Evidence | V3 action |
|---|---|---|---|
| A1 | The "3D" golfer is **not WebGL**. `src/scripts/engine.ts` (663 lines) is a hand-rolled Rodrigues-rotation projector drawing capsules on a 2D canvas. There is no `three` dependency. | `engine.ts` header: "projected … onto a 2D canvas" | **Delete.** Replace it with a Three.js scene graph and a skinned, rigged GLB golfer (§3.1). |
| A2 | **196 inline `style="`** attributes across `src/` | `grep -o 'style="' -r src \| wc -l` | Zero inline styles allowed (CI grep gate, §9.4). |
| A3 | 4 font families shipped (Inter, Fraunces, JetBrains Mono, Space Grotesk). Mono "dashboard eyebrows" everywhere. | `package.json` | Ship only Inter (variable) + Fraunces (editorial, max 1 use per screen). Uninstall JetBrains Mono and Space Grotesk. |
| A4 | **10 legacy redirect pages are listed in the sitemap**, including `/about/`, `/privacy/` and `/disclosure/`, which currently meta-refresh to Home, so the trust pages no longer exist. | `dist/sitemap-0.xml`, `src/layouts/Redirect.astro` | Redirect pages leave the sitemap. Restore one real `/about/` trust page (§2.3). |
| A5 | `public/robots.txt` points to `https://beginnerstee.com/sitemap-index.xml`, a domain that isn't live and can't be launched without Capital One approval. | `public/robots.txt` | Point it to `https://nithinalluru.github.io/beginners-tee/sitemap-index.xml`. |
| A6 | `README.md` still describes the Phase 1 MVP (path, practice plan, guides, newsletter). | README | Rewrite it for V3 (§2.3). |
| A7 | An untracked `.github/workflows/deploy.yml` sits in the working tree. The `gh` token has no `workflow` scope. | `git status` | **Never stage or push `.github/`.** Add `.github/` to `.git/info/exclude` locally. |
| A8 | Deal links are bare search templates: `callawaygolfpreowned.com/search?q=` (404 per Sam), `globalgolf.com/search/?q=` (Ace re-test Dec 17: renders a "no results" page), Costco keyword search (hangs per Sam). | `src/data/clubs.ts` | Replace with the verified link engine (§7.6). |
| A9 | Data hard-codes D-Plane-violating face/path pairs (`src/data/faults.ts`). | Coach Marcus §5.2 | Rewrite from the fault table in §5.3, enforced by unit tests. |

### 0.2 Torn down (deleted, not refactored)
- Home marketing brochure (hero, launchpad cards, "Learn → Diagnose → Drill → Range" explainer).
- Vanity counters: `0/8 Stages mastered`, `0/2 Feels locked`, `0 Drills queued`.
- The 2D capsule engine (`engine.ts`, `drillscene.ts`, `flight.ts`) and the SVG "mitten" grip overlay that tilts the shaft ±16°.
- The 3-club SVG ball-position overlay with mismatched labels and a ball drawn 2× too big.
- Stacked 6-card right rails, JetBrains Mono eyebrows, insider badges ("PURE 37%", "SLICE? PULL? FAT?", "04 9→3"), and P-number codes used as headlines.
- The "27/9 frames" tempo UI.
- The fake Range empty state ("1 session · 40% pure"), the candy-colored strike buttons, and the "FORGIVENESS" meter on the bag.
- The duplicate Build-a-Bag mode and the non-interactive brand chips.
- Every hard-coded deal price that has no verification date.

### 0.3 What is kept (proven good by Coach Marcus or Sam)
Feel vs. Real teaching voice · "max 2 feels" rule · 3:1 tempo concept · pressure 4/10 "soft forearms" · "hang it from the last three fingers" cue · Stage 7 low-point and shaft-lean copy · the sensible 9-club starter bag · the brand-tier picks (re-verified) · the red-flags list · the 6-point used-club inspection · the fair-price checker concept · localStorage-only privacy (no accounts).

---

## 1. Product Vision & Non-Negotiables

**Vision:** the best golf-learning instrument on the web. A beginner opens it on an iPhone at the range and *sees*, in sculpted 3D, exactly how the hands wrap the grip, where the ball sits for each club, how a driver sweeps up while an iron strikes down, and why their ball curved. It cuts through 1,000 conflicting YouTube videos with **one root cause, one feel, two drills**.

| ID | Non-negotiable | Measurable rule |
|---|---|---|
| NN-1 | **Visual-first, zero walls of text** | No text block over **2 lines at 390px**. No paragraph tags in instrument views. Every concept is a 3D view, an animation or a diagram first. |
| NN-2 | **Coaching cue ≤ 15 words** | Enforced by a unit test over `src/content/**` (all `cue`, `real` and `popover` fields). |
| NN-3 | **Feel cue ≤ 12 words** | Same test, on `feel` fields. |
| NN-4 | **Plain English first; jargon only behind tap-to-define chips** | Every term in the glossary (§1.5) renders as a `<GlossaryChip>`. Tap opens a ≤ 20-word definition plus a mini visual. No glossary term ships as raw text. P-numbers (P1–P10) never appear as headlines, only as small secondary labels. |
| NN-5 | **Realistic sculpted 3D, never stick figures** | Three.js / WebGL2 everywhere a body, hand, club or ball flight is shown (§3.1). |
| NN-6 | **RH/LH handedness toggle** | A global toggle (§1.6) mirrors **every** directional visual, label and number sign. |
| NN-7 | **iPhone 390×844 first, 1440×900 desktop excellent** | Both viewports QA'd on every screen (§9.4). |
| NN-8 | **Capital One monetization constraint** | No live affiliate tags, ad scripts, paid tiers, email capture, custom domain or App Store wrapper. Outbound deal links are **plain, untagged URLs**. A single code-level flag `MONETIZATION_ENABLED = false` in `src/config.ts` gates hidden placeholder slots. Flipping it is the user's decision after outside-work approval. |
| NN-9 | **Coach-accurate physics** | All ball flights obey the D-Plane laws (§5.1), enforced by automated tests. |
| NN-10 | **No dead ends** | Every result screen ends with one primary next action (e.g. Fix → "Add to Today's Range Card"). |

### 1.5 Glossary (tap-to-define, `src/content/glossary.ts`)
Minimum entries (from Sam's "wait, what?" list). Each entry = term, plain-English line ≤ 20 words, and an optional `visualRef` (a 3D camera preset or a mini SVG):
P-positions (P1–P10), Face-On, Down-the-Line (DTL), Lead / Trail, Takeaway, 9-to-3, Top, Transition, Slot, Shallowing, Casting, Over-the-top, Chicken wing, Reverse pivot, Early extension, Flip/scoop, Low point, Shaft lean, Attack angle, Clubface (open/square/closed), Path (in-to-out / out-to-in), D-Plane, Start line, Curve, Hook, Slice, Draw, Fade, Push, Pull, Fat/chunk, Thin/skull, Topped, Shank/hosel, Sky ball, Divot, Impact tape, Knuckles visible, Grip V's, Grip pressure, Interlock, Overlap, Ten-finger, Reverse overlap, Claw, Left-hand-low, Choke down, Loft, Bounce, Lie angle, Cavity back, Blade/muscle-back, Forged, SGI/GI, Offset, 460cc, Hosel, Ferrule, Crown, Sky marks, Draw-bias, Shaft flex (L/A/R/S/X), Graphite vs steel, Swing speed, Carry, Tempo 3:1, Honors, Double-par pickup.

### 1.6 Handedness (`SW-HAND-*`)
- `SW-HAND-01` A global RH/LH segmented control lives in the Swing stage header and in Settings. It persists in localStorage (`bt.v3.hand`).
- `SW-HAND-02` LH mirrors the 3D scene (scale X = −1 on the root rig, with normals fixed), all 2D overlays, every arrow, the Path°/Face° signs, start-line and curve directions, "lead/trail" side labels and stance diagrams.
- `SW-HAND-03` Every directional visual shows a small "RH" or "LH" badge.
- `SW-HAND-04` A unit test checks that every fault in LH = the RH fault mirrored (signs flipped, curve mirrored).

---

## 2. Information Architecture — 5 Instrument Tabs

| Tab | Route | Opens into | Replaces |
|---|---|---|---|
| **Swing** | `/` | The live full-bleed Three.js Swing Studio. No splash, no hero. | Home + Swing Lab |
| **Fix** | `/fix/` | The 3D D-Plane Ball-Flight Lab and diagnostic | Diagnose |
| **Drills** | `/drills/` | Visual drill grid plus the 3:1 tempo metronome (incl. Putting & Short Game) | Drills |
| **Clubs** | `/clubs/` | First-Club Buyer, Visual Bag Builder, Verified Deals, Fair-Price Checker | Club Deals |
| **Range** | `/range/` | Today's Range Card, Strike Logger, First-Round Cheat Card | Session |

- `IA-01` Mobile: a fixed bottom tab bar with exactly 5 tabs (icon + label, ≥ 44×44 px, safe-area inset). Desktop ≥ 1024px: a slim left rail with the same 5 items. No top marketing nav.
- `IA-02` No Home page, no counters, no onboarding carousel. The **first visit** gets one dismissible 3-step coach-mark over the Swing stage ("Drag to orbit · Pick a club · Tap a gold pin").
- `IA-03` Deep links: `/?club=driver&mode=grip&style=interlock&strength=neutral`, `/fix/?fault=slice`, `/drills/?d=shank-gate`, `/clubs/?budget=450&mode=used`. State ⇄ URL stays in sync (shareable).
- `IA-04` A cross-tab "Today" store (localStorage `bt.v3.today`): max 2 Feels + max 2 Drills. Fix, Drills and Swing can add to it. Range shows it.

### 2.3 Legacy routes, sitemap, README, deploy hygiene
- `IA-10` Legacy redirects (noindex meta-refresh + canonical, **excluded from the sitemap** via the `@astrojs/sitemap` `filter`): `/swing-lab/` → `/`; `/diagnose/` → `/fix/`; `/session/` → `/range/`; `/fix-my-miss/` → `/fix/`; `/starter-bag/` → `/clubs/`; `/practice-plan/` → `/drills/`; `/first-round/` → `/range/#cheat-card`; `/path/` → `/`; `/guides/` → `/`; `/newsletter/` → `/`.
- `IA-11` `/about/` = one real trust page (what it is, the privacy rule "everything stays in your browser", a "no affiliate links" disclosure, credits/licenses for 3D assets). `/privacy/` and `/disclosure/` redirect to `/about/#privacy` and `/about/#disclosure`. Linked from Range footer and desktop rail.
- `IA-12` The sitemap contains exactly: `/`, `/fix/`, `/drills/`, `/clubs/`, `/range/`, `/about/`. The robots.txt fix is A5.
- `IA-13` Rewrite `README.md`: V3 architecture, routes, asset pipeline, QA commands, deploy steps, the monetization flag and the no-workflows rule.
- `IA-14` Deploy: push source to `origin main`, build, publish `dist/` + `.nojekyll` to `gh-pages`. **Never commit `.github/workflows/`.**

---

## 3. Visual Design System & Apple-Level Craft (Jony)

### 3.1 The 3D Studio (`VIS-3D-*`)
- `VIS-3D-01` **Engine:** Three.js (r17x+, WebGL2) loaded as an Astro island with `client:only`. One shared `Studio` module (renderer, camera rig, lighting, post-processing) is reused by Swing, Grip Studio, Fix, Drills and the Clubs head viewer. Code-split per tab.
- `VIS-3D-02` **Golfer asset:** a skinned, rigged humanoid GLB with a full hand skeleton (≥ 15 finger joints per hand + thumb CMC). **Source:** a CC0 base mesh (MakeHuman exports are CC0) or an equivalently licensed sculpt. Retopo/decimate and rig-clean it in headless Blender (scripted, committed under `tools/blender/`), then export as GLB with Draco/meshopt compression. Budget: **body ≤ 2.5 MB, hands hi-LOD ≤ 1.2 MB, lazily loaded**. No stick figures, capsules, mannequin primitives or wireframes. **Mixamo or other non-redistributable assets are banned.** License recorded in `/about/`.
- `VIS-3D-03` **Material look:** sculpted matte clay. Graphite-clay skin (#3A3D40 to #55585C range, roughness 0.85) with linen-toned apparel (#E9E4DA) and real shoes (welt, sole, laces as normal-map detail). Lead glove in off-white leather with a visible seam and velcro tab. No faces with uncanny detail: a softly sculpted head, eyes implied by form.
- `VIS-3D-04` **Anatomy & articulation:** posable shoulders (incl. scapular shrug), elbows, forearm pronation/supination, wrists (flexion/extension + radial/ulnar deviation, i.e. hinge), spine (3 segments), pelvis, hips, knees, ankles, plus foot roll and heel lift. **Poses are driven by code** (IK solved from per-club pose tables, §4.4), so every angle is a controlled, testable number. No mocap blobs.
- `VIS-3D-05` **Clubs:** distinct modeled meshes for a 460cc driver, 5-wood, 4-hybrid, 7-iron cavity-back, 56° wedge, mallet putter (and blade vs cavity heads for the Clubs viewer). Real loft, lie and shaft length per club (driver 45.5", 5W 42.5", 4H 40", 7i 37", SW 35.25", putter 34"). Grips with visible texture.
- `VIS-3D-06` **Environment:** a dark studio cyclorama (slate #16201C to pine #0F2A1F gradient) **only for the 3D stage**. A matte practice mat with fine turf normal-map and a strip of real turf for divots, a rubber tee, and a ball with dimple normal-map at true 1.68" scale.
- `VIS-3D-07` **Lighting:** three-point studio lighting (key 45° camera-left with soft PCF shadows, fill at 0.35×, rim light separating the silhouette) plus an HDRI-free gradient environment. **Soft contact shadows** under the feet, ball and club (baked contact-shadow pass or `ContactShadows` equivalent). ACES tone mapping, sRGB output.
- `VIS-3D-08` **Post:** subtle SMAA/MSAA, mild AO (SAO/N8AO) on desktop. Mobile can drop AO but **not** shadows.
- `VIS-3D-09` **Performance:** 60 fps on iPhone 13-class at 390×844 with DPR capped at 2; 60 fps at 1440×900 desktop. Adaptive quality drops AO, then shadow-map size, **never** geometry or shadows altogether. JS per tab ≤ 300 KB gz excluding GLB/Three core; LCP ≤ 2.5 s on fast 4G (the stage shows a sculpted poster frame while the GLB streams).
- `VIS-3D-10` **No-WebGL path:** the only allowed fallback is **pre-rendered stills/short loops of the same 3D scenes**, rendered at build time by a headless-Chrome script (`scripts/render-posters.mjs`). Hand-drawn 2D replacements are banned.

### 3.2 Palette & typography (`VIS-TYPE-*`)
| Token | Value | Use |
|---|---|---|
| `--stage-0/1` | #0F2A1F / #16201C | 3D stage only |
| `--surface` | **#F8F7F4** warm alabaster | All non-stage surfaces |
| `--hairline` | **rgba(0,0,0,0.08)** | 1px dividers, card borders |
| `--ink` / `--ink-2` | #111413 / #5B605D | Text |
| `--ideal` | **#1B8A5A** emerald | Target ghost, correct, "Real" |
| `--fault` | **#D9483B** muted vermilion | Mistake ghost, miss lines |
| `--face` | #C9A227 muted gold | Clubface line, checkpoint pins |
| `--glass` | rgba(248,247,244,0.72) + 20px backdrop blur | Popovers over the stage |
- `VIS-TYPE-01` **Inter Variable** (with `font-variant-numeric: tabular-nums` on every number; SF Pro via `system-ui` on Apple) for all UI. **Fraunces** only for 1 editorial headline per screen at most.
- `VIS-TYPE-02` Type scale: 34/28/22/17/15/13 px. Line-height 1.25 for headings, 1.4 for body. No ALL-CAPS mono eyebrows.
- `VIS-TYPE-03` **Zero inline `style=`**: design tokens in CSS custom properties plus Tailwind 4 utilities and component classes. Dynamic values go through CSS variables set from TS (`el.style.setProperty('--x', …)` is allowed; `style="…"` markup is not).
- `VIS-TYPE-04` No emoji in the UI. One icon family (custom 1.5px-stroke SF-Symbols-style SVGs).

### 3.3 Mobile ergonomics & motion (`VIS-MOB-*`)
- `VIS-MOB-01` Max 5 bottom tabs. **Every tap target ≥ 44×44 px** (automated in QA, §9.4).
- `VIS-MOB-02` Primary controls (club switcher, play/scrub, mode switch) sit in the **bottom 40% thumb zone** on mobile.
- `VIS-MOB-03` **Orbit vs scroll isolation:** the stage is full-bleed and captures 1-finger drag for orbit and pinch for zoom (`touch-action: none` on the canvas only). The page never scrolls while orbiting. Content panels are a draggable bottom sheet (peek / half / full) that owns vertical scroll.
- `VIS-MOB-04` **Orbit reset** button (≥ 44px) is always visible while the camera is off its preset. Camera returns along a spring (critically damped, ~450 ms).
- `VIS-MOB-05` **Zero clipped pill scrollers**: segment groups wrap or become a sheet picker at < 420px. A horizontal scroller is allowed only with an edge fade *and* the last item ≥ 50% visible.
- `VIS-MOB-06` **Zero HUD-over-model overlaps:** labels and pins use a screen-space collision solver (§4.6). Automated check: no label box intersects another label or the golfer's projected bounding hull around the hands/club at checkpoint frames.
- `VIS-MOB-07` `prefers-reduced-motion`: autoplay off, camera cuts instead of springs, the metronome uses a visual pulse only, and ball flights show their final traced line.
- `VIS-MOB-08` Micro-interactions: 120–180 ms spring presses; scrubber detents produce a light tick (audio click + `navigator.vibrate(8)` where supported; iOS Safari has no Vibration API, so iOS gets an audio tick and a visual pulse).
- `VIS-MOB-09` Dark stage and light sheets: text contrast ≥ 4.5:1 (WCAG AA) everywhere. Focus rings are visible. All controls are keyboard-operable on desktop.

---

## 4. Swing Tab — Core Visual Instruments & Biomechanics (Coach Marcus + Sam)

### 4.1 Stage layout
Full-bleed 3D stage, with **header** (RH/LH, view presets Face-On · DTL · Overhead · Hands), **club switcher** (bottom thumb zone), **mode switcher** (Swing · Grip · Setup · Compare), **scrubber** with 0.25× / 0.5× / 1× playback, and a **bottom sheet** holding the current checkpoint's Feel/Real card. Desktop: the sheet becomes a 360px right panel. **No stacked card rails.**

### 4.2 Persistent Global Club Switcher (`SW-CLUB-*`)
- `SW-CLUB-01` 6 classes, always visible on the stage: **Driver · Fairway/Hybrid · 7-Iron · Wedge · Chip · Putter**. Fairway/Hybrid has a sub-toggle **5W | 4H** (the strike differs, §4.5).
- `SW-CLUB-02` Switching clubs swaps the 3D club mesh, re-poses the setup (§4.4) with a 400 ms spring, swaps tee vs turf (Driver: tee at half-ball-above-crown height; everything else on turf; Putter on a green-textured mat with a hole/gate), and swaps the swing (§4.5).
- `SW-CLUB-03` The selection persists across modes and tabs (`bt.v3.club`) and is in the URL.

### 4.3 Anatomical Grip Studio — orbitable 3D close-up (`SW-GRIP-*`)
A dedicated **Grip** mode: the camera dollies into a macro view of the hi-LOD 3D hands on the grip. The user can orbit **360°** around the grip (and pinch-zoom 1×–3×).
- `SW-GRIP-01` **Anatomy:** separate sculpted hands, each with 5 digits showing proximal/middle/distal phalanges, knuckle landmarks, fingernails, thenar/hypothenar pads and palm creases. Lead glove (RH: left) with a visible seam. Fingers wrap the grip with **no interpenetration** (a contact solver or hand-tuned poses per state, with a visual check at 3× zoom).
- `SW-GRIP-02` **Cutaway shaft:** a toggle makes the grip/shaft translucent (or a cutaway) so you can see where the handle sits under the fingers: **full-swing lead hand = a diagonal from the base of the pinky (just above the palm crease) to the middle pad of the index finger**, shown as a gold dashed line. Heel pad sits on top of the handle; butt end protrudes about ½". **Putter = vertically up the lifeline of both palms.**
- `SW-GRIP-03` **Build sequence animation** (scrub or play): open lead palm with the diagonal line → close the lead hand → short thumb at 1 o'clock → trail hand: handle in the roots of the middle two fingers → trail lifeline covers the lead thumb (thumb disappears into the pocket) → trigger finger with a small gap → final grip.
- `SW-GRIP-04` **Full-swing style picker:** **Interlock · Overlap (Vardon) · Ten-Finger (Baseball)**. Changes *only* how the lead index and trail pinky connect: interlock = the trail pinky slips **between** the lead index and middle fingers; overlap = the pinky **rests on top of** the groove between the lead index and middle fingers; ten-finger = all 10 fingers on the handle with the pinky **touching** the lead index. Recommendation chip: Interlock = small hands / beginners whose hands come apart; Overlap = average-to-large hands; Ten-finger = juniors, seniors, weak or arthritic hands. Callout: "Style is comfort. Where the V's point controls the face."
- `SW-GRIP-05` **Strength scrubber Weak ↔ Neutral ↔ Strong** (a continuous slider with 3 detents). It **rotates both hands around the fixed shaft axis** (≈ 15–20° per step, viewed from the butt end). **The shaft and the address clubface orientation never tilt.** Live: knuckles visible from the player's-eye view (Weak 1–1.5, **Neutral 2–2.5**, Strong 3–4, highlighted on the knuckle mesh); a V-vector from each thumb-index crease projected to a target on the body (Weak → chin/lead eye; **Neutral → between chin and trail shoulder (trail ear)**; Strong → trail shoulder or outside it); trail palm facing (sky/target / target / ground). The label follows the strength (Chin / Trail ear / Trail shoulder) and never clips.
- `SW-GRIP-06` **Face-tendency inset:** a top-view mini D-Plane with the impact tendency for the current strength. The ball **starts where the face points** and then curves by face-to-path (Weak: starts right, curves right; Strong: starts left, curves left; RH). Copy: "Weak grip tends to leave the face open", never "grip decides the face". Uses the same physics module as Fix (§5.1).
- `SW-GRIP-07` **Live pressure heatmap** painted on the finger-pad vertices (vertex colors or a decal): full swing = **4/10**, focused on the **last 3 fingers of the lead hand** and the **middle 2 fingers of the trail hand**. A pressure slider 1–10 shows a forearm-tension shimmer at ≥ 7 and the copy "Soft forearms." Feel: "Toothpaste tube, cap off." Real: "Forearms soft enough to hinge and release."
- `SW-GRIP-08` **Putter grips** (auto-selected when club = Putter, with their own picker): **Reverse Overlap (default)**: lead index lies across the trail fingers; **Prayer / Palm-to-Palm**: palms flat and facing, thumbs stacked; **Claw**: trail hand turned sideways, handle between the thumb and index/middle; **Left-Hand-Low** (cross-handed). All of them: **both thumbs down the flat top**, palms parallel to the putter face, pressure ≤ 3/10 equal in both hands, and a DTL check that the forearms and shaft form one line. Feel: "Hands are hooks; shoulders rock it." Real: "Triangle holds; lead wrist stays flat."
- `SW-GRIP-09` **Chip/short-game grip** (auto when club = Chip; also a toggle on Wedge): the same neutral grip **choked down 1–2"** (an animated slide with a "1–2 in" bracket), pressure 3–4/10, slightly weak (≈ 1.5–2 knuckles), handle a little more in the palm, hands at the lead thigh.
- `SW-GRIP-10` Views: Player's-eye, Face-on, DTL, Butt-end, Palm-open (exploded), all spring-animated.

### 4.4 To-Scale Overhead Stance & Ball-Position Mode (`SW-SETUP-*`)
Camera: true orthographic **overhead** view plus a synced face-on inset. **Everything is to scale**: shoe 11" (US M10 reference), ball 1.68", stance widths in inches, rendered by the same 3D scene (not a separate SVG).
- `SW-SETUP-01` Overlays: a gold dashed **inside-lead-heel line**, a center line between the heels, a target-line arrow, a toe line, a labeled ball distance from the lead heel ("2–3 in inside heel"), a **weight bar under each foot** (e.g. 40 | 60), and a face-on inset with spine tilt° and shaft lean° arcs. Lead foot flared ≈ 14° (trail ≈ 0–5°).
- `SW-SETUP-02` **Canonical setup table** (`src/content/setups.ts`, typed; copied from Coach Marcus §3.2; labels are generated from these numbers so they can't drift from the geometry):

| Club | Stance width (inside heels) | Ball position | Weight lead/trail | Spine tilt away | Shaft lean | Hands | Extra |
|---|---|---|---|---|---|---|---|
| Driver | Widest: insides of feet ≈ shoulder width | Off the inside of the lead heel (lead armpit) | **40/60** | **8–12°** (head 2–4" behind the ball) | None / neutral | Over the inside of the lead thigh, level with the ball | **Tee: half the ball above the crown** |
| Fairway Wood / Hybrid | Shoulder width | **1–2 balls (≈ 2–3") inside the lead heel** | 50/50 | 6–8° | Neutral (hybrid: very slight forward) | Over the lead thigh's zipper line | 5W sweep; 4H shallow brush like an iron |
| 7-Iron | Shoulder width | **Just forward of center (≈ 1 ball)** | 50/50 to 55/45 | 5–6° | Slight forward (hands 1–2" ahead) | Inside the lead thigh | Low-point marker 3–4" past the ball |
| Wedge (full/pitch) | Slightly narrower than the shoulders | **Center** | 55/45 to 60/40 | 3–5° | Slight forward | Inside the lead thigh | Choke down ½–1" |
| Chip | Narrow: 1–2 shoe widths, slightly open (lead foot pulled back 2–3") | **Back of center (trail side)** | **60/40 to 70/30, held** | 0–2° | Clearly forward (hands at the lead thigh) | Lead thigh | Choke 1–2"; stand closer, heel slightly up |
| Putter | Narrow to shoulder width | **Slightly forward of center, under the lead eye** | 50/50 (to 55/45) | ≈ 0° | 0–2° forward; **shaft lines up with the forearms (DTL)** | Under the shoulders | **Plumb line from the eyes: over or just inside the ball line** |
- `SW-SETUP-03` Posture is common to all clubs: hip hinge ≈ 38°, knee flex ≈ 20°, arms hang under the shoulders (chip/putter: closer, more upright).
- `SW-SETUP-04` Switching clubs animates the feet, ball, tee and body between setups so the **change itself is the lesson** (Driver → 7-Iron: the ball visibly slides back ~3–4", the stance narrows, the spine tilt reduces).
- `SW-SETUP-05` Feel vs. Real chips: Driver: Feel "Head way behind the ball." Real "Head 2–4" back; spine tilted 8–12°." Chip: Feel "Ball off my trail toe." Real "Ball just back of center; hands at lead thigh."

### 4.5 Club-Specific Swing Paths & Attack Angles (`SW-STRIKE-*`)
- `SW-STRIKE-01` **Every club has its own swing** (keyframed P1–P10 per club; the putter has its own stroke rig). Impact parameters come from this table (Coach Marcus §4.2):

| Club | AoA | Low point | Path | Turf | Shaft at impact | 3 pins |
|---|---|---|---|---|---|---|
| Driver | **+2° to +5°** (demo **+4°**) | **4–6" behind the ball** (club rising) | 0° to +3° | **Tee stays in the ground**, no turf | Neutral to slightly back | Spine tilt held · head behind ball · clubhead rising ↗ |
| Fairway Wood (5W) | 0° to −2° | At or just past the ball | ≈ 0° | Brush, little or no divot | Neutral | Shallow · sole brushes · no deep divot |
| Hybrid (4H) | −1° to −3° | 1–2" past | ≈ 0° | Light brush, small divot | Slight forward | Same as fairway wood, a touch steeper |
| 7-Iron | **−3° to −5°** (demo **−4°**) | **3–4" past the ball** | ≈ 0° | **Ball first, then a dollar-bill divot from the ball's front edge** | **5–10° forward** | Hands ahead · lead wrist flat · divot after ball |
| Wedge | −4° to −6° | 3–4" past | ≈ 0° | Ball first, shallow divot, bounce brushes | 5–8° forward | Chest rotates · hands ahead · short held finish |
| Chip | −2° to −4° | Just past | Along the target line | Brush, don't dig | Forward the whole stroke | 60–70% lead held · no flip · lean kept at finish |
| Putter | **+1° to +3°** | Just behind the ball | Straight back-and-through short; slight arc on long putts | No ground contact | Neutral; **forearms = shaft line; zero wrist break** | Triangle rocks from the sternum · head still · back:through 1:1 |
- `SW-STRIKE-02` **Visual geometry (real 3D):** a translucent volumetric **swing-plane disc** (emerald, 15% opacity, fresnel edge glow); a glowing **clubhead arc trail** through impact; an **AoA arc + arrow** at impact (↗ driver, → fairway, ↘ irons/wedge, slight ↗ putter) labeled "+4° up" / "−4° down"; a **low-point tick** on the ground plane; a **divot decal** carved *after* the ball (irons/wedge, as a real displaced-turf mesh with flying turf particles), a **brush mark** (fairway/chip), or the **tee left standing** (driver); a putter rig on a green with a 2-tee gate, a toe-up arc line, and the eye plumb line.
- `SW-STRIKE-03` Telemetry chips under the stage, small and secondary: AoA °, Low point (in), Shaft lean °, Weight lead %. Degrees are "Real" numbers, **never the headline** (Coach Marcus criterion 7).
- `SW-STRIKE-04` **Split-Stage Driver vs. Iron Comparator** (Compare mode): two synchronized viewports (stacked top/bottom on mobile, side-by-side on desktop), one scrubber, the same camera preset (default DTL at ground level, zoomed to the strike zone ±12"). Default pair: **Driver +4° sweep vs 7-Iron −4° ball-first strike with divot after the ball**. Each side can be any of the 6 clubs (e.g. 7-Iron vs Putter pendulum). Auto slow-mo (0.25×) through ±50 ms of impact, with a freeze frame at impact that highlights the low-point ticks. One headline only: "Driver sweeps up. Irons hit down." (≤ 15 words).
- `SW-STRIKE-05` Swing stages (the progressive learning path) stay as 8 + 1 checkpoints: Grip, Setup, Takeaway, Half swing (9-to-3), Top, Transition, Impact, Finish, **plus Putting stroke**. Each stage = a camera preset + 3 spatial pins + a Feel/Real card + "Save feel" (to Today, max 2). Progress is shown only as a subtle dot row on the stages, with **no "0/8" counters**.
- `SW-STRIKE-06` Copy corrections (Coach Marcus P2): Stage 3: "Leading edge roughly matches your spine angle." Stage 6 pin 3: "Shaft parallel to the ground and the target line; butt end at or just inside the ball line." The grip rule everywhere: "V's point between chin and trail shoulder."

### 4.6 Spatial pins, popovers, scrubber, ghost (`SW-UI-*`)
- `SW-UI-01` Gold checkpoint pins are anchored to bones (e.g. the lead wrist) and projected each frame. Tapping one opens a **glass popover**: title ≤ 6 words, cue ≤ 15 words, Feel ≤ 12 words, Real ≤ 15 words, plus optional glossary chips.
- `SW-UI-02` A **label collision solver** (greedy + leader lines, re-solved on camera move) keeps pins and labels from overlapping each other or the hands/club hull, and keeps them inside the safe viewport. QA asserts zero overlaps at every checkpoint frame for both viewports (Sam caught off-screen pins in Stages 2/3 and clustering in Stage 4).
- `SW-UI-03` **Magnetic scrubber**: detents at each P-checkpoint (snap within ±3% with a tick), 0.25× / 0.5× / 1× playback, loop toggle, frame-step buttons on desktop.
- `SW-UI-04` **Target vs Mistake ghost:** an emerald target ghost and a vermilion mistake ghost (40% opacity, same rig) are selectable per checkpoint. No purple ghosts, no ghost shown in Target-only mode (Sam's Stage 4/6/8 bug). The ghost legend sits in the sheet, not on the model.
- `SW-UI-05` Toasts auto-dismiss in ≤ 3 s and are cleared on stage change (Sam's lingering "mastered" toast bug).

---

## 5. Fix Tab — Live Physics-Driven 3D D-Plane Ball-Flight Lab

### 5.1 Ball-flight physics module (`FIX-PHYS-*`, `src/lib/dplane.ts`, shared with Grip and Drills)
- `FIX-PHYS-01` Inputs: face° (to target), path°, AoA°, club (dynamic loft, speed preset). **Start line** = `w·face + (1−w)·path` with **w = 0.75 for irons, 0.85 for driver**. **Face-to-path** = face − path. Spin-axis tilt ∝ face-to-path (deterministic coefficient per club, documented). Trajectory is integrated in 3D (gravity + drag + Magnus lift with the tilted spin axis), so curves are real 3D curves, not bezier fakes.
- `FIX-PHYS-02` Invariants (unit tests, run for all 13 faults × RH/LH): `sign(startLine) == sign(face)` when |face| ≥ 1°; `sign(lateral curve) == sign(face − path)`; |face − path| < 0.5° → straight flight. Build fails if any fault violates them (Coach Marcus criterion 1).
- `FIX-PHYS-03` The top-view D-Plane diagram for each fault draws the **target line (white), path arrow (vermilion = fault, emerald = fix) and face line (gold)** at least 2× the current length, labeled with **Face-to-Target** and **Face-to-Path** numbers, plus an RH/LH badge.

### 5.2 Flow (`FIX-FLOW-*`)
1. **Pick your miss**: a 3D range scene (camera behind the golfer) with **13 tappable ghost flights** grouped as *Curves* (slice, push-slice, hook, push-draw), *Straight misses* (push, pull), *Contact* (fat, thin, topped, shank, sky ball) and *Putting* (putt push, putt pull). Each tile has a plain-English name first ("Curves hard right") and the jargon as a chip.
2. **Clues (optional)**: divot (behind ball / out-to-in / none / after ball / in-to-out) and strike mark (heel / toe / low / crown / center), shown as visual tiles (real divot decals and impact-tape images rendered in 3D). An **explicit "Skip clues" button** (≥ 44px).
3. **Result**: the **Fault vs Fix ghost lab** (below).
- `FIX-FLOW-01` **Distinct defaults:** with skipped clues every fault resolves to its own row-1 root cause from §5.3 (the per-fault "most likely"). Unit test: 13 faults → 13 distinct (fault, cause, feel, drills) tuples with skipped clues; Thin ≠ Shank ≠ Push ≠ Topped.
- `FIX-FLOW-02` **Contradiction warning:** a rules table flags impossible or unlikely combos (e.g. Shank + toe strike; Thin + fat divot + center strike; Sky ball + iron club; putt miss + divot clue). It shows an inline vermilion note "These clues don't usually go together — re-check?" with [Change clues] [Continue anyway]. Never silent.
- `FIX-FLOW-03` **Feel Locker (max 2):** "Add feel to Today" when the locker is full opens a swap sheet showing both current feels and a **direct "Open Range" link**.
- `FIX-FLOW-04` No stale demo labels: every label is derived from the current state. Fault and clues are in the URL.

### 5.3 Result screen = "Fault vs Fix" ghost lab (`FIX-RES-*`)
- `FIX-RES-01` Split or overlaid 3D view: the **vermilion fault flight** and the **emerald fix flight** launch together from the same tee, as real physics curves with landing markers. A body view below shows the golfer's **fault pose vs fix pose ghost** at the root-cause checkpoint (e.g. over-the-top at P5–P6).
- `FIX-RES-02` Card: **one root cause** (plain English + chip), "Ignore the noise" (≤ 15 words), **one Feel vs Real**, and **two visual drills** (deep-linked, with an animated 3D preview). Primary CTA: "Add to Today's Range Card".
- `FIX-RES-03` **The 13 canonical fault cards** (`src/content/faults.ts`, from Coach Marcus §5.3; mid-iron, RH):

| Fault | Face° | Path° | Face-to-path | Default root cause (skipped clues) | Feel → Real | Drill 1 | Drill 2 |
|---|---|---|---|---|---|---|---|
| Slice (pull-slice) | −2 (range −2..+2) | −8 (−6..−10) | +6..+10 | Shoulders start the downswing (over the top) | "Swing out to right field, face closed" → path ≈ 0°, face 2° closed to path | Alignment Stick Gate | Split-Hand Release |
| Push-slice | +4.5 (+3..+6) | +1.5 (0..+3) | +4..+6 | Face open at impact (weak grip, no release) | "Trail palm to the ground through impact" → face square to path | Split-Hand Release | Headcover Under Trail Arm |
| Hook / pull-hook | −6 (−4..−8) | −2 (−2..−6) | ≈ −4 | Strong grip + hands flip | "Hold face to sky after impact, chest turns" → face matches path | Lead-Arm-Only Half Swing | Neutral-grip check (2–2.5 knuckles) |
| Push-draw (too much) | +3 (+2..+4) | +8 (+6..+10) | −4..−6 | Hips slide/stall, arms swing right | "Chest finishes left of target" → path back toward 0° | Feet-Together Balance | Alignment gate, inside stick closer |
| Push (straight) | +5 | +5 | 0 | Aim/alignment right, stalled body | "Belt buckle races to target" → face and path both 0° | Alignment stick at feet + target check | Feet-Together Balance |
| Pull (straight) | −5 | −5 | 0 | Shoulders open at address | "Shoulders closed at address" → shoulders parallel to the target line | Stick across the chest at setup | Alignment Stick Gate |
| Fat / chunk | — | — | — | Pressure stays on the trail side | "Finish 90% on lead foot" → low point 3–4" ahead | Towel Behind the Ball | Tees-in-Ground Divot Line |
| Thin / skull | — | — | — | Flip: low point early, club rising | "Hands beat the clubhead; hips stay back" → shaft lean 5–10° | Tees-in-Ground Divot Line | Chair Hip-Depth |
| Topped | — | — | — | Standing up (early extension) | "Chest stays down through impact" → posture held to impact | Chair Hip-Depth | Towel Behind the Ball |
| Shank | — | — | — | Hands/hosel move out toward the ball | "Strike it off the toe" → center strike | **Shank Gate (NEW)** | Chair Hip-Depth |
| Driver sky ball | — | steep | — | Steep downward AoA on driver | "Lead shoulder high, sweep up" → AoA +2–5°, low point behind ball | Driver Spine-Tilt & Tee Height | Pump-and-Go |
| Putt push | +1.5 | ≈ 0 | — | Face open at impact | "Face looks at target whole stroke" → face square to arc | **Putting Gate (NEW)** | Mirror/aim line on ball |
| Putt pull | −1.5 | drifts left | — | Trail hand takes over | "Listen for it to drop; lead wrist flat" → shoulders rock, hands don't | **Lead-Hand-Only Putts (NEW)** / left-hand-low trial | Coin gate 12" ahead |
Clue-driven alternate causes come from Coach Marcus's "likely order" column (e.g. slice + out-to-in divot → over the top; slice + no clue on divot but heel strike → ball position/setup).
- `FIX-RES-04` Physics numbers above are the demo values. Ranges show as a faint band of 5 sample flights (a "your miss lives in this zone" visual).

---

## 6. Drills Tab — Visual Drills & 3:1 Tempo (`DR-*`)
- `DR-01` Grid of drill cards, each with an **animated 3D preview loop** (same rig and club meshes), a plain-English name, a **prop badge row** (icons + words: Towel, Tees ×2, Alignment sticks ×2, Headcover, Chair, Coin, Mirror; or "No props"), a fixes-chip ("Fixes: slice"), and a duration.
- `DR-02` Filters: Contact · Curves · Weight shift · Tempo · Driver · **Short Game** · **Putting**. They wrap on mobile (no clipped scroller).
- `DR-03` Drill detail: 3D demo (play/pause, 1× / 0.5× / 0.25×, Show fault toggle, Face-On/DTL/Overhead), setup in **≤ 3 visual steps** (each a camera keyframe + ≤ 15 words), 3 checkpoints, a rep counter (big ±, ≥ 56px), "Add to Today".
- `DR-04` **Library** = the 14 existing valid drills (rebuilt in 3D, with Coach Marcus's fixes: Alignment Gate checkpoint "face square, path in-to-out → starts near target, draws"; Toe-Up Chip "choke 1–2", lighter grip, open stance") **+ the 3 new ones**:
  - **Shank Gate:** ball + a tee or headcover 1" outside the toe; miss the gate. Animated 3D hosel-vs-toe strike.
  - **Putting Gate:** two tees just wider than the putter head + a coin gate 12" ahead. Animated pendulum.
  - **Lead-Hand-Only Putts:** lead hand only, flat lead wrist, 3-ft putts; option to try left-hand-low.
  - Plus at least 2 more Putting/Short-Game drills: Ladder Lag Putting (3/6/9 ft) and Landing-Spot Towel Chip.
- `DR-05` **3:1 Tempo Metronome** in plain English, **seconds and beats, never frames**: presets **Quick (0.70 s back · 0.23 s down)**, **Smooth (0.80 s · 0.27 s)**, **Easy (0.90 s · 0.30 s)**, **Relaxed (1.00 s · 0.33 s)**, all 3:1. Beats: "Beat 1 = start back · Beat 2 = top · Beat 3 = strike." A synced mini 3D golfer swings to the beat. Audio via WebAudio (sample-accurate scheduling, works with the iOS silent switch caveat noted in the UI), visual pulse ring, haptic via `navigator.vibrate` where supported (Android; iOS gets audio + visual). A putting tempo preset (2:1 or 1:1 back:through rhythm, ~0.6 s each) is included.

---

## 7. Clubs Tab — First-Club Buyer & Real Deals Engine (Sam + Coach Marcus)

### 7.1 Fitting wizard (`CL-FIT-*`, 5 taps max, every answer a visual tile)
Height (with an off-the-rack range of 5'7"–6'1" flagged; outside it → "ask for ±½" length + lie check"), handedness (inherits RH/LH), set type (Men's / **Women's** / **Senior** / Junior), speed proxy (7-iron carry or "never hit one" → assume Regular for men, Ladies/Senior for others), hand size (glove size → **grip size**: Undersize / Standard / Midsize; also nudges the grip-style recommendation), budget slider $200–$1,200.
- `CL-FIT-01` **Flex & shaft auto-wiring:** wizard output sets flex (table below) and **graphite vs steel** (graphite irons for seniors, women, slower speed or joint pain; steel for faster/stronger players), and **instantly re-filters every pick** in all 3 builders. The "Regular flex fits most…" copy is driven by the result (Sam's stale-copy bug).

| Driver speed | 7-iron carry | Flex |
|---|---|---|
| < 75 mph | < 120 yd | Ladies / Senior (L/A) |
| 75–90 | 120–150 | Senior / Regular (A/R) |
| 90–100 | — | Regular |
| 100–110 | 150–170 | Stiff |
| > 110 | — | X |
Quick tempo → one step firmer; smooth tempo → stay softer.

### 7.2 Visual Bag Builder (`CL-BAG-*`)
- `CL-BAG-01` An interactive 3D bag holding real club-head models (the shared Clubs viewer): 460cc driver, 5W/4H, 6–9 cavity-back irons, PW 45° + 56° SW (10–14° bounce), mallet putter (33–35"). Tapping a club → an orbitable head + loft fan + **realistic carry band** (Driver **150–200 yd beginner men; 110–160 women/juniors/seniors**) + "why this club" ≤ 15 words. **No "FORGIVENESS" meter on the bag.** A forgiveness rating appears only on individual heads, as a 3-dot scale with a glossary chip.
- `CL-BAG-02` **Head comparator:** cavity-back vs blade (side by side, sole width, top line, offset), 460cc driver vs fairway vs hybrid vs putter (mallet vs blade). Real silhouettes from the 3D models.
- `CL-BAG-03` **"Skip for now" card** (with crossed-out 3D heads): 3-wood (→ 5W or 4H), 3/4/5 irons (→ 4H/5H), 60° lob wedge (→ the 56° does it all), driver lofts under 10.5°, blades/muscle-backs, Stiff/X flex unless speed is proven.
- `CL-BAG-04` Driver timing: "Buy after consistent 7-iron and hybrid contact (typically month 1–2); tee off with the hybrid until then." It is identical on every screen.

### 7.3 Three genuinely distinct builders (`CL-BUILD-*`)
| Mode | What it does | Must differ by |
|---|---|---|
| **Smart Used Build** | Assembles a 9–10 club bag from 2–6-year-old Max/SGI/HD models (Ping G400/G410/G425, TM SIM/SIM2 Max, Callaway Rogue/Rogue ST Max/Mavrik Max, Cobra F-Max/LTDx; Cleveland CBX/Smart Sole 56°; Odyssey White Hot / Stroke Lab mallet) at verified used prices | Itemized used picks, each with its own verified price + source |
| **New Boxed Set** | Ranks complete boxed sets within budget: Callaway Strata → Wilson Profile SGI / Tour Edge Bazooka/Hot Launch → Callaway Edge (Costco benchmark) → Cobra Fly-XL / TaylorMade RBZ SpeedLite | One set per card, retailer-verified price, what's in the box |
| **Custom Piece-by-Piece** | The user fills each slot (Driver, 5W/4H, irons, wedges, putter) by picking new or used options per slot; a running total vs budget; the wizard's flex/shaft is pre-applied | User-driven slot picking, never auto-equal to Smart Used |
- `CL-BUILD-01` Unit test: for every budget step, the three modes return different item sets (by ID).
- `CL-BUILD-02` **Brand/model cards are interactive:** tap a chip → a model sheet (3D head or a verified product image link, years to target, which version to buy "Max/SGI/HD/D", fair used price band, live verified deals, red flags). No dead chips.

### 7.4 Fair-Price Checker (`CL-PRICE-*`)
- `CL-PRICE-01` One shared price model (`src/content/prices.ts`) feeds **both** the checker and all builders: price band by model × age × condition, built from the verified listings (§7.5). The builders can't list a price outside the checker's band for the same model/age/condition (unit test). This fixes Sam's $125-G400-vs-$221–$299 contradiction and the $220 M4-irons mismatch.
- `CL-PRICE-02` Verdict tiles: Steal / Fair / High / Walk away, with the 6-point inspection checklist (keep) and red flags.

### 7.5 Verified Deals (`CL-DEAL-*`)
- `CL-DEAL-01` Schema per deal: `{ id, model, category, condition, flex, hand, priceUSD, source, url, verifiedAt (ISO with ET offset), verifiedBy, note }`. UI shows "Verified Dec 18, 2026" on every price. Deals older than **14 days** grey out automatically with "Price may have changed".
- `CL-DEAL-02` Before launch, Dev **manually verifies in a real browser** at least: 1 verified price for every model in the Smart Used Build, every boxed set in New Boxed Set, and 3 putters + 3 wedges, from at least 4 different marketplaces. Screenshot evidence goes in `/workspace/beginners-tee-qa/deals/`. **No unverified price ships.**
- `CL-DEAL-03` No affiliate parameters (NN-8). The links are plain.

### 7.6 Link engine (`CL-LINK-*`)
- `CL-LINK-01` Each marketplace has a **tested URL builder** in `src/lib/marketplaces.ts`, with category applicability (e.g. **Costco only for complete boxed sets, never wedges/putters**).
- `CL-LINK-02` Known broken today: **Callaway Pre-Owned** (`/search?q=` → 404 per Sam; Ace's automated fetch got a 429 bot checkpoint, so verify in a real browser and switch to working category/product URLs); **GlobalGolf** (`/search/?q=` renders "no results" because the query is dropped; find the working search parameter or use category URLs); **Costco** (keyword search hangs; link to the specific product page of the Callaway Edge set, verified). Working per Sam: 2nd Swing, SidelineSwap, eBay (re-verify).
- `CL-LINK-03` `scripts/check-deals.mjs` (run in QA): headless Chrome opens **every** outbound URL in the deals and marketplace data and fails on 404, an empty or "no results" page, an empty search box value, or a load > 10 s. Results go to `qa-report.json`. Bot-checkpoint pages are marked "manual verify required" and must have a manual verification screenshot.

---

## 8. Range Tab — Session Tracker (`RG-*`)
- `RG-01` **Today's Range Card** first, above the fold: the 2 Feels + 2 Drills from `bt.v3.today` as big tappable cards with their 3D mini previews. Empty state: "Pick 1 miss in Fix to build today's card" + a [Go to Fix] button. **No fake data.**
- `RG-02` **Clean Strike Logger:** a top-down **dispersion target** (fairway-style ellipse with a center line and 10-yd rings) on the alabaster surface; tap where the ball finished → a dot (emerald inside the target zone, vermilion outside), plus a contact quick-tag (Pure / Fat / Thin / Topped / Shank) as neutral segmented chips, **not candy buttons**. Undo, a ball count, club tag (inherits the global club).
- `RG-03` Stats appear **only after ≥ 1 saved session**: dispersion ellipse, % inside target, contact mix, and a trend sparkline over the last 10 sessions. **Zero sessions = no stats, no "1 session · 40% pure"** (Sam's bug).
- `RG-04` **First-Round Cheat Card** (`#cheat-card`): 6 visual rules (ready golf, double-par pickup, honors, where to stand, pace, etiquette), each an icon + ≤ 15 words + glossary chip. A "Full-screen on the course" mode (high-contrast, one rule per swipe).
- `RG-05` Data stays in localStorage (`bt.v3.sessions`), with a JSON export/import button. Versioned migration from the v2 keys or a clean reset (no crashes on old data).

---

## 9. Unified Acceptance & Sign-Off Gate

> **The bar, stated plainly:** Dev must pass **ALL 21 critic criteria (7 Jony + 7 Coach Marcus + 7 Sam)** plus **every QA gate in §9.4**, proven with **both 390×844 iPhone and 1440×900 desktop screenshots of every primary screen and state**, with no shortcuts. **Failing even one criterion is a rejection**: the build goes back for another loop, with the failing IDs listed. Partial credit, "close enough" and "fix it next release" don't exist. Ace signs off only after all three critics have independently passed every one of their 7 criteria in writing.

### 9.1 Jony — Visual & UX (7 — LOCKED by Jony)
1. **Real sculpted 3D:** The golfer, hands, clubs, and ball are smoothly skinned, anatomically proportioned WebGL PBR meshes (matte clay/linen figure, brushed metallic clubheads/shafts, dimpled ball, three-point studio lighting, soft contact shadows under both shoes and ball on a clean matte practice mat). Distinct 3D clubhead silhouettes for Driver (460cc + tee), FW/Hybrid, Cavity-Back Iron, Wedge, and Mallet Putter. Zero capsules, rigid segmented primitives, stick figures, flat unlit shaders, wireframes, or neon grids anywhere—including fallbacks.
2. **Restraint & instrument-first framing:** Every primary tab opens directly to its live interactive visual instrument above the fold on both 390×844 and 1440×900 (no marketing hero banners, no redundant header CTAs, no stacked SaaS card walls, no candy-colored button grids). No text block over 2 lines at 390px; cues ≤ 15 words, feels ≤ 12; at most one editorial Fraunces moment per screen; zero mono eyebrows, zero vanity counters, zero emoji.
3. **System fidelity:** Strictly §3.2 tokens (studio slate/pine on the 3D stage only, `#F8F7F4` light surfaces, `0.08` hairlines, `#1B8A5A` / `#D9483B` semantics, tokenized elevation and radii); Inter with `tabular-nums`; WCAG AA contrast (≥ 4.5:1 text, ≥ 3:1 UI) across both dark HUD and light surfaces; **zero inline `style=`**.
4. **Mobile-first ergonomics:** 5 bottom tabs max with `env(safe-area-inset-bottom)` compliance; every interactive target ≥ 44×44 CSS px at 390×844; persistent global club switcher accessible on-stage; primary playback/camera/fault controls in the thumb zone; zero clipped horizontal scrollers or truncated labels at 390px.
5. **Spatial clarity & fault legibility:** Zero label/pin collisions and zero HUD-over-model overlaps at every checkpoint frame and camera angle; glass popovers anchored cleanly to the body; in Compare / vs Mistake mode, crisp figure-ground separation between ideal and translucent vermilion fault silhouettes with perimeter-pinned HUD readouts that never obscure feet, hands, or clubhead.
6. **Physical gesture & motion craft:** Clean orbit-vs-scroll isolation with 1-tap orbit reset; spring-damped camera transitions (300–450ms) and smooth morphing when switching clubs or grip strength (no snapping/teleporting); magnetic scrubber detents at key checkpoints; steady 60 fps on target devices; strict `prefers-reduced-motion` support (all WebGL/canvas loops pause cleanly at address/checkpoint while manual scrubbing remains 100% responsive).
7. **Grip macro craft (3× zoom, 360° orbit):** Across all 7 grip variants × Weak/Neutral/Strong, the 3D hands hold up at 3× zoom with distinct phalanges, thumb pads, visible knuckle ridges, nails, lead-hand glove seam/logo, subtle pressure-zone glow on active fingers, crisp non-cluttering V-angle sightlines, readable cutaway shaft showing diagonal finger-crease vs palm, and **zero** mesh clipping or finger-through-shaft interpenetration.

### 9.2 Coach Marcus — Biomechanics (7, verbatim from his audit §8)
1. **Ball-flight physics:** every flight starts where the face points and curves by face-to-path; the diagrams show both numbers and agree with the drawn flight (automated sign tests).
2. **Anatomically correct grips:** fingers and thumbs drawn; lead diagonal through the fingers; trail lifeline over the lead thumb; Interlock/Overlap/Ten-Finger picker; knuckle counts and V directions per the table; strength = hand rotation around a fixed shaft; putter = palms/lifeline with thumbs down the flat.
3. **Six club setups** (Driver, FW/Hybrid, 7-Iron, Wedge, Chip, Putter) with ball position from the lead heel, stance width, weight split, spine tilt, shaft lean, tee height; labels match the geometry; honest scale.
4. **Club-specific strike:** driver visibly upward with the low point behind the ball; irons/wedges down, ball first, divot after the ball; fairway woods brush; the putter a shoulder pendulum with zero wrist breakdown.
5. **Every fault card** = flight + face/path diagram + 1 root cause + 1 Feel vs Real + 1–2 visual drills, for all 13 faults.
6. **Handedness:** RH/LH mirroring on all directional visuals.
7. **Teaching voice:** max two feels, Feel vs Real on every checkpoint, no dense jargon, degrees as small "Real" numbers, never headlines.

### 9.3 Sam — Beginner clarity & confidence (7 — LOCKED by Sam)
1. **I can see and copy my grip without guessing:** 3D close-up showing every finger, thumb, and lead-vs-trail hand clearly; Interlock / Overlap / Ten-Finger picker; Weak / Neutral / Strong visibly rotates the actual hands around the shaft; palm-open / pressure view showing the diagonal finger line (not baseball-bat palm) + plain grip-pressure cue; dedicated putter grip showing palms-facing / thumbs-down-the-flat difference; zero clipped labels.
2. **I know exactly where to stand and place the ball:** To-scale overhead setup for all 6 clubs with foot alignment lines, stance width, **distance from the ball**, weight split / driver spine tilt, tee vs. turf, and plain-English foot landmarks ("inside left heel", "center")—switching clubs makes every shift unmistakable at a glance.
3. **I get driver vs. iron in 5 seconds—plus putting:** Split-stage compare makes impact unmistakable without reading: visible low-point ground marker (behind ball for driver sweep vs. after ball/divot for iron compression), tee height vs. turf, and a 1-line Feel cue each; dedicated Putting section with a shoulder-pendulum visual and at least 2 putting drills (start-line + distance control).
4. **Zero "wait, what?" moments from second one:** First-10-second screen has zero unexplained progress counters ("0/8", "0/2 Feels locked") or insider badges ("3:1 TEMPO", "PURE 37%"); plain English leads everywhere; no P-codes, DTL, or "frames" as headlines; every jargon term is a tap-to-define chip written in everyday English (≤ 20 words, zero recursive golf jargon).
5. **Fix matches what I actually saw and gives an honest answer:** Miss cards lead with plain-English ball behavior ("Low screaming line drive" before "Thin / Skulled") + large high-contrast flight arcs; visual divot/strike clue illustrations; distinct default root causes for every miss when clues are skipped; real Skip button; contradiction warning when clues clash with the miss; direct Range link when Feel Locker is full.
6. **I trust the Clubs tab enough to spend $300–$600 today:** Zero broken links (incl. Callaway Pre-Owned, GlobalGolf, Costco); real club visuals; date-stamped verified prices synced with the fair-price checker; **explicit graphite vs. steel shaft guidance**; flex/fit wizard visibly updates recommended picks; interactive brand/model chips calling out exact forgiving versions to buy ("Max/HD/SGI") vs. Tour/blade versions to avoid; 3 genuinely distinct builders.
7. **It's one-handed, range-ready on my phone:** Today's Range Card (2 feels + 2 drills) up front in 1 tap, high-contrast outdoor readability, big thumb-zone shot logger, labeled drill props, tempo in seconds/beats, zero clipped rows at 390px, and a clean empty state (zero fake stats before a saved session).

### 9.4 Dev — Engineering QA gate (all automated, all must be green)
| Gate | Rule |
|---|---|
| Q1 Viewports | Headless Chrome screenshots at **390×844 (DPR 3)** and **1440×900 (DPR 2)** of every route and every key state: Swing × 6 clubs × {Swing, Grip (each of 7 grip styles + W/N/S), Setup, Compare}; Fix (pick, clues, contradiction warning, all 13 results); Drills (grid, each new drill, metronome running); Clubs (wizard, 3 builders, head comparator, deal sheet, checker); Range (empty, logging, saved stats, cheat card); RH and LH for every directional screen. Saved to `/workspace/beginners-tee-qa/v3/<build-sha>/`. |
| Q2 Console | **Zero console errors and zero warnings** on every route (incl. WebGL context, 404 assets). |
| Q3 Overflow | Zero horizontal overflow (`scrollWidth ≤ clientWidth`) on every route at both viewports. |
| Q4 Tap targets | Every interactive element ≥ 44×44 CSS px at 390×844. |
| Q5 Collisions | Pin/label/HUD collision checker passes at every checkpoint frame in both viewports. |
| Q6 Physics | `dplane.test.ts` sign invariants pass for 13 faults × RH/LH; distinct-default test; builder-distinct test; price-band consistency test. |
| Q7 Copy | Word-count tests (cue ≤ 15, feel ≤ 12, glossary ≤ 20); glossary-coverage test (no listed term as raw text in rendered DOM). |
| Q8 Links | `check-links.mjs` (internal) + `check-deals.mjs` (every outbound URL) green; manual-verify screenshots for any bot-checkpointed site. |
| Q9 Perf | Lighthouse mobile: Performance ≥ 85, Accessibility ≥ 95, Best Practices ≥ 95; 60 fps trace (≤ 5% dropped frames over a 10 s swing loop) at both viewports in a GPU-enabled run. |
| Q10 Hygiene | `grep -r 'style="' src` = 0; no JetBrains Mono/Space Grotesk in deps; `.github/` not committed; sitemap = the 6 routes; robots.txt points to the github.io sitemap; README updated; `MONETIZATION_ENABLED=false`; 3D asset licenses listed on `/about/`. |

### 9.5 Build loop
1. Dev posts a **build plan** within the first loop: milestones, asset pipeline, any technical blocker with a proposed solution. Ace approves; no silent cuts.
2. Milestones (each ends with a deploy to gh-pages + QA report + screenshots): **M1** Studio + rigged golfer + club switcher + Setup mode · **M2** Grip Studio (all 7 grip variants + strength + heatmap) · **M3** per-club strikes + split-stage compare + putting rig · **M4** Fix D-Plane lab + 13 cards · **M5** Drills + metronome · **M6** Clubs engine + verified deals · **M7** Range + polish + full QA gate.
3. After each milestone, Ace routes screenshots + the live URL to Jony, Coach Marcus and Sam. Each returns **PASS/FAIL per criterion with IDs**. Any FAIL → it goes back to Dev the same day.
4. Final sign-off = 21/21 PASS + Q1–Q10 green on the same build SHA.
