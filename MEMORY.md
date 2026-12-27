# vimflowy — project notes

- Lint gotcha: `src/assets/ts/components/settings/backendSettings.tsx` builds a Firebase console URL with a *literal* `'${firebaseProjectId}'` placeholder string (not interpolation). That trips ESLint `no-template-curly-in-string`; inlining it or concatenating the pieces just shifts the warning (e.g. `no-useless-concat`). Fixed with an inline `eslint-disable-next-line` comment documenting the placeholder.

General project notes (setup, verification, backends, CI) live in AGENTS.md.

## Selected-subtree Markdown export (2026-11-14)

- `Ctrl+M` copies the selected node and all of its descendants to the system clipboard as Markdown. The selected node is plain top-level text; its children use Markdown list syntax, with deeper descendants represented as nested list items. The command works in both NORMAL and INSERT modes, preserves inline Markdown in node text, and includes children even when the selected node is collapsed. Cmd+M is intentionally not mapped because macOS reserves it for minimizing the front window, so browsers may not deliver it to vimflowy.
- The core action is `copy-selected-as-markdown`. Its default mappings live in `src/assets/ts/configurations/vim.ts`; the action is registered in `src/assets/ts/definitions/meta.ts`.
- `Session.exportSelectedMarkdown()` serializes from `session.cursor.row`, emits the selected node text without a list marker, and formats descendants with two-space nested-list indentation. The action emits the `copyToClipboard` session event, which `src/assets/ts/app.tsx` handles through the asynchronous Clipboard API with the legacy `execCommand('copy')` method as a fallback. The async API is required because subtree serialization completes after the original keyboard event, when browsers can reject the legacy copy operation. The UI reports whether the copy succeeded. This explicit export is independent of the yank register and the `copyToClipboard` client setting.
- Regression coverage is in `test/tests/export.ts` and exercises both Ctrl in NORMAL mode and Cmd in INSERT mode. The implementation and clipboard fix passed `npm run verify` (TSLint, TypeScript, and the full Mocha suite) plus ESLint on the changed source files.
- Keep this feature in core unless it grows into a configurable export suite. Plugins can register actions and mappings, but the browser clipboard bridge is a core UI concern and plugins are disabled by default.

## Search responsiveness (2026-11-15)

- Global (`/`) and local (`Ctrl+/`) search retain the existing case-insensitive, whitespace-separated substring semantics. The default result cap is 50 rows.
- `Menu` debounces queries by 120 ms, assigns a generation to each query, ignores stale full and partial results, exposes a `searching` state, and emits `updated` when progressive or final results arrive. It also tracks which query generation produced the visible results: `Ctrl+J`, `Ctrl+K`, and Enter act immediately once the current scan has published progressive results, but still flush a pending debounced query when no current results exist. This allows jumping to matches before a long scan finishes without selecting stale results. Disposing a menu cancels pending work.
- `Document.search()` accepts candidate paths, cancellation and progress callbacks. It yields to the browser event loop every 250 visited rows. Extended queries reuse previous candidates only when the earlier result set was exhaustive; never refine from a capped result set because matching rows beyond the cap would be lost.
- The search UI publishes matches progressively and displays `Searching...` while a scan is active. Each loaded `CachedRowInfo` stores normalized lowercase text for case-insensitive search. Structural, collapsed-state and plugin-data cache updates preserve that string; `setLine()` rebuilds it when row text changes. Case-sensitive search continues to read the original line.
- These changes improve perceived responsiveness but do not change the remote-search architecture: socket-server and direct Firebase searches still traverse document rows through the client. A future backend search RPC and persistent index are documented as scaling directions in `docs/search.md`, not as implemented behavior.
- Regression coverage is in `test/tests/menu_responsiveness.ts` and `test/tests/search_cache.ts`, with existing behavior covered by `test/tests/search.ts`. The progressive-navigation implementation passed `npm run verify` with 264 Mocha tests, ESLint on changed files, and `git diff --check`.

## Socket-server search index (2026-12-17)

- On the first client join for a document, `server/socket_server.ts` loads row text and child lists from the existing key-value backend into a per-document in-memory index. It keeps both raw and lowercase text, then updates these values when line or child-list keys are written. The index is rebuilt at server startup/join and requires no persistent storage migration.
- The socket protocol now accepts a `search` request with query, subtree ancestry, case-sensitivity, and limit. It walks the indexed child relationships in document traversal order and returns matching paths plus character offsets in one WebSocket callback, capped at ten results. `Document.search()` uses this optional backend operation when available; local and Firebase backends retain client-side behavior.
- Search docs are in `docs/search.md`; the README limitation now distinguishes Firebase scanning from server-indexed search. Validation on 2026-12-17: `npm run verify` passed TSLint, TypeScript, and all 279 Mocha tests. `npm run build` completed successfully with stale Browserslist data and Firebase Auth synthetic source-map warnings.

## Socket-server search fixes (2026-12-20)

- Fixed two server-side defects in `server/socket_server.ts` (both introduced by 69e437b) that made vimflowy-server search display no results. The client, WebSocket protocol, and search menu were correct throughout.
- Result paths: `search()` prefixed every match with the search-root row, so a global search (root `[]`) returned `[0, 1]` instead of `[1]`. The client rebuilds result paths with `Path.loadFromAncestry()`, which asserts on that leading root row, so `Document.search()` threw and the menu stayed empty. `search()` now seeds `path` from the search root's own ancestry and returns `path.slice()` per match, giving complete, correctly rooted paths for both global (`/`) and subtree (`Ctrl+F`) search.
- Index keys: the index was read from `${docname}save:` keys, but the socket `DocumentStore` is constructed without a docname (see app.tsx) and writes unprefixed `save:` keys, so every named document indexed empty and returned zero results. A `SAVE_KEY_PREFIX = 'save:'` constant is now shared by `getIndex()` and the `set` handler's index update.
- The join/auth path called `getIndex(docname, …)` with `docname: string | null`; that type error was invisible because `tsconfig.json` includes only `src/`, so `tsc` never type-checked `server/`. It now passes `msg.docname`.
- No row prefetch is needed from the server branch for rendering: `definitions/menu.tsx` `toMenuResults` awaits `getLine`/`getText` per result, and `getInfo()` loads each row into `document.cache` before React calls `renderHook`, so the "row wasn't cached" guard cannot fire on server results.
- Added `test/tests/socket_search.ts`, an end-to-end regression test that boots a real `http.Server` + socket server and drives a real `ClientSocketBackend` across global, subtree, and named-document search.
- Validation on Node 22: `npm run verify` passed TSLint, TypeScript, and all 283 Mocha tests (pre-fix the suite was 281 passing / 2 failing — the two new tests reproducing the bugs). `npm run build` compiled with the known stale-Browserslist and Firebase Auth synthetic-source-map warnings.

## Search result breadcrumbs (2026-11-16)

- Global and local search results show a breadcrumb trail above each matching row, from the document root (home icon) through the row's parent. The matching row remains directly below the trail.
- Search reuses `BreadcrumbsComponent` and its line-rendering hooks. Its optional `compact` prop uses 12px text and a 3px bottom margin; normal page headers retain 20px text and a 10px margin. Search breadcrumbs are informational, with no click handler.
- `definitions/menu.tsx` loads ancestor text when preparing results and supplies an optional `MenuResult.breadcrumbs` node, rendered by the menu component. Other menu results are unaffected.
- Validation: `npm run verify` passed with 264 Mocha tests; ESLint on all four changed source files and `git diff --check` passed. Browser appearance has not been independently verified.

## Lint cleanup (2026-11-16)

- Removed the redundant `/* globals describe, it */` (and `afterEach` in `test/testcase.ts`) headers: ESLint's `react-app/jest` preset already provides the mocha globals, so the JSDoc `globals` comment made ESLint report `@typescript-eslint/no-redeclare` for every test file. All 63 ESLint warnings dropped to 0.
- Also fixed unnecessary backslash escapes around the quotes in the example plugin description (`src/plugins/examples/index.ts`).
- Verified: ESLint clean, `npm run verify` passed with 264 tests, `git diff --check` clean.

## Build warning cleanup (2026-11-19)

- Firebase 8.2.1 Auth ships source maps with six Closure compiler synthetic source entries whose `sourcesContent` values are null. They are virtual sources, not missing project files. The `postinstall` hook runs `scripts/fix-firebase-source-maps.cjs` to embed empty content only for those entries in Auth's `.js.map` files. Real source content, mappings, application source maps, and warning reporting remain enabled. The repair is idempotent and reapplies on normal npm installs.
- Refreshed `caniuse-lite` and `baseline-browser-mapping` in `package-lock.json` with `npx update-browserslist-db@latest`, removing the stale Browserslist data notice. Repeat that command when the data becomes outdated again.
- Verified on Node 22.22.2: `CI=true npm run build` compiled successfully without warnings; `npm run verify` passed TSLint, TypeScript, and all 264 tests. ESLint on the new script, install-hook idempotence, and `git diff --check` also passed.

## System appearance and dark mode (2026-11-19)

- Settings → Visual theme → Appearance provides Light, Dark, Auto (system), and Custom colors. New clients default to Auto, which follows `prefers-color-scheme: dark` and repaints immediately when the operating system appearance changes. The selected `themeMode` persists in the client store, independently of document storage.
- `datastore.ts` resolves Light and Dark using the existing Default and Dark palettes. Clients with previously saved theme colors migrate to Custom colors to preserve their appearance. Editing a color snapshots the visible palette before switching to Custom colors; switching between modes retains the custom palette. Existing presets, theme import/export, and the color editor remain available.
- `AppComponent` subscribes to system appearance changes and removes its listener on unmount. It also updates page colors, native control color scheme, and CSS variables for form controls. `BlockComponent` compares a palette signature so its render optimization does not leave existing rows in the previous theme.
- Regression coverage in `test/tests/themes.ts` checks system preference changes, explicit overrides, persistence, legacy palette preservation, and custom edits across mode switches. On Node 22.22.2, `npm run verify` passed TSLint, TypeScript, and all 268 tests; ESLint on changed TypeScript files and `git diff --check` passed; `CI=true npm run build` compiled successfully. Visual browser verification remains unconfirmed because the browser access host was unavailable.

## Strikethrough keybinding fix (2026-11-28)

- The Todo plugin now toggles strikethrough with Ctrl+Enter or Cmd+Enter (meta+enter) in NORMAL, INSERT, and VISUAL_LINE modes.
- Previously NORMAL mode had only ctrl+enter, and the INSERT binding was written as `[['ctrl+enter', 'meta+enter']]`, which actually registered a two-key sequence (ctrl+enter then meta+enter) and hung the key handler waiting for the second key. Binding format is one array per key sequence: `[['ctrl+enter'], ['meta+enter']]`.
- Regression coverage in `test/tests/todo.ts` exercises meta+enter in NORMAL and INSERT and in VISUAL_LINE. `npm run verify` passed (TSLint, TypeScript, 269 Mocha tests).

## Page breadcrumbs in edit mode (2026-11-28)

- Page-top ancestor breadcrumbs, including Home, now navigate in INSERT (edit) mode as well as NORMAL mode. `SessionComponent` supplies its existing `onCrumbClick` handler in both modes; navigation continues to use `session.zoomInto()`, save, and rerender.
- Search-result breadcrumbs remain informational and non-clickable.
- Verified on Node 22.22.2: `npm run verify` passed TSLint, TypeScript, and all 269 Mocha tests; ESLint on the changed component and `git diff --check` passed. Browser interaction was not independently checked.

## TSLint upgrade (2026-11-28)

- TSLint was upgraded 4.5.1 → 6.1.3 (last release). 4.5.1 built its language-service host without `fileExists`, which TypeScript 5.9 requires, so every typed rule threw and was silently swallowed into one `Warning: host.fileExists is not a function` — typed checks never ran. 6.1.3 has no language-service host, so the `scripts/fix-tslint-file-exists.cjs` node_modules patch (and its `postinstall` wiring) was removed; lint is clean by design.
- The lint script now uses `--project tsconfig.lint.json`. The new `tsconfig.lint.json` extends `tsconfig.json` and adds `test` to the include so lint covers src and test as before; `tsconfig.json` itself still covers only `src`, so `npm run typecheck` is unchanged.
- `tslint.json`: removed `no-use-before-declare` (deprecated in 6.x in favor of the compiler's own checks). Replaced the direct string `member-ordering` options with the explicit `{"order": [...]}` object form — the 4 groups (static field, instance field, static method, instance method, with accessor categories) match the previous effective semantics; note that the old `private-before-public` string was already silently ignored in 4.5.1 (only `public-before-private` is recognized), so behavior is unchanged.
- The upgrade surfaced 22 latent findings that typed rules had been skipping. Fixed properly rather than silenced: 6 no-shadowed-variable (renamed shadowed locals in line.tsx, block.tsx, menu.ts, session.ts), 5 unnecessary semicolons after declarations (keyDefinitions, modes, functional, token_unfolder x2), 3 missing radix in parseInt calls (daily_notes).
- Verified on Node 22.22.2: `npm run lint` zero warnings/findings; `npm run verify` passed TSLint, TypeScript, and all 269 Mocha tests; `npm run build` compiled successfully (493.58 kB JS, 12 kB CSS, no warnings).

## Line repaint tests (2026-11-28)

- Added `test/tests/line_repaint.ts` covering `BlockComponent`'s render optimization (`src/assets/ts/components/block.tsx`): the block repaints when the palette signature changes (e.g. `themeMode` switched to `dark`), skips re-render when nothing changed, and skips re-render when only unrelated props (a fresh `CursorsInfoTree`, a new `fetchData` closure) change identity. The component is exercised directly (`new BlockComponent(props)`, `render()` to seed the signature, then `shouldComponentUpdate(nextProps)`) — no DOM required.
- Tests use a shared `assertEqual` helper and construct a minimal session via `InMemorySession` (same as the ezflowy variant) rather than a hand-built `ClientStore`/`Document`/`Session`; `makeProps` supplies the BlockProps without `editLocksVersion` (vimflowy's BlockProps has no such field).
- Verified: `npm test` passed (272 Mocha tests), `npm run typecheck` clean, `npm run lint` clean.

## Build tooling migration plan (2026-11-28)

- `npm audit fix` was run: 86 -> 39 vulnerabilities. Remaining findings are all in react-scripts' pinned dev stack (webpack-dev-server/sockjs/uuid/webpack-dev-middleware); the only `--force` fix is `react-scripts@0.0.0` (broken stub) — do not run it.
- Roadmap documented in `docs/roadmap.md`: Phase 1 migrates react-scripts -> Vite (keep `build/` outDir so Dockerfile/prod.ts unchanged; move index.html to root; `REACT_APP_SERVER_CONFIG` -> `VITE_SERVER_CONFIG` in `src/assets/ts/constants.ts` and Dockerfile; `react-app-env.d.ts` -> `vite-env.d.ts`; scripts `start`->`vite`, `build`->`vite build`). Phase 2 is a separate React 17 -> 18/19 bump (react-color is React-17-only and unmaintained — needs a deliberate replace/override decision; React 19 removes defaultProps on function components).
- Mocha tests, TSLint, tsc do NOT depend on react-scripts; they survive Phase 1 untouched.

## Expanded-outline rendering (2026-11-29)

- `BlockComponent` in `src/assets/ts/components/block.tsx` caches child React elements by immutable `CachedRowInfo` identity. Unselected, unchanged siblings reuse their elements; an unchanged child list with no descendant selections can reuse its entire children container. Cursor and selection paths remain eligible for rendering, including when the cursor stays put, to preserve active-row plugin hooks.
- `RowComponent.shouldComponentUpdate()` skips ancestor text rendering when only the cached descendants change. Row-info, cursor/selection, palette, path, interaction, and relevant row-style changes still invalidate the text render.
- `CursorsInfoTree.sameSelection()` and `sameChildSelections()` in `src/assets/ts/cursor.ts` compare selection values across rebuilt cursor trees. Rendering can reuse empty cursor branches across updates, reducing allocations for large outlines. Child-element reuse also checks session, path, cursor placement mode, click handlers, palette signature, and session mode. Collapsed branches release their cached element trees; loading placeholders are retried rather than retained as completed children.
- Plugin changes affecting inactive rows must refresh their cached render data through `PluginApi.updatedDataForRender(row)`; cached row objects and row-info objects must retain their immutable update semantics. See [Rendering](docs/rendering.md) for the rendering flow, cache rules, and remaining costs.
- Added seven regression tests in `test/tests/render_performance.ts`: moving within one of 2,000 visible rows reuses 1,999 sibling elements; other cases cover cursor transitions, editing, theme/handler/path invalidation, parent editing, collapse/re-expansion, active-row refresh, ancestor text, and selection paths involving clones.
- Validation on Node 22.22.2: `npm run verify` passed TSLint, TypeScript, and all 279 Mocha tests; ESLint on changed source/test files and `git diff --check` passed. `CI=true npm run build` succeeded with six Firebase Auth synthetic-source-map warnings. These tests inspect component output and element identity without a browser DOM; browser frame rate and interaction latency have not been measured. This change reduces update work but does not virtualize the outline or reduce its initial DOM size.

## Promise-debounce hardening (2026-11-29)

- `promiseDebounce()` in `src/assets/ts/utils/functional.ts` had no rejection handler: a rejected async `fn` (the `SessionComponent.update()` it wraps) left `running` stuck `true`, so every later call was silently swallowed. A rejection handler now logs through the shared logger and resets `running` / `pending`, so a failure no longer wedges the repaint loop — the next trigger repaints normally. Regression test in `test/tests/functional.ts`.
- Validation on Node 22.22.2: `npm run verify` passed TSLint, TypeScript, and 280 Mocha tests (including the new regression test).

## Render allocation cuts (2026-12-27)

- `LineComponent` (src/assets/ts/components/line.tsx): per-character style objects are now merged lazily — a plain character with no highlight/accent/cursor passes `char_info.renderOptions.style` (usually `undefined`) straight through instead of allocating. The end-of-line `_.cloneDeep(lineData)` is gone; the array is only copied (`concat`) when appending the cursor char. The word-splitting regex is a module-level constant. Per-column click handlers are bound once and cached in a `Map`, cleared when the `onCharClick` source identity changes.
- `RowComponent` (block.tsx): `componentWillReceiveProps` re-runs `init()` on every update, which used to rebuild the `onClick`/`onCharClick` closures each time. `init()` now returns early when the wrapped handler identities and `path.is()` are unchanged, so handler identities (and LineComponent's bind cache) survive cursor-move renders. The old "disappeared" throws were dead code (closures are only created when the handler exists).
- `themeSignature` is now computed and cached on `ClientStore.getThemeSignature()` (datastore.ts), keyed on a `settingsVersion` counter bumped in `_set`, the theme mode, and the live `prefersDarkTheme()` result. The dark flag must stay in the key: test/tests/themes.ts flips a mocked OS preference without any config write and expects the signature to change. Non-custom modes read the palette directly (no backend reads); custom mode reads per key, same as before. `themeSignature()` in themes.ts just delegates.
- `Path.getAncestry()` (path.ts) caches per immutable Path in a module-level `WeakMap` and builds with `concat` instead of push-mutating the parent's array. Pitfall: `loadFromAncestry` used to `pop()` its input array — it now consumes a `slice()` copy, because callers may pass cached, shared arrays (e.g. `ClientStore.getLastViewRoot()` hands back the array cached by `_set`). `getAncestry()` results must be treated as read-only.
- `SessionComponent.profileRender` now defaults to `false` (was `true`, logging "Update took"/"forceLoadTree took" on every update).
- Tests: `test/tests/path.ts` (ancestry build, cache non-mutation across siblings, `loadFromAncestry` non-consumption) and a new case in `test/tests/themes.ts` (signature cached between reads, invalidated by color edits and custom-mode edits). Validation: `npm run verify` passed with 287 Mocha tests; ESLint on changed files and `git diff --check` clean. Like the element-reuse work, these are structural cuts (fewer allocations per render), not a measured browser speedup.
