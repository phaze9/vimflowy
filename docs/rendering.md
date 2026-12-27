# Outline rendering

Vimflowy reuses unchanged parts of the expanded outline during cursor movement
and editing. This reduces repeated React element construction and line-token
rendering when many rows are visible. All expanded rows still participate in
the rendered outline; viewport virtualization is not implemented.

## Rendering flow

`SessionComponent` prepares the current cursor and selection tree, loads
breadcrumb text, and passes the cached document subtree to `BlockComponent`.
Each block renders its own row and, when expanded, its children. The view root
shows its children even if its stored collapsed flag is set.

The session's `update()` is wrapped in `promiseDebounce`
(`src/assets/ts/utils/functional.ts`): at most one update runs at a time and
calls made while one is in flight coalesce into a single re-run. A rejected
update logs through the shared logger and resets the debounce's `running` /
`pending` flags, so a failure no longer wedges the repaint loop — the next
trigger repaints normally.

`CachedRowInfo` represents a row and its cached descendants. Document updates
replace affected cached objects and propagate changes to ancestors. An ancestor
whose descendants changed can retain the same `info` object for its own row.
This distinction lets the renderer update a subtree without tokenizing and
rendering every ancestor's text again.

The implementation lives in:

- [Session component](../src/assets/ts/components/session.tsx)
- [Block and row components](../src/assets/ts/components/block.tsx)
- [Document cache](../src/assets/ts/document.ts)
- [Cursor and selection tree](../src/assets/ts/cursor.ts)
- [Line tokenizer and character rendering](../src/assets/ts/components/line.tsx)

## Reusing children

Each block retains its child elements in a map keyed by `CachedRowInfo` objects.
When a child is unchanged and neither its old nor new cursor subtree contains
a selection, its existing wrapper, bullet, and nested block element are reused.
Moving between rows refreshes both the row losing the cursor and the row gaining
it. Rows on the active cursor or selection path remain eligible for rendering,
even when their selection values have not changed.

If the child array is unchanged and there are no old or new descendant
selections, the whole children container can be reused. For example, moving the
cursor within a parent row can retain all of that row's expanded children.

Child reuse also requires the same session, parent path, cursor placement mode,
character/line/bullet click handlers, theme signature, and session mode. Changes
to these inputs rebuild the affected elements. Theme and mode values are saved
separately because they can change within the existing session object.

Empty cursor branches from earlier renders can be reused instead of allocating
a fresh branch for every unchanged sibling. `sameSelection()` and
`sameChildSelections()` compare cursor positions, selected columns, and visual
selections across cursor trees, preserving the distinction between different
paths to cloned rows.

When a non-root branch collapses, its retained child elements are released.
Expanding it constructs its children again. Incomplete child data triggers a
fetch and spinner; a loading placeholder is not cached as a completed child list.

## Skipping row text work

`RowComponent.shouldComponentUpdate()` skips its text render when only the
descendant cache changes. It checks the row's own `info` identity, path, session,
cursor and selection state, cursor placement mode, palette, click handlers, and
the font size and bottom margin supplied by its parent block.

A row with the cursor in either the previous or next props remains eligible for
rendering. This preserves active-row plugin rendering even when the cursor
position stays unchanged. Changed row text or plugin data replaces row info and
invalidates the text render.

## Maintaining cache correctness

Preserve the immutable update semantics of cached row objects, their child
arrays, and row-info objects. Mutating them in place can hide a change from the
identity checks.

Plugins that change the appearance of inactive rows should call
`PluginApi.updatedDataForRender(row)` for each affected row as part of their
update flow. This refreshes cached plugin data and replaces the cached row so
its rendering can be invalidated. Render hooks on unchanged inactive siblings
may be skipped; they should not depend on being called for every keypress.

## Per-render allocation cuts

Character rendering used to allocate heavily even for rows whose content had
not semantically changed:

- Every rendered character got a fresh style object, even plain characters
  with no highlight, accent, or cursor. Styles are now merged lazily, only
  for characters that actually carry one.
- Every character re-bound a fresh click handler per render. `RowComponent`
  now keeps its `onClick`/`onCharClick` identities stable across prop
  updates (rebuilt only when the wrapped handler or path changes), and
  `LineComponent` caches bound per-column handlers, clearing them when the
  source handler changes.
- The word-splitting regex was recompiled per rendered line; it is now a
  module-level constant.
- `themeSignature` walked every theme key through `ClientStore` on every
  `shouldComponentUpdate` and render. The signature is now computed and
  cached on `ClientStore`, keyed on a write counter, the theme mode, and the
  live OS dark preference (so `auto` mode still repaints when the OS flips);
  `themeSignature` delegates to it.
- `Path.getAncestry` rebuilt the ancestry array on every call (43 call sites,
  including one `JSON.stringify` per bullet per render). Ancestries are now
  cached per immutable Path in a WeakMap; `loadFromAncestry` copies its input
  before consuming it so cached arrays are never mutated.
- `LineComponent` no longer deep-clones the line array; it copies only when
  appending the end-of-line cursor character.

Session render profiling (`profileRender` in `session.tsx`) now defaults to
off.

## Validation and remaining costs

[Rendering regression tests](../test/tests/render_performance.ts) exercise
component output directly without mounting a browser DOM. A 2,000-row case
verifies that moving within one row reuses the other 1,999 sibling elements.
Additional cases cover editing, cursor transitions, theme/interaction/path
changes, parent editing, collapse and expansion, active-row refresh, ancestor
text, and selection paths involving clones. Existing palette repaint tests are
in [line_repaint.ts](../test/tests/line_repaint.ts).

Validation on Node 22.22.2 on 2026-11-29 passed `npm run verify` (TSLint,
TypeScript, and 279 Mocha tests), ESLint on changed source/test files, and
`git diff --check`. `CI=true npm run build` succeeded with six Firebase Auth
synthetic-source-map warnings. Re-validated on 2026-12-27 after the
allocation cuts above: `npm run verify` passed with 287 Mocha tests (new
cases in [path.ts](../test/tests/path.ts) cover ancestry caching and
`loadFromAncestry` non-mutation; a new case in
[themes.ts](../test/tests/themes.ts) covers signature caching and
invalidation), plus ESLint and `git diff --check`.

Element reuse is a structural regression check, not a measured browser speedup.
Browser frame rate, layout time, and input latency have not been measured.
Initial rendering still creates all expanded rows and the line renderer still
generates character elements. Updates involving a selected descendant can still
scan sibling lists, and broad selections or theme changes can refresh many rows.

Further optimization should start with browser profiling of a representative
large outline, separating initial mount, keyboard updates, scrolling, and broad
selection changes. Viewport virtualization and reducing character-element count
remain possible future work, requiring care around variable row heights,
character clicks, plugin output, selection, and cursor visibility.
