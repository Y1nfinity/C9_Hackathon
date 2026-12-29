# Design rules

DraftGraph is a dense working tool for coaches. The draft board carries the character
(condensed type, side colours, a gold "your turn" slot); everything around it stays quiet.
These rules came out of the T13 design pass. The tokens live at the top of
`apps/web/src/styles.css`.

## Brand: the marked-up scouting sheet

Coaches print scouting sheets, cross out what's gone and highlight what matters, and Fearless is
literally crossing champions off. The app borrows that language:

- **White sheets on a cool grey desk** (`--panel` on `--paper`), navy ink (`--ink`). Panels are flat;
  only things that float (dialogs, hints, menus) cast a shadow.
- **Red pen** (`--red`) for what's gone: struck champions, Fearless locks.
- **Highlighter** (`--marker`, #ffe25a) for what matters now, and only that: the open tab, the slot
  whose turn it is, the main line, the closest position. If everything is highlighted, nothing is.
- **The mark is the draft.** `brand/DraftStrip.tsx` draws the 20 steps of a tournament draft from
  the engine's own order: bans short, picks tall, each in its drafter's side colour, gaps between
  the four phases. It is the logo, the favicon (`public/favicon.svg`) and, filled in, the strip
  under each game tab. Don't redraw it by hand.
- **Type:** Big Shoulders (`--font-display`) for the wordmark, titles and big numbers only: it's
  condensed signage and too narrow below about 16px. Barlow for reading, Barlow Condensed
  (`--font-board`) for small labels on the board and canvas. All three are bundled with the app.
- **Avoid:** all-caps tracked labels, "A · B" meta strings, a shadow under every card, monospace
  for numbers.

## Tokens

| Kind | Tokens | Use |
| --- | --- | --- |
| Space | `--s-2xs` 2, `--s-xs` 4, `--s-sm` 6, `--s-md` 8, `--s-lg` 12, `--s-xl` 16, `--s-2xl` 24, `--s-3xl` 32 | Every padding, gap and margin. No other px values for spacing outside canvas shapes. |
| UI text | `--t-xs` 11, `--t-sm` 12, `--t-md` 13, `--t-base` 14, `--t-lg` 16 | Barlow. Body text is 13-14. |
| Titles | `--title-sm` 19, `--title-md` 23, `--title-lg` 28, `--title-xl` 38 | Big Shoulders (`--font-display`), weight 800. |
| Weight | `--w-normal` 400, `--w-strong` 600 | Two weights for UI text. Nothing lighter than 400. |
| Ink | `--ink` data, `--ink-2` labels, `--ink-3` least important | Rank information with colour and weight before size. |
| Lines | `--line` card edges, `--line-soft` dividers inside a card | Fewer lines: structure comes from spacing first. |
| Sides | `--blue` #2850b4, `--red` #d64b33 (and `-tint`) | 14 points apart in lightness (L* 37 and 51), so they stay apart for colour-blind viewers, and every slot is also labelled (B1, R1). Red on white is 4.3:1: use it for large text, marks and fills, not small body text. |
| Shape | `--r-sm` 4, `--r-md` 6, `--r-lg` 10, `--shadow-2` | Panels are flat; dialogs, floating hints and menus get `--shadow-2`. |

| Colour | every colour is a token in `:root`, with the same names set again under `:root[data-theme="dark"]` | No hex values outside those two blocks (the ban slash is the one exception). Notes and hints use `--note*`; tag kinds `--data-*`, `--kit-*`, `--custom-*`; text on a strong fill `--on-strong`; text on the highlighter `--on-marker`; shadows `rgb(var(--shade) / a)`. |

Dark theme: chosen in the ? menu (System, Light, Dark; System follows the device and is the
default). `src/theme.ts` sets `data-theme` on `<html>` before the first paint, and tldraw follows
through its user preference. Every text pair in the dark set is at least 4.5:1. The highlighter
stays yellow with dark text on it; under the open view and game it becomes an underline in dark.

Canvas shapes (draft board, tokens, containers, arrow labels) keep literal sizes: they are tied to
shape geometry and zoom with the canvas.

## Rules

- **Labels are quieter than data.** Section labels use `.list-title` (12px, semibold, sentence
  case, `--ink-2`); the number or name they label is `--ink` and often bold.
- **Numbers line up.** Anything compared across rows uses tabular figures (`.num`, `.stats`, the
  count classes). Not on running text: this font widens hyphens with tabular figures on.
- **Chrome recedes.** The top nav and side tabs are muted until chosen. Prefer spacing and
  `--line-soft` over borders inside cards.
- **One button shape.** `.panel-button` (30px high, `--r-md`), `.panel-button-strong` for the
  one main action in a view, `.link` for inline actions.
- **Say a thing once.** If a view already explains its keys or actions in a permanent line, it
  gets no first-use hint repeating them (live mode). Don't show an empty stat as a dash: say in a
  sentence why there's nothing yet, and drop table columns that would be all dashes (Review).
- **Setup isn't a tab.** Things a coach does once (editing tags) sit behind a link in the view
  they belong to, with a Done button, rather than taking a tab beside the daily tools.
- **One place for files.** Saving state and backups live in the header's Back up panel, not in
  any one view. "Saved" is quiet; the highlighter marks Back up only when a backup is due (two
  days of changes without one) or a save failed. Destructive actions are red text links.
- **Hints don't cover controls.** First-use hints are inline strips, except in the Lab, where one
  floats in the empty top-left corner of the canvas.
- **Two ways to see a draft.** In order (the 20-step strip) or By side (blue left, red right, as on a
  broadcast; red mirrors blue so both read outward from the middle). One choice, kept in this
  browser, for the Planner and the live draft. By side, steps are labelled by map side as on a
  broadcast (blue's first pick is B1 whoever picks first), and the entry line follows; in order,
  labels go by pick order (B = picks first) as everywhere else. Each half's header says both.
- **One thing per step.** A game page shows one of its four steps (side and order, game plan,
  live draft, review) at a time, each ticked when done. A game opens on its first step not done
  (a finished one on its review) and stays on the step the coach is in until they move.
- **Detail follows zoom.** Below 70% zoom the canvas drops tokens' label lines and notes; the icon,
  slot badge and name stay. Core tags on tokens are off until turned on in the palette; tiles show
  at most two tags, the rest in the tooltip.
- **Check at 1366x768.** Live mode must not scroll at that size (`check/live.py`).
- **tldraw matches the app** through its `--tl-color-*` variables (see the end of `styles.css`).
  tldraw's page menu is replaced by the board bar: a board is a page, named and managed in our UI.
- **Pressure is reasons, not a score.** The row shows each champion with one short tag (its main
  reason) and a count of the others; tapping it shows every reason in words with its count. The order is stated in the list's tooltip: what the plan rides on,
  then kinds of reason, then presence. A reason with thin data is left out, not weighted down.
- **Previews never write.** The live draft's what-if shows a move's effect while the coach types;
  only Enter enters it. Nothing that follows the mouse may change what Enter does.
- **No blank canvas without a next step.** An empty plan shows a card: how to start, the tutorial
  and the worked example. The tutorial teaches on the canvas itself (numbered notes, each above
  containers to try the step on) rather than in a tour that covers the work.
