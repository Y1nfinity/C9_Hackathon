# redline review, Dec 24

[redline](https://github.com/Kevin-Liu-01/redline) (155 rules for antipatterns common in AI-written code) was run over every TypeScript, Python, SQL and script file in the repo: 120 files, 270 findings (6 high, 81 medium, 183 low). Run it again with `pnpm review`; CI fails on any high finding.

## Fixed

| Finding | What was wrong | Fix |
| --- | --- | --- |
| catch-returns-empty, `scripts/check-no-data.mjs` | If git failed, the licensed-data check listed no files and reported "no licensed data". A safety check that can't look must not pass. | Fails with the git error instead. |
| (found while checking the above) | `.githooks/pre-commit` was stored without the executable bit, so git on macOS and Linux skipped the data check before commits. Windows ran it anyway; CI runs it separately. | Marked executable in git. |
| lookup-in-loop, `packages/engine/src/reading.ts` | Resolving a container rescanned every token on the canvas for each container on its arrow chain, and the Lab reads every container after each edit. | Tokens indexed by container once per change. Mean time to read every container: typical canvas 0.17 → 0.11 ms, 30 containers 3.1 → 0.74 ms, 80 containers 40 → 2.3 ms (`pnpm --filter web bench`). Champion tags are also cached per read. |
| sql-injection, `pipeline/.../build_bundles.py` | The window query pasted a SQL fragment into the string. Both callers passed fixed text, so it wasn't exploitable, but the function accepted any SQL. | Two fixed queries chosen by name; every value is a parameter. |
| double-cast, `store/persistedState.ts` | Saved data was forced into `TagEdits` and `Line` types without checking. | Real checks; a saved line missing an end is dropped rather than kept broken. Two tests. |
| lint-suppress | `eslint-disable` comments hid incomplete `useMemo` dependencies (the repo has no ESLint, so they suppressed nothing). | Dependencies fixed; the live screen no longer rebuilds its plan when unrelated state changes. |
| index-as-key (7) | Lists keyed by position. | Stable keys. |
| fetch-without-timeout, empty-catch, error-discarded | Stats, example and docs downloads could hang, and failures vanished. | 15 s timeouts and a console warning on failure; the docs download fetches both files at once. |
| user-path | A personal Windows path in two SQL files. | Placeholder path. |
| double-cast and weak-assertion in tests | A test fixture forced into a type; two assertions checked only that something existed. | A complete fixture; assertions on the actual values. |

Also, while optimizing: the Planner (with React Flow) now loads on first use. The first download dropped from 2,292 KB to 2,059 KB (700 → 625 KB gzipped); tldraw is most of what's left, and the Lab needs it on first view.

## Left as they are

- **Store and loader fallbacks** (catch-returns-empty, log-and-continue in `FirstRun.tsx`, `bundles.ts`, `setup-hooks.mjs`): a missing stats file or blocked browser storage is expected, and the app shows "unavailable" or carries on by design.
- **SQL `SELECT *` in views and unbounded list queries**: DuckDB views over local files read only the columns a query uses, and the lists are bounded by the number of champions or teams.
- **long-function (24), loose-object-type (24)**: large React components and the pipeline's JSON-shaped dicts. Worth splitting when they next change, not a speed or correctness issue.
- **Most lows** (section banners, `?? 0` defaults, nested ternaries, magic numbers, small `find` calls on lists of 2 to 20 items): style, or measured and too small to matter.
- **Minified stats bundles**: 41% smaller raw but only 12% once gzipped, which every host does; they stay readable.
