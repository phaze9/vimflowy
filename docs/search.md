# Search

Vimflowy provides two outline searches:

- `/` searches the entire document.
- `Ctrl+/` (or `Ctrl+F`) searches below the current view root.

Search is case-insensitive by default. Whitespace separates query words, and
every word must occur somewhere in the same row. Matching is by substring, so
`flow` matches `vimflowy`. Results follow document traversal order and are
limited to the first 50 matching rows.

## Responsiveness

Search input is debounced briefly so that quickly typed characters normally
produce one scan. A newer query cancels or supersedes older work, preventing a
slow result from replacing newer results. Matching rows are displayed as they
are found, and long client-side scans periodically yield to the browser event
loop.

When a query extends the previous query, Vimflowy may search only the earlier
matches. This optimization is used only if the earlier scan was exhaustive. A
result set that reached the 50-row cap cannot safely be reused because further
matching rows may exist after the cap.

Each loaded row caches a normalized lowercase string. Case-insensitive searches
reuse it instead of joining and lowercasing the row during every scan. The cache
is updated whenever row text changes and preserved when only tree structure,
collapsed state, or plugin data changes. This increases retained client memory
by approximately one normalized copy of the loaded text, while reducing CPU,
temporary allocations, and garbage collection during repeated searches.

## Performance and storage backends

Search currently runs in the web application and traverses rows linearly. The
responsiveness measures above keep the interface usable during work, but they
do not make the scan itself indexed.

- IndexedDB and in-memory documents avoid network round trips once rows are
  loaded.
- Direct Firebase search may need to fetch uncached row and tree data while
  traversing the document.
- The socket-server backend can now search its in-memory document index without
  fetching rows individually for each query.

The socket server now loads each document's rows and child lists into a
per-document in-memory index when the first client opens it. Searches then run
in document traversal order on the server and return up to ten matching paths
in one WebSocket response. Line and child-list writes update the index as they
arrive. The index is rebuilt from the existing key-value storage on server
restart, so this does not require a storage migration. Other backends continue
to search on the client. Socket-server searches currently return at most ten
results; SQLite FTS5 or another persistent index may be worth considering if
startup scans or server memory become a bottleneck.

## Implementation notes

The search lifecycle is coordinated by `src/assets/ts/menu.ts`.
`Document.search()` in `src/assets/ts/document.ts` performs traversal and
matching, while `src/assets/ts/definitions/menu.tsx` converts document matches
into selectable menu results.

Run the complete verification suite after changing search behavior:

```sh
npm run verify
```

The focused behavior tests are in `test/tests/search.ts` and
`test/tests/menu_responsiveness.ts`.
