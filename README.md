# The Edge Academy website

React 19, TypeScript and Vite website for pharmaceutical capability development, with an ACC digital-edition page and a separate synthetic payment/access test harness.

Current priority is the product-purchase funnel, beginning with ACC. Article/publication and research-library development are deferred; no publications are required for the initial release and existing research pages retain honest empty states.

**Release status: HOLD.** Real purchases are disabled. With the separate TEST service configured, checkout creates PostgreSQL-backed orders at ₦7,500 NGN, redirects to Paystack TEST and verifies payment server-side. Without that service it stays disabled. Protected delivery, production identity, DRM, refunds and customer support remain unfinished. The contact form prepares an email draft in the visitor's email app; the website does not submit or store enquiries. Progress-update forms remain local previews. See [production checklist](checklist.md), [scope](scope.md) and [release gates](technical/gates.md).

Contact and footer offer email to `delealao.chcl@gmail.com`. The form validates details and opens a mailto draft with a subject and body; it also provides a copyable draft if no mail handler is configured or the message exceeds a client's URL limits. Automatic server delivery is deferred. Opening a draft does not establish sending or receipt; no email service is needed for this chosen flow.

## Development setup

Use Node **22.20.0** (`.nvmrc`) and pnpm **11.15.1** (`package.json`). pnpm is the canonical installer; commit `pnpm-lock.yaml` when dependencies change. Do not generate a competing npm lockfile.

```sh
nvm install
nvm use
corepack pnpm install --frozen-lockfile
corepack pnpm run dev
```

If pnpm is already installed at the declared version, `pnpm` can replace `corepack pnpm`. Vite prints the local URL, normally `http://localhost:5173`. It is a development server, not a production deployment.

On this workstation, if Node is absent from the shell PATH, select it with `nvm use` or prepend `/home/sodiq/.nvm/versions/node/v22.20.0/bin` for the command.

## Checks

```sh
pnpm run lint
pnpm run build
pnpm run test:server
pnpm exec playwright install chromium
pnpm run test:browser
```

`pnpm run test:all` runs lint, build, synthetic server/boundary tests and browser regressions. Install Chromium first. On Linux, `pnpm exec playwright install --with-deps chromium` can install browser system dependencies as well. If required, use an installed browser through `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/absolute/path/to/chrome`.

Backend tests require permission to bind disposable loopback HTTP servers and write temporary synthetic ledgers. Browser tests start and stop their own Vite server on `127.0.0.1:4173`; keep that port free. `listen EPERM` indicates an environment restriction, not a passing or skipped test. Generated browser output and private `.env` files are ignored by Git.

CI is deferred at the user's request; no workflow is configured. Run the commands above locally for each relevant change. Revisit automated checks later under E09 in [checklist.md](checklist.md).

## Application structure

- `src/main.tsx` mounts the app; `src/App.tsx` currently selects routes by pathname.
- `src/sections/` contains page sections; `src/components/` contains shared components. Use `{Name}/index.tsx` and `style.module.css` for new components.
- Pages formerly embedded in `App.tsx` now live in named section folders. Shared `PageLayout` provides navigation/footer, `PageFrame` adds the standard introduction, and `CapabilityList` renders the repeated capability portfolio.
- `src/content/` contains shared capability content.
- `src/App.css` and `src/index.css` contain app/global styles.
- `public/` contains publishable static assets only. Protected masters and private records must never be placed here or in `dist/`.
- `server/` contains the TEST-only HTTP API, Paystack adapter, ledger, exports and synthetic tests.
- `tests/browser/` contains Playwright regressions; `technical/` contains evidence, operations and acceptance records.

Core routes: `/`, `/about`, `/capability-solutions`, `/capability-solutions/psr-capability-system`, `/intellectual-assets`, `/intellectual-assets/esesa`, `/intellectual-assets/art-of-clinical-conversations`, `/research-insights`, `/evidence` and `/contact`. `/checkout` supports configured TEST payments only; legal routes remain approval placeholders. The checkout service serves built frontend routes from the same origin.

## ACC Paystack TEST checkout

This is separate from the synthetic harness below. Copy `server/checkout/.env.example` to the ignored `server/.env.checkout.local`, provide a dedicated PostgreSQL `DATABASE_URL`, the authorised TEST key and `CHECKOUT_ENABLED=true`. Use example buyer details only. Start `pnpm run checkout:dev` (localhost:8788), then `pnpm run dev` (normally localhost:5173). Vite proxies `/api/checkout` to the checkout service. Migrations run automatically; buyer details are persisted only after the separate Continue to Paystack TEST action.

For integration tests, set `CHECKOUT_TEST_DATABASE_URL` to a disposable PostgreSQL database whose name ends in `_test`, then run `pnpm run test:checkout`. Tests create/drop isolated schemas. This database suite is separate from `test:all`; browser tests use provider/API fixtures and make no real payments.

See [Render staging setup](technical/render-checkout-setup.md) and [TEST verification](technical/checkout-verification-2026-11-15.md). No staging resources have been created on Render. Real Paystack TEST initialization succeeded locally; an actual paid TEST loop and public webhook acceptance remain outstanding.

## Synthetic backend

No Paystack account is required for local tests: provider calls are mocked and the default adapter fails closed. Start the optional loopback harness with `pnpm run test:server:start`; see [technical setup](technical/README.md) and [runbook](technical/runbook.md) before using it. Its default fixture amount is distinct from the stated public ACC price.

Never expose the harness publicly, enable live keys, or replace missing protected delivery with a public PDF. Real Paystack TEST execution requires authorised account access and a separately approved staging/webhook environment. Credentials belong in secure runtime configuration, not source, chat or client bundles; [config-template.env](technical/config-template.env) contains names and safe defaults only.

## Source and readiness records

The [document index](technical/document-reference-index.md) links the four current Academy/ACC handoffs. Older mission/service PDFs describe the previous consulting direction; resolve conflicts using the approved current scope rather than silently combining the brands.

Use [checklist.md](checklist.md) to track implementation, [blockers](technical/blockers.md) for external inputs, and the dated verification records for exact local results. Local checks do not replace actual Paystack/reader acceptance or the five source gates. Public release requires the documented written approval.
