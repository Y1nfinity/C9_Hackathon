# Build log

One entry per agent session, newest first. Format: `.agents/skills/build-log/SKILL.md`.

### 2026-12-29: Broadcast labels for the side view; T21 on main

- **Agent:** Claude (claude.ai over the desktop bridge), on `t21-side-view`, then fast-forwarded to `main`
- **Asked for:** label the side view the way broadcasts do, and put it on main
- **Did:** `mapSideLabel` labels a step by map side, counting that side's own bans and picks (red's first pick is R1 even when red picks second). The side view's slots use it, and while By side is on so do the live draft's on-the-clock line, its what-if text and closest positions, and the Planner's entry and Change lines, so the board and the text never disagree. In order keeps the pick-order labels used across the app
- **Checks:** 196 engine and 138 web tests (1 new: map-side labels, including red picking first, and blue picking first matching the usual labels); `check/sideview.py` now 19 checks (game 3 set to red picking first: R1 on red's first ban, B1 on blue's first pick, the entry line and the live on-the-clock line agreeing); all 13 browser suites pass (231 checks); typecheck clean; no high redline findings
- **Needed fixing by hand:** nothing

### 2026-12-29: Draft by side

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t21-side-view` (from `main` at `dca10d0`)
- **Asked for:** an option to see the draft the way broadcasts show it, our team on one side and the opponent on the other, toggled against the current layout, for planning and the live draft
- **Did:** `planner/sideLayout.ts` splits the 20 steps by map side (each side's phase-1 and phase-2 bans and its five picks, in its own order); `SideBoard.tsx` draws blue on the left and red on the right, each half with its team, an "us" mark, its side and pick order, bans along the top in two phase groups and picks as cards with the champion's name; red mirrors blue. Slots keep the app's labels, take the side's tint, mark the step being entered, and open for change on click (pencil on hover), as in the strip. An In order / By side toggle (`draftView.ts`, kept in localStorage) sits above the Planner's draft and in the live draft's header and applies to both. Before side and pick order are chosen the Planner keeps the strip. Also fixed three high redline findings from T20: typed test fixtures instead of `as unknown as`, and the theme's failed save now warns instead of an empty catch
- **Checks:** 196 engine and 137 web tests (2 new for the side split); new `check/sideview.py` (16 checks: toggle, halves and counts, our side marked when we're red, labels, change on click in both screens, the choice surviving a reload and carrying to the live draft, live by side fitting 1366x768, switching back); all 13 browser suites pass (228 checks); screenshots light and dark; typecheck clean; no high redline findings
- **Needed fixing by hand:** nothing; review caught the side tint being overridden by the slot's base background

### 2026-12-29: Usability round: plainer names, dark theme, four steps per game

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t20-usability` (from `main` at `c3dcb82`)
- **Asked for:** everything in the usability review before the user test: the quick fixes, dark mode, the game page as four steps and detail by zoom
- **Did:** Names: a Lab page is a board, a playbook is a game plan, Promote is "Use for a game" (also a button in a selected container's header, opening the reading panel's choice), Reading is This draft, Pieces is Saved pieces. A New container button in the palette. The side and pick order advisor is four rows with the evidence in words. The reading folds Changed from earlier, Already picked this series (until used) and Setup (once both teams and our order are set). Tiles show two tags, the rest in the tooltip. A ? menu in the header: tutorial board, worked example, show hints again, theme, keys. Scouting's added note names the board. Filled live and Planner slots show a pencil on hover. Hints are shorter. Dark theme: every literal colour became a token, a dark set of the same tokens, `theme.ts` (System/Light/Dark, saved in localStorage, set before first paint), tldraw following via its user preference; all text pairs 4.5:1 or better. The game page shows one of four steps (side and order, game plan with the Fearless budget, live draft, review of this game) with a tick and a status each, opening on the first not done (a finished game on its review) and staying put while the coach works; the series-level tab is now Series review. Below 70% zoom tokens drop their label lines and notes; core tags on tokens are off by default for new users
- **Checks:** 196 engine, 135 web (3 new: theme resolution, step status) and 34 pipeline tests; all 11 browser suites updated for the new wording and steps, plus a new `check/t20.py` (21 checks: help menu, theme choice and reload and device following, New container, two tags, Use for a game from the container, zoom detail, four steps, Next); 12 suites, 212 checks pass; screenshots of Lab, Planner, live draft, reading and Scouting in both themes; typecheck clean; no high redline findings
- **Needed fixing by hand:** nothing; review caught the step panel jumping away when a side was chosen (steps are now pinned per game), a finished game without a plan opening on its Game plan step (now its review), two tabs both named Review, Setup folding while the opponent was still unset, light text on the yellow highlighter in dark (an underline there now) and the scouting notes box falling back to the browser's grey
- **Also fixed:** `scripts/make_example.py`, stale since T18 (it clicked "Add the example canvas", which became the worked-example board). It now draws the example containers from the ? menu with the old example file blocked, builds the series as before, drops the empty starting board, and takes an output path. Its output passes the five browser suites that load the example; the shipped example file is unchanged

### 2026-12-27: Pressure made compact; T17-T19 finalized on main

- **Agent:** Claude (claude.ai over the desktop bridge)
- **Asked for:** less text in the pressure list; drop the counters idea; finalize the product as it stands
- **Did:** Pressure is now a row of champion icons, each with one short tag (breaks 1 line, in the plan, both mids, pair with Xayah, last hard engage, flex, Fearless cost) and a +N for its other reasons. In the live draft a tap previews the champion and the what-if box lists every reason; in the Lab a tap opens them. A pro-answers counter stat was started in the pipeline and dropped at Alex's call before anything was written to the bundles. README updated for plans, the tutorial, pressure and backups. `t17-saving-quiet` and `t19-live-pressure` fast-forwarded into `main`
- **Checks:** 196 engine, 132 web and 34 pipeline tests; all 11 browser suites (189 checks); typecheck clean; no high redline findings across the app and engine
- **Needed fixing by hand:** nothing; review renamed two unclear tags ("breaks 1 of plan", "plan move")

### 2026-12-26: Live improvising: pressure, what if, change a step, sketch from here

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t19-live-pressure` (from `t17-saving-quiet`)
- **Asked for:** make the tool help with improvising in a live draft without restricting it, and notice when a champion is becoming volatile
- **Did:** `engine/pressure.ts`: open champions where the next move matters most, each with reasons and counts: the plan (positions that break or lose a planned move if they take it at their next turn, isolated by comparing against the same draft with that turn going to nobody in particular), a player with an open role who plays it (2+ games), a pair with a champion that side picked (team pairs before league pairs), one of the last 3 or fewer champions with a tag a side lacks (hard engage, frontline, disengage, waveclear, for its open roles), flex across a side's open roles, and the Fearless cost of one of our 5+ game picks when games may follow. Ordered by what the plan rides on, then kinds of reason, then presence; no score. Shown in the live draft (click a champion to preview it) and in each container's Draft state in the Lab. What if: the highlighted match is previewed in the slot on the clock (position change, breaks, lost planned moves, what it sets off, pressure after) and nothing is entered until Enter. Any entered step can be changed by clicking its slot, in the live strip and the Planner grid; the engine's step replacement rechecks the rules and refuses with the reason. Sketch from here (off plan) copies the draft into a container on a new plan, read as that game of the series
- **Checks:** 196 engine tests (13 new) and 131 web tests (4 new); new `check/pressure.py` (20 browser checks); all 11 browser suites pass (187 checks), including live mode fitting 1366x768; typecheck clean; no high redline findings
- **Needed fixing by hand:** nothing; review caught a hover-to-highlight on the match list that let a resting mouse change what Enter would enter (typing "Vi" entered Anivia; removed), ranking by reason count putting Shen (two 2-game players, flex counted twice) above Orianna whose loss breaks the plan (plan first, flex for both sides now one reason), "costs a planned move" being wrong when the move is theirs ("rules out"), and a refusal shown twice (error and preview)

### 2026-12-26: Plans, the worked example as a plan, and a tutorial

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t17-saving-quiet`
- **Asked for:** a way to keep several plans and jump between them or start one as it comes up; bring back the pre-built example; a tutorial so a blank Lab isn't a dead end
- **Did:** The T13 design pass had hidden tldraw's page menu, which was the only way to add pages. A plan is now a page again, behind our own plan bar at the top left: switch, New plan, rename, duplicate, delete (undo brings it back; the last plan can't go). The sync already read every page; the jump-to helpers only searched the open one, so Show in Lab, Reading and line links now find a container on any plan and open it. Reading lists this plan's containers and then each other plan's. A shared series copies onto a plan of its own. The worked example comes back as a plan (from the plan menu or the empty-plan card) with its series in the Planner, so Planner, live draft and Review can be tried. The tutorial is a plan of six numbered notes, each above containers to try the step on (drop, label, box up, branch, promote, plans); it dismisses the Lab hint it repeats. The first-run offer gains "Show me how". Every empty plan shows a card with how to start, the tutorial and the example
- **Checks:** 183 engine and 127 web tests (3 new for plan names); new `check/plans.py` (22 browser checks: tutorial contents, example plan with its series, Reading across plans, Show in Lab across plans, new/empty card/rename/duplicate/delete/undo, reload, last plan kept); `share.py` checks the copy lands on its own plan; all 10 browser suites pass (167 checks); typecheck clean; no high redline findings
- **Needed fixing by hand:** nothing; review caught the empty practice container covering step 4's note (rows now spaced by container height), the plan menu's name field keeping "Page 1" after a rename, the tutorial branch inheriting a second mid (its opening now holds only bans, like the example's), and three older checks that used the removed Reading-tab example button

### 2026-12-26: Safer local saving, and quieter controls

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t17-saving-quiet`
- **Asked for:** improve local saving, and find and cut controls that add noise
- **Did:** Saving: the header shows "Saved" (or "Not saved" in red) and one Back up button whose panel holds the save state, the last backup date, Download backup and Open a file (moved out of the Planner sidebar). A failed IndexedDB write used to vanish; now it's shown with the reason (out of space, private window), the next change retries, and closing the tab asks first. The app asks the browser to keep its data (`navigator.storage.persist()`) on the first click that creates work. Back up is highlighted after two days of changes without a backup. Multi-tab sync was already there and is now checked. Controls: Edit tags is a mode of the champion list instead of a fourth Lab tab; the tag filter drops ten "(opinion)" suffixes; the live screen's yellow keyboard hint repeated the permanent key line, so it's gone; "Add the example canvas" only shows on an empty canvas; Delete series is a red text link instead of a button beside Share; Review says why there's nothing to add up instead of showing dashes, and drops the playbook columns when no game had one. The header wraps on phones, which was what made the page wider than the screen
- **Checks:** 183 engine and 124 web tests (7 new: backup rules, error text, a save arriving before the backup times load, failed write then retry); new `check/saving.py` (29 browser checks: save line, backup states, a forced quota failure and recovery, two tabs, each trimmed control); all 9 browser suites pass (144 checks); typecheck clean; no high redline findings
- **Needed fixing by hand:** nothing; review caught Prettier reformatting two whole files (reverted, the repo doesn't use it), a save during load that would have wiped the last-backup time (now held until the times are read), and "Saved" text below small-text contrast (darkened)

### 2026-12-26: Deployed to Vercel

- **Agent:** Claude (claude.ai over the desktop bridge)
- **Asked for:** a `vercel.json` the services import accepts, then applying the tldraw hobby key and checking the deploy
- **Did:** one-service `vercel.json` (the static web app; the pipeline runs offline and isn't deployed). Alex set `VITE_TLDRAW_LICENSE_KEY` in Vercel and deployed to https://draftgraph.vercel.app. Demo link added to the README and Devpost text
- **Checks:** `vercel build` locally in services mode; the key's signature checked offline with tldraw 4.5.12's own LicenseManager (valid on `draftgraph.vercel.app` and `www.`, refused elsewhere, expires 2027-12-27); on the live site the canvas stays up past the 5 s cutoff, the watermark shows, the example loads, Lab, Planner and Scouting render, and the console has no errors (one orange tldraw note about an unknown licence flag, which tldraw says is harmless)
- **Needed fixing by hand:** the first services commit had no `vercel.json` in it (a chained command stopped early); caught before the import and fixed in the next commit

### 2026-12-26: Plainer copy, and a brand

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t15-voice-brand`
- **Asked for:** find and fix AI-sounding or bloated text; put real thought into design and branding; explain the tldraw licence key
- **Did:** tightened 27 UI strings and rewrote the README opening, Devpost text, workflow story and video script (also updated for T10-T13). Brand: "the marked-up scouting sheet" (white sheets, navy ink, red pen for what's gone, highlighter for what matters now), the draft strip as logo, favicon and per-game strip, Big Shoulders for display with Barlow and Barlow Condensed for reading, all fonts bundled instead of loaded from Google. Removed the all-caps labels, middle-dot strings and card shadows the T13 pass had added. Rules in `docs/design.md`
- **Checks:** 183 engine, 115 web, 34 pipeline tests; zero high redline findings; all 115 browser checks; screenshots of every view reviewed
- **Needed fixing by hand:** nothing; review caught Big Shoulders being unreadable at canvas label sizes (moved to display only), red and blue only 4.5 L* apart after the colour change (now 14), and "135 browser checks" in the T13 notes (it was 115)

### 2026-12-26: Compliance review against the official rules

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t14-compliance`
- **Asked for:** review the hackathon requirements and make sure we comply with everything
- **Did:** checked the Devpost rules, Submission Specifics, Riot's developer policies and the GRID terms against the repo; added the Riot notice to the app (first-run dialog, Planner sidebar, shared view) and README; `.junie/guidelines.md`; `docs/submission/COMPLIANCE.md` (every rule, its status and evidence); video-script checks from the rules; METHODOLOGY test counts; the advisor table no longer runs off its card
- **Checks:** confirmed the repo is public with MIT detected; first commit Nov 27 (inside the period); the example's two drafts match none of the 1,737 GRID games (closest shares 5 of 20 slots), so no real drafts ship; no per-game fields in the shipped bundles; 183 engine, 115 web, 34 pipeline tests; zero high redline findings; all 115 browser checks; no card overflows in any view at 1366x768
- **Needed fixing by hand:** nothing; redline found a double cast in the T13 share reader (`pack.ts`), now a type guard
- **Note:** open items are in COMPLIANCE.md: the JetBrains evidence (pass/fail stage), deploy with a tldraw licence key, the out-of-date write-ups, the video, and team names in the video (ask on Discord)

### 2026-12-26: T10-T13 write-up updates

- **Agent:** Junie (IDE not used)
- **Asked for:** update README, methodology and Devpost text from the T10-T13 task specs, preserving every [Alex] marker
- **Did:** documented T10 scouting as built and T11-T13 as planned in the three write-ups; recorded the documentation update in STATUS
- **Checks:** `pnpm typecheck` passed; `pnpm test` passed (171 engine and 100 web tests)
- **Needed fixing by hand:** nothing
- **Note:** kept the IDE workflow prompt for Alex intact rather than filling it in

### 2026-12-26: T03a kit-tag audit fixes

- **Agent:** Junie (IDE not used)
- **Asked for:** implement reviewed tag changes while avoiding AoE CC labels for merely conditional multi-target effects
- **Did:** corrected source and generated kit tags, added regression tests, and updated the T03a spec and status
- **Checks:** `pnpm import-tags`, `pnpm typecheck`, and `pnpm test` passed (171 engine and 100 web tests)
- **Needed fixing by hand:** nothing; regression checks caught source-data and test-key mistakes, fixed before the final pass
- **Note:** deferred Zaahen's brief CC-immunity tag pending a consistent threshold; human review remains pending

### 2026-12-24: T13, sharing and polish, with a design pass

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t13-polish`
- **Asked for:** go through T13 with the design mindset in place
- **Did:** design tokens and a quieter visual system (`docs/design.md`), tldraw themed to match; read-only series sharing by link or file with "Copy into my workspace"; undo for arrow triggers and notes; closest live position opened in the tree; "Read as game N" in the Lab; first-use hints
- **Checks:** typecheck and build clean; 183 engine, 115 web and 34 pipeline tests; zero high redline findings; 34 new browser checks plus the 81 earlier ones
- **Needed fixing by hand:** nothing; the browser checks found tabular figures widening hyphens (now on number cells only), arrows from the example without `meta.lineId` (undo couldn't find them), and the closest-positions list being empty when no planned move had happened yet (a test setup issue)
- **Note:** the design research (Linear's refresh, Refactoring UI, colour-blind palettes, JetBrains' notes from hackathon judges) is summarised in the chat; the rules that came out of it are in `docs/design.md`

### 2026-12-24: T12, post-series review

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t12-review`
- **Asked for:** do T11 and T12
- **Did:** engine `review.ts` (tests first); store version 8 with grades and notes; the frozen plan kept as `played` after a finished live draft; a Review tab with a series summary and a card per game; notes carried into scouting; the example's main line set
- **Checks:** typecheck and build clean; 183 engine, 104 web and 34 pipeline tests; zero high redline findings; 15 new browser checks plus the 66 earlier ones
- **Needed fixing by hand:** nothing; the browser check found the review reading the edited playbook instead of the frozen one (T07 discarded the copy on "Done"), and redline found a double cast in a T11 test fixture, folded into the T11 commit before either left the workspace
- **Note:** the review grade is the coach's own number, stored and shown, never combined with anything the app computes

### 2026-12-24: T11, draft-state readouts

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t11-readouts`
- **Asked for:** do T11 and T12
- **Did:** engine `readouts.ts` (tests first): top tier still open, enemy options by role, counterpicks left, over one snapshot type for boards and containers; bundle facts with sources; a "Draft state" section in the Lab reading and in live mode
- **Checks:** typecheck and build clean; 179 engine, 100 web and 34 pipeline tests; zero high redline findings; 9 new browser checks plus the 57 earlier ones
- **Needed fixing by hand:** nothing; the file-name check caught `DraftState.tsx` beside `draftState.ts` (the Windows case clash from T05) before it shipped
- **Note:** live entry stores no roles, so "their top laner has picked" needs each champion's usual role; that's a guess the UI doesn't hide (the pick shows next to the player, so a flex pick is visible)

### 2026-12-24: T10, opponent scouting report

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t10-scouting`
- **Asked for:** write T10-T13 and start building, scouting report first
- **Did:** specs for T10-T13 and the schedule in STATUS; `scouting/report.ts` (tests first); store version 7 with scouting notes; a lazy Scouting tab; adding champions, pairs, bans and a comfort-picks container to the Lab; "Scout" links from the Planner and the Lab reading; the note shown in the Planner
- **Checks:** typecheck and build clean; 171 engine, 98 web and 34 pipeline tests; zero high redline findings; 13 new browser checks plus the 44 earlier ones
- **Needed fixing by hand:** nothing; the first browser run found the Lab zooming to 800% when shown from another view, and scouting adds landing in whichever container was selected out of sight. Both fixed, see the T10 "As built"
- **Note:** the zoom bug also hit the Planner's "Open in Lab"; it slipped past the T05 checks because those only asserted that the container was selected, not that it was on screen

### 2026-12-24: redline review and optimization pass

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t09-redline`
- **Asked for:** run the code through redline (github.com/Kevin-Liu-01/redline) to improve optimization
- **Did:** ran redline over 120 files (270 findings) and triaged each high and medium one; fixed the data check passing when git failed, the non-executable pre-commit hook, an O(containers x depth x tokens) scan in `resolveContainer`, SQL built from a fragment, unchecked casts in the store migration, suppressed memo dependencies, position keys, missing fetch timeouts and a personal path; lazy-loaded the Planner; added `pnpm review`, `pnpm --filter web bench` and a redline CI job
- **Checks:** before and after on one benchmark: reading 80 containers 40 -> 2.3 ms, 30 containers 3.1 -> 0.74 ms; 171 engine, 91 web and 34 pipeline tests; all 44 browser checks; zero high findings
- **Needed fixing by hand:** nothing
- **Note:** the two most serious findings weren't style: a safety check that reported "no licensed data" when it couldn't list files, and a hook git silently skipped on macOS and Linux. Unit tests can't catch a check that passes by not running

### 2026-12-21: T08 preparation

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t08-ship`
- **Asked for:** carry on with T08
- **Did:** first-run offer and a worked example (generated by driving the app, then exporting); `vercel.json` and `netlify.toml` with deploy steps; METHODOLOGY (approach, how we built it, limitations) and README; Devpost text, video script and workflow story drafts with marked gaps for Alex
- **Checks:** clean clone builds with `pnpm build`; 9 first-visit browser checks, and the 35 earlier ones still pass
- **Needed fixing by hand:** nothing; the earlier browser checks needed a "Start empty" click once the first-run offer existed
- **Note:** the write-ups state plainly which sessions ran in JetBrains IDEs and which ran Claude outside them, and leave Alex's own IDE workflow for him to describe rather than inventing it

### 2026-12-21: T07, live draft mode

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t07-live-draft`
- **Asked for:** carry on with T07 (and T08)
- **Did:** fixed `matchBranch` flagging a followed plan as blocked (`tokenState`, `planProgress`); engine `live.ts` (tests first); store version 6 with a frozen plan per game; `LiveDraft.tsx` with keyboard champion matching
- **Checks:** typecheck and build clean; 171 engine and 89 web tests; 15 browser checks at 1366x768 on top of the 20 from T05/T06
- **Needed fixing by hand:** nothing; the first screenshots showed the draft strip without side colours (a CSS ordering slip) and a finished draft still listing maybes whose slots had passed, which became an engine rule with its own test
- **Note:** the blocked-plan bug was found while writing the T07 spec, by testing the T06 engine against a followed plan before building on it

### 2026-12-21: T05 and T06, the Planner

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t05-planner-series`
- **Asked for:** start T05 and T06
- **Did:** engine `series.ts` and `playbook.ts` (tests first), `matchBranch` on us/them planned tokens; store version 5 with series and playbooks; JSON export/import of the store and the Lab canvas together; Planner screens (series, game entry, advisor, champion budget, playbook card); Promote in the Lab; React Flow playbook tree; three templates
- **Checks:** typecheck and build clean; 155 engine and 81 web tests; 20 browser checks on the built app (promote, tree, editing an arrow from the Planner, a full draft, a Fearless refusal, export, reload, import, template)
- **Needed fixing by hand:** nothing; the first screenshots showed our slots tinted blue while we were on red side, and the advisor table running past its card, both fixed before delivery
- **Note:** an export without the canvas would have lost Lab data on import, because the canvas sync drops records that have no shape; the file now carries tldraw's document too

### 2026-12-21: T04 committed, merge path checked, T05-T08 specs

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t04-lab-cards`
- **Asked for:** get local `main` and GitHub ready, and prepare the next tasks
- **Did:** committed the T04 working tree (103 files); rehearsed the merges in a scratch clone (PR #3 into `main`, then `main` into T04: no conflicts, and T04 already holds everything in `main`); fast-forwarded local `main`; wrote specs T05-T08 and updated STATUS
- **Checks:** on the exact committed content: typecheck, 127 engine + 65 web + 34 pipeline tests, build and `check-data` all pass
- **Needed fixing by hand:** nothing
- **Note:** the Planner specs build on the Lab's containers and arrows rather than the old board model; T06 proposes that playbooks point at containers instead of copying them, pending Alex's call

### 2026-12-15: T04 steps 3-7 and T02b, the Lab finished

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t04-lab-cards`
- **Asked for:** finish everything left in T03 and T04, then outline the route to `main`
- **Did:** engine `reading.ts`, `versions.ts`, `compare.ts`, `tidy.ts`; side panel with readings, Fearless "already picked", versions, match data and opponent habits; arrow triggers drawn on the canvas; comparison table; pieces; draft board view and back; example canvas. Pipeline: splits by game of the series, champion pairs and ban pairs, bundles rebuilt with every existing number unchanged. Ten blank champions got the suggested core tags
- **Checks:** typecheck and build clean; 127 engine, 65 web and 34 pipeline tests; 63 new browser checks plus the step 2 ones; about 60 frames a second with 60 icons. Stand-in icons were used, because Riot's server wasn't reachable. `pnpm check-data` not run (it calls git)
- **Needed fixing by hand:** nothing yet; Alex hasn't tried it
- **Note:** adding a piece to a container crashed the canvas although typecheck and every unit test passed; only the browser run caught it

### 2026-12-15: T04 step 2, the free canvas

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t04-lab-cards`
- **Asked for:** two tag fixes, suggestions for the ten champions with no core tag, then build step 2 and remove the old slot-filling Lab
- **Did:** champion tokens, containers, label bar and keys, yellow pen, arrows that join containers; `labSync.ts` keeps store and canvas in step; store version 4; `experiment.ts` started in the engine; old boards are read-only. Tag suggestions are in the T03a spec, not applied
- **Checks:** typecheck and build clean; 95 engine and 50 web tests; 40 browser checks (labels, undo and redo, copies, delete, nesting, reload, an old save, two tabs, keyboard only); about 60 frames a second with 60 icons in 6 containers. Real champion icons weren't reachable from the test machine, so stand-in images were used. `pnpm check-data` not run (it calls git)
- **Needed fixing by hand:** nothing yet; Alex hasn't tried it
- **Note:** unit tests passed from the start, and the browser run then found seven real problems, including black ink, strokes cut off at container edges, and a drag that moved the container instead of the icon

### 2026-12-15: T04 step 1, kit tags imported and old design cleared out

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t04-lab-cards`
- **Asked for:** import Alex's 29-tag file, and remove what the freeform redesign makes unnecessary
- **Did:** `scripts/import-kit-tags.mjs` (`pnpm import-tags`), new `kitTags.json`, core/minor/opinion tags in the engine, palette and tag editor; store version 3. Removed the `Comp` type and its store actions and the 11 placeholder tags; updated AGENTS, README, design and the tldraw skill; archived Junie's old T04 plan
- **Checks:** typecheck and build clean; 88 engine and 22 web tests; in a browser, a save made with the old build opened in the new one with its board and tag edits intact. `pnpm check-data` not run (it calls git)
- **Needed fixing by hand:** nothing yet; Alex still has to review the tags (193 core tags on the top 60 champions first)
- **Note:** the old board stays until step 2, because removing it now would leave the Lab with nothing to use

### 2026-12-15: T04 spec rewritten as a freeform Lab

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t04-lab-cards`
- **Asked for:** rewrite the T04 spec around Alex's redesign: free champion icons, containers as draft experiments, yellow lines
- **Did:** new `docs/tasks/T04-lab-cards.md` (7 steps); `docs/STATUS.md` decisions and queue updated; no code changed
- **Checks:** container approach tried in a throwaway project on tldraw 4.5.12 (9 behaviours, all worked); T02b sample sizes measured on the real data
- **Needed fixing by hand:** Alex rejected the slot-by-slot board as too restrictive and set the new direction
- **Note:** the agent first planned around a tldraw class that only exists in newer versions, because the vendored docs are ahead of the installed package; checking the installed code caught it

### 2026-12-15: T03/T04 audit

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t04-lab-cards`; the T04 code so far is Junie's (WebStorm)
- **Asked for:** decide what is finished in T03 and T04 and what still needs building
- **Did:** no code changes; progress and remaining work added to `docs/tasks/T04-lab-cards.md`, `docs/STATUS.md` updated
- **Checks:** on a copy of the working tree: typecheck and build clean, 85 engine + 13 web + 30 pipeline tests pass; Playwright run of sketch mode, lines, copy, delete, undo and reload. `pnpm check-data` not run (it calls git)
- **Needed fixing by hand:** nothing yet; 7 sketch and line fixes listed in the spec
- **Note:** all tests were green while arrows drawn from a pick slot did nothing; only the browser run showed it

### 2026-12-14: T03 Lab draft board, palette and tag manager

- **Agent:** Claude (claude.ai over the desktop bridge), for branch `t03-lab-board`
- **Asked for:** plan and implement T03: shared store, draft-board shape, champion palette; plus coach-editable tags
- **Did:** engine `undoLast`, `clearBoard`, tag merge/edit functions; model tag types; Zustand store persisted to IndexedDB; Data Dragon champion loader with offline fallback; tldraw `DraftBoardShapeUtil`; palette with league stats, filters and tags; tag manager
- **Checks:** 74 engine tests; typecheck and build clean; Playwright: two boards filled (incl. a skipped ban), tags edited, page reloaded with everything kept
- **Needed fixing by hand:** nothing; the first screenshot showed the palette pushed off-screen by a long league name and empty space under the picks, both fixed before delivery
- **Note:** tags are referenced by id and the coach's edits are stored apart from the shipped tags, so renaming is one field and a stats rebuild never wipes customisations

### 2026-12-14: T02 roles, shared SQL and stats bundles

- **Agent:** Claude (claude.ai over the desktop bridge), for branch `t02-team-bundles`
- **Asked for:** plan and implement T02: aggregate stats bundles for leagues and teams, with role inference
- **Did:** `roles.py` + `players.py` (role inference), `game_players.parquet` export, shared `pipeline/sql/views.sql` + `stats/*.sql` + `explore.sql`, `db.py`, `build_bundles.py`, champion tags (contested, blind, late, flex); ruff added to the dev tools
- **Checks:** 30 pipeline tests (hand-counted synthetic league); full build on real data in 20 s; three numbers spot-checked against direct queries; ruff clean
- **Needed fixing by hand:** nothing; the agent's first role method (fixed map coordinates) swapped top and bot in some games and was replaced by anchoring bot lane on the support; a test caught junglers with fewer minion kills than supports
- **Note:** tag thresholds were set from the real distributions, not guessed; a flex check on sampled games showed one false flex (Ashe top) from top/bot inference noise, so a top+bot split now needs a 25% share. The data has no role field at all (empty `roles`, shuffled player order), so roles come from what players did: monster kills, support items and where they stood in minutes 1-5

### 2026-12-14: T01 matchBranch (test-first)

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t01-match-branch`
- **Asked for:** plan and implement T01: which playbook branches are live, pending or broken as a draft unfolds
- **Did:** `packages/engine/src/branch.ts` (`evaluateTrigger`, `matchBranch`) and 27 tests; `Trigger.by` changed from first/second drafter to us/them in `packages/model`
- **Checks:** tests run red first (module missing), then 58/58 engine tests green; typecheck clean for model, engine, web; web build passes
- **Needed fixing by hand:** nothing; 3 tests first failed on bad test data (Azir banned in setup, then picked), which the engine rightly rejected
- **Note:** triggers say "us/them" because under First Selection our pick order can change between games of a series, and a playbook written for game 2 shouldn't break when we end up drafting second

### 2026-12-14: Draft step alignment, data findings, status and task system

- **Agent:** Claude (claude.ai, working on the repo and DataGrip project over the desktop bridge)
- **Asked for:** fix three problems found while exploring the data in DataGrip, then set up a way to keep working across sessions
- **Did:** `draft.py` now assigns the real draft step and first/second drafter (GRID drops skipped bans and renumbers; 2 feeds record actions out of order); trimmed names; skills updated (role order, stat window, data coverage); added `docs/STATUS.md` and `docs/tasks/` T01-T03
- **Checks:** 9 pipeline tests pass; alignment checked on all 1,737 games (1,734 exact, 2 by-team, 1 invalid game with no picks)
- **Needed fixing by hand:** nothing
- **Note:** exploring in DataGrip first caught a data trap (sequence number is not the draft step in 13 games) before any stat was built on it

### 2026-12-14: Engine applyAction and fearlessLockouts (test-first)

- **Agent:** Claude Agent (Claude Code, WebStorm project)
- **Asked for:** vitest tests first, then `applyAction(board, action)` and `fearlessLockouts(previousGames, mode)`
- **Did:** `packages/engine/src/draft.test.ts` (26 tests) and `draft.ts`; changed `Board.lockedOut` in `packages/model` from a flat list to `Lockouts { us, them }`
- **Checks:** tests written and run red first (module missing), then 31/31 engine tests green; `pnpm typecheck` clean for model, engine, web
- **Needed fixing by hand:** nothing; one test typing error caught by typecheck (vitest doesn't typecheck), fixed by the agent
- **Note:** Soft Fearless is per team, so a flat lockout list on the board couldn't express it. Lockouts are keyed us/them, not first/second, because pick order can change between games under First Selection. applyAction returns a result object (error code + warnings) rather than throwing, so the board UI can show why a move is illegal

### 2026-12-14: Repo scaffold

- **Agent:** Claude (claude.ai, before moving into JetBrains)
- **Asked for:** a starting repo matching the design doc's stack and layout
- **Did:** pnpm monorepo (web app with tldraw, model and engine packages), Python pipeline with a draft extractor, agent instructions and skills, data-safety pre-commit hook
- **Checks:** typecheck, 5 engine tests, 2 pipeline tests, production build all passing; draft extractor checked against one real GRID file locally
- **Needed fixing by hand:** nothing yet
- **Note:** found that the GRID license forbids shipping per-game rows, so the hosted demo can only carry aggregate stats; built that into the skills and the hook
