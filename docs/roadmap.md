# Build tooling roadmap: react-scripts -> Vite, then React bump

Status: planning. Not started. Verified facts as of 2026-11-28.

## Why

- CRA (`react-scripts`) is deprecated and unmaintained (sunset announced Feb 2025).
- `npm audit` reports 39 remaining vulnerabilities after `npm audit fix` (10 low, 5 moderate, 21 high, 3 critical). Every one traces to react-scripts' pinned webpack-dev-server / sockjs / uuid / webpack-dev-middleware stack. The only "fix" `npm audit fix --force` offers is `react-scripts@0.0.0`, which is a broken stub — do not run it.
- The mocha test suite (272 tests), TSLint, and `tsc --noEmit` do NOT depend on react-scripts; they survive the migration untouched.

## Phase 1 — Vite migration (no behavior change)

Goal: same SPA, same React 17, same tests, maintained build tool. Keep the production output directory as `build/` so the Dockerfile and `server/prod.ts` (`--staticDir /app/build`) stay unchanged.

Steps:

1. `npm uninstall react-scripts`; `npm install -D vite @vitejs/plugin-react` (+ `vitest` later, not needed for Phase 1 since tests run under mocha).
2. Create `vite.config.ts`:
   - `plugins: [react()]`
   - `build.outDir: 'build'` (keep Dockerfile/prod.ts unchanged)
   - `server.proxy` if a dev proxy is needed (check `docs/dev_setup.md` / package.json `proxy` field — none currently present)
3. Move `public/index.html` to repo root; delete `%PUBLIC_URL%` prefixes (`/images/...`, `/manifest.json`); add `<script type="module" src="/src/index.ts"></script>` (entry is `src/index.ts`, which imports `./assets/ts/app`).
4. Env vars: `REACT_APP_SERVER_CONFIG` -> `VITE_SERVER_CONFIG` in `src/assets/ts/constants.ts` (`process.env.REACT_APP_SERVER_CONFIG`) and in the Dockerfile build step (`REACT_APP_SERVER_CONFIG=... npm run build`). Read via `import.meta.env.VITE_SERVER_CONFIG` (Vite does not populate `process.env` for client code except `NODE_ENV`). Update `docs/deployment.md` and `docs/dev_setup.md` accordingly.
5. `src/react-app-env.d.ts` (`/// <reference types="react-scripts" />`): replace with a `vite-env.d.ts` (`/// <reference types="vite/client" />`).
6. `process.env.NODE_ENV` usages in `src/plugins/{daily_notes,marks,tags,deadlines}/index.tsx`: Vite statically replaces `process.env.NODE_ENV` in production builds, so these keep working — verify after build; if anything looks off, switch to `import.meta.env.PROD`.
7. package.json scripts: `start` -> `vite`, `build` -> `vite build` (keep `typecheck` separate), `test` unchanged (mocha). Remove `eslintConfig`/`browserslist` only if Vite/tslint don't need them — browserslist is still fine for Vite's default target handling; keep if sass/autoprefixer needs it.
8. `.npmrc` legacy-peer-deps stays (React 17 peer conflicts).
9. Dockerfile: build stage runs `vite build` (via `npm run build`) with `VITE_SERVER_CONFIG='{"socketserver": true}'`; final stage copies `build/` unchanged. Keep `postinstall` (`scripts/fix-firebase-source-maps.cjs`) — firebase 8 stays in Phase 1.
10. Verify: `npm run verify`, `CI=true npm run build`, `npm audit` (expect clean of the react-scripts dev stack; remaining findings should be limited to production deps), Docker build if possible.

Rollback/notes:
- `react-app-env.d.ts` may also be referenced elsewhere — grep before deleting.
- react-color, katex, jquery, sass, firebase 8 — all unaffected by the build tool swap.
- No Next.js / framework migration: the app is a client-side SPA; Next.js would add SSR/routing machinery it does not need.

## Phase 2 — React bump (separate PR)

Goal: React 17 -> 18/19, done only after Phase 1 is green.

1. Bump `react`, `react-dom`, `@types/react`, `@types/react-dom` (currently `^17.0.1` / `^16.14.2` / `^16.9.10`).
2. Check peer-dependency fallout: `react-color@^2.19.3` (peer React `^15||^16||^17` — likely needs replacement or a fork/override; it is also effectively unmaintained), `@types/react-color`.
3. React 18: enable `createRoot` in `src/assets/ts/app.tsx` (check current `ReactDOM.render` call site). React 19 additionally: remove `defaultProps` on function components (grep for it), check string refs / legacy context.
4. Replace or keep react-color deliberately — do not silently keep an unmaintained, React-17-only color picker; a replacement or documented override decision is part of the bump.
5. Verify: `npm run verify` (272+ Mocha tests), `CI=true npm run build`, manual smoke test (login/storage, theme switching).
6. Update `@types/react` to match; keep `@types/react-dom` aligned.

Explicitly out of scope for Phase 1/2: firebase 8 -> 9/10 modular SDK migration, mocha -> vitest, and any UI/routing changes.
