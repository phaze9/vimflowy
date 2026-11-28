## DEVELOPMENT SETUP

For development, you'll want to run vimflowy locally.
My aim is for setup to be painless, so let me know if anything goes awry.

### Installation

Use Node `v22` for this repo:

    nvm use

If you do not already have that version installed:

    nvm install 22
    nvm use 22

Then install dependencies:

    git clone https://github.com/WuTheFWasThat/vimflowy.git
    cd vimflowy
    npm install

The project currently depends on some older packages whose peer dependency
constraints do not resolve cleanly with modern npm. The repo-local `.npmrc`
enables `legacy-peer-deps` automatically, so a plain `npm install` works.

If you switch Node versions after installing dependencies, reinstall them
before starting the server. In particular, a missing `sqlite3` native module
error such as:

    Error: Cannot find module '.../node_modules/sqlite3/lib/binding/node-v127-darwin-arm64/node_sqlite3.node'

means the `sqlite3` binary was not built for the currently active Node runtime.
The fix is:

    nvm use
    rm -rf node_modules
    npm install

This repo is pinned to Node 22, so reinstalling dependencies under that version
rebuilds the `sqlite3` binding correctly.

### Run

Simply run:

    npm start

After a short wait, you should see the app at `http://localhost:3000/`
When source code changes, assets should be automatically (incrementally) recompiled.

This uses [Create React App](https://create-react-app.dev/docs/getting-started), so most of that documentation applies.  For example, to use a different port, you set the`PORT` environment variable.

Note that you may make new documents simply by visiting
`http://localhost:3000?doc=<documentname>#`

NOTE: You may notice that the development version is a bit slow.
If you're looking to run vimflowy for personal usage (not development), you'll want to compile the assets in production mode:

    npm run build
    npm run startprod

Note that the production build can print `Failed to parse source map` warnings
for synthetic `[synthetic:...]` entries in `@firebase/auth`'s source maps.
These are harmless, but the repo's `postinstall` script
(`scripts/fix-firebase-source-maps.cjs`) embeds empty content for those entries
so the build compiles cleanly. If dependencies were reinstalled and the warnings
reappear, re-run it with:

    node scripts/fix-firebase-source-maps.cjs

Notably, you can run a SQLite backend, for persistence to your server.
[See here for more info](storage/SQLite.md).

### Tests

To run a process that monitors and runs tests when files change:

    npm run watchtest

To run unit tests manually once (and get a more detailed report):

    npm test

#### Typechecking

To manually run typescript checking:

    npm run typecheck

#### Linting

To manually lint the project:

    npm run lint

Linting uses TSLint 6.x with `--project tsconfig.lint.json`, which extends
`tsconfig.json` and adds `test` to the include set so the linter covers both
`src` and `test`. The typechecking project (`tsconfig.json`) still covers only
`src`, so `npm run typecheck` is unaffected. Note that `tslint` is deprecated
upstream; new style checks should go in ESLint, which is configured in
`package.json` and is not part of the `verify` pipeline.

### Profiling

For profiling, you should use browser profiling when possible.
However, though the results will be less realistic, you can also profile unit tests.  Something like:

    npm run profiletest
    node-tick-processor *-v8.log > processed_log
    less processed_log

## Guidelines to contributing

Just send a pull request.  Remember to write tests when appropriate!

For any questions, don't hesitate to submit an issue or contact me at [githubusername]@gmail.com.  Let me know especially if you plan on adding new features!  I'm happy to chat about design, give pointers for where to start reading code, etc.

I've marked a number of github issues with the label `small_task`, which could be good places to start.
