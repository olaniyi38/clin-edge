# AGENTS.md

Guidance for Codex and other coding agents working in this repository.

## Repository Shape

- This is a Vite React landing-page project for a pharmaceutical business consulting and services company.
- The app uses React 19, TypeScript, Vite, ESLint, and `react-icons`.
- `src/main.tsx` is the client entry point and renders the root React app.
- `src/App.tsx` currently owns the page UI.
- `src/App.css` contains app-level styles.
- `src/index.css` contains global styles, root variables, base typography, and document-level layout.
- `src/assets/` contains general app assets.
- `src/missionAssets/` contains source brand materials, service PDFs, testimonials, and supplied visual assets.
- `mission.md` is the distilled brand and content reference. Read it before changing landing-page copy, page structure, service messaging, or visual direction.
- `public/` contains static files served from the site root.
- each section will live as a component and will live inside `src/sections`
- put reusable components in `src/components`
- each component or section will live as a `{Name}/index.tsx` alongside `{Name}/style.module.css`

## Brand Context

- The company serves small and medium pharmaceutical companies.
- Its positioning is pharmaceutical business consulting for growth, innovation, capability-building, product and brand development, workforce readiness, and regulatory support.
- The core promise is helping under-resourced or underperforming pharma companies become competitive, resilient, compliant, and growth-ready.
- The tagline is `Innovation Empowering Impact`.
- Keep messaging strategic, credible, practical, and specific to the pharmaceutical sector.
- Avoid generic SaaS, startup, wellness, hospital, or consumer-health positioning unless the user explicitly changes the direction.

## Source Material

- Use `mission.md` as the primary working reference.
- If deeper context is needed, read:
  - `src/missionAssets/Mission and Vision Statements.pdf`
  - `src/missionAssets/Brand Narrative Framework.pdf`
  - `src/missionAssets/OurServices1Pha.pdf`
  - `src/missionAssets/Testimonial.pdf`
- Prefer source-grounded copy over invented claims.
- Do not add statistics, client names, certifications, regulatory guarantees, or clinical claims unless they appear in the provided source materials or the user supplies them.

## Code Style

- Prefer simple, explicit React and TypeScript.
- Keep landing-page content in clear arrays or constants when sections repeat, such as services, metrics, testimonials, navigation links, or process steps.
- Use meaningful names tied to the domain, such as `servicePillars`, `brandPromise`, `regulatoryHighlights`, or `consultingOutcomes`.
- Keep components small enough to scan. Split out components when a section becomes complex or repeated.
- Avoid large inline expressions in JSX. Move non-trivial copy, lists, class composition, and event handlers into named variables or helpers.
- Add comments only when they explain intent or protect a non-obvious brand, accessibility, or layout decision.
- Keep edits scoped to the requested feature. Do not refactor unrelated template code unless it blocks the landing-page work.

## Design Direction

- Build the actual landing page experience as the first screen, not a placeholder or marketing explanation about the app.
- The first viewport should clearly signal pharmaceutical business consulting and the company’s growth-catalyst positioning.
- Use professional, credible, consulting-oriented visuals. Avoid generic template art, Vite/React demo imagery, and decorative visuals that do not support the pharma consulting story.
- Keep the page polished on mobile and desktop. Text must not overlap, overflow buttons, or depend on viewport-width font scaling.
- Use restrained, business-appropriate color and spacing. Avoid one-note palettes and overly decorative card-heavy layouts.
- Make service sections outcome-led and specific, especially for:
  - Pharma Brand Revitalisation
  - Pharma Workforce Strategy Consulting
  - Strategic Skills Development
  - Product And Brand Evolution
  - Pharma Regulatory Advisory
- Use accessible HTML structure, meaningful `alt` text for informative images, and keyboard-visible focus states.

## Workflow

- This checkout may not be a Git repository. If `git status --short` fails, continue without Git assumptions.
- Do not edit generated output such as `dist/`, `node_modules/`, or Vite cache files.
- Use `rg` or `rg --files` for searching.
- Use `apply_patch` for manual file edits.
- After code changes, run the relevant checks when feasible:
  - `npm run lint`
  - `npm run build`
- If building or previewing the landing page, start `npm run dev` and report the local URL.

## Package Scripts

- `npm run dev` starts the Vite dev server.
- `npm run build` runs TypeScript build mode and Vite production build.
- `npm run lint` runs ESLint.
- `npm run preview` serves the production build locally.
