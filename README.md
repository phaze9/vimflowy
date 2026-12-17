# ![Vimflowy](/static/images/vimflowy-32.png?raw=true) Vimflowy

[![Build Status](https://travis-ci.org/WuTheFWasThat/vimflowy.svg?branch=master)](https://travis-ci.org/WuTheFWasThat/vimflowy?branch=master)

This is currently being maintained by @phaze9 and Codex.

This is a productivity tool which draws some inspiration from workflowy and vim.

[Try it out now!](https://www.wuthejeff.com/vimflowy)

[Deploy yourself with docker!](https://hub.docker.com/r/vimflowy/vimflowy/)

## FEATURES

- Workflowy features
  - tree-like outlining
  - collapsing and zooming into bullets
  - basic text formatting, strike through task completion (Ctrl+Enter or Cmd+Enter in NORMAL, INSERT, and VISUAL_LINE modes)
- Vim features
  - (configurable) vim keybindings
  - modal editing
  - undo history, location history, macros, etc.
- Plugins system (see [plugins.md](docs/plugins.md))
  - marks (not like vim's)
  - easy-motion for moving between bullets quickly
  - time tracking
  - LaTeX and HTML rendering
- Other
  - data import from or export as text file (native Vimflowy format or Workflowy-compatible format)
  - copy the selected bullet and its descendants as Markdown with Ctrl+M (works in normal and insert modes)
  - loads data lazily (good for huge documents)
  - global and local subtree search (not like vim's; see [search documentation](docs/search.md))
  - cloning (bullets duplicated in multiple locations in a document)
  - customizable visual themes; Settings → Visual theme → Appearance offers Light, Dark, or Auto (follows the operating system)

## LIMITATIONS

- No collaborative editing
- Direct Firebase search remains a client-side scan and can be slow for large remote documents. When using vimflowy-server, search runs against a per-document in-memory index and returns up to ten results per query; see [search performance](docs/search.md#performance-and-storage-backends).
- You may need a relatively modern browser (minimally HTML5 LocalStorage and Flexbox).  I test only in recent versions of Chrome and Firefox.

## DATA STORAGE

Vimflowy was designed to work with multiple storage backends.

By default, you own your own data, as it is stored locally on your computer.
However, you can let Google host it for you, or host it yourself.

[See here for more info](docs/storage/README.md).

### SELF-HOSTING

See the [deployment documentation](docs/deployment.md) for details.
You can deploy with docker, or build from source yourself.

## NOTES FOR DEVELOPERS

Contributions are very welcome!
See [dev_setup.md](docs/dev_setup.md) to see how to get started with a development setup.
This repo includes a local `.npmrc` so `npm install` uses legacy peer dependency
resolution automatically.

The install hook repairs missing content for Firebase 8 Auth's synthetic source-map
entries. These virtual sources have no files on disk; the hook embeds empty content
for them while preserving real source content and mappings. Application source maps
and build warnings remain enabled. To refresh the browser compatibility data in the
lockfile, run `npx update-browserslist-db@latest`.

#### LICENSE

MIT: https://wuthefwasthat.mit-license.org/

## FAQ (AKA questions I imagine people would ask me)

[see here](docs/FAQ.md)
