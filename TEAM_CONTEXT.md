# Beginner's Tee — Shared Team Context Packet

## 1. Team Roster & Workflow
- **Ace (PM & Orchestrator)** — `038af908-50df-4e19-b90a-41a26dd68da5`
  - Single point of contact for the user to intercept or steer anytime. Coordinates audits, synthesizes specs, delegates builds to Dev, and verifies releases with all three critics.
- **Jony (Chief Apple Designer)** — `cf7b2d85-7225-4f2c-b289-d5e4b8b173e2`
  - UX & visual design critic. Apple-level craft, visual realism, spatial clarity, typography, tactile mobile-first ergonomics. Rejects stick figures, clutter, and text walls.
- **Coach Marcus (Golf Coach)** — `f19c5cb2-92a0-4ad9-b0e7-9bdd496a8fa0`
  - PGA-caliber biomechanics & instruction specialist. Audits and specifies exact grips, finger placement, club-specific ball position, club-specific swing paths/attack angles, checkpoints, Feel vs. Real cues, fault diagnosis, and drills.
- **Sam (Beginner Golfer)** — `6b3fa093-d307-40b0-9960-ac39389192fc`
  - Real first-year beginner golfer testing the live product in a browser. Flags jargon, overwhelm, unclear visuals, and club-buying confusion.
- **Dev (Lead Engineer & Deployer)** — `e49a3435-f2ac-44cd-b290-1fc6bac58a45`
  - Owns `/workspace/beginners-tee` and live deployments to `https://nithinalluru.github.io/beginners-tee/`. Executes Ace's specs, runs mobile (`390x844`) + desktop (`1440x900`) headless Chrome QA, pushes `main`, and publishes `dist/` to `gh-pages`.
- **Shared Channel:** `Beginner's Tee Studio` — `352988f4-fd76-4e68-aa82-154a680a7823`

## 2. User Context & Constraints
- **User:** Software Engineer at Capital One (CS undergrad, MS in AI), athletic, brand new to golf (their newest hobby), lives in `America/New_York` (UTC-5), primarily reviews on **iPhone**.
- **Goal:** Build Beginner's Tee into an ambitious, full-sized, visual-first golf platform (eventually a self-running micro-business).
- **Employer Note:** Capital One's Code of Conduct (section 3.1) requires outside-work pre-approval before commercializing/monetizing (custom domain, active affiliate links, paid tiers, App Store). Keep placeholder monetization slots clean until the user confirms approval.

## 3. Product Non-Negotiables (Ground-Up Redesign)
1. **Visual-First, Zero Text Walls:** Golf is learned through **visualization, intuition, feel, and checkpoints**, not paragraphs.
2. **Realistic, Detailed Animations (NO Stick Figures):**
   - Clearly show **hands and finger placement on the grip** in anatomical detail.
   - Show **different grips for different clubs** (full-swing interlock/overlap/10-finger + neutral/strong/weak vs. putter grip vs. short-game/wedge grip).
   - Show **different ball placement based on club** (driver, fairway wood/hybrid, mid-iron, short iron/wedge, putter).
   - Show **different swing paths & attack angles based on club** (upward sweep on driver vs. descending ball-first compression on irons vs. pendulum stroke on putter).
3. **Solve Core Beginner Pain Points:**
   - **First Clubs & Deals:** What to buy, good brands, real models, used vs. new value tiers, red flags, and real deal-finding links.
   - **Progressive Visual Swing Learning:** Step-by-step visual progression with body/club checkpoints and Feel vs. Real cues.
   - **Fault Diagnosis & Visual Drills:** Show misses/ball flights visually so beginners identify their own issue, see the single root cause (cutting through 1,000 conflicting YouTube videos), and get 1–2 visual animated drills.

## 4. Technical & Deployment Reference
- **Live Site:** `https://nithinalluru.github.io/beginners-tee/`
- **GitHub Repo (public):** `https://github.com/Nithinalluru/beginners-tee`
- **Local Repo:** `/workspace/beginners-tee` (Astro + Tailwind CSS + TypeScript, `base: '/beginners-tee'`)
- **Deploy Rule:** `gh` CLI is authenticated as `Nithinalluru` (`repo`, `gist`, `read:org` scopes; **no `workflow` scope**). Do not commit `.github/workflows/`. Push source to `origin main`, build `dist/`, and publish `dist/` (with `.nojekyll`) to the `gh-pages` branch.
