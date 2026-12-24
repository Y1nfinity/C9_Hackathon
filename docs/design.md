# Design rules

DraftGraph is a dense working tool for coaches. The draft board carries the character
(condensed type, side colours, a gold "your turn" slot); everything around it stays quiet.
These rules came out of the T13 design pass. The tokens live at the top of
`apps/web/src/styles.css`.

## Tokens

| Kind | Tokens | Use |
| --- | --- | --- |
| Space | `--s-2xs` 2 · `--s-xs` 4 · `--s-sm` 6 · `--s-md` 8 · `--s-lg` 12 · `--s-xl` 16 · `--s-2xl` 24 · `--s-3xl` 32 | Every padding, gap and margin. No other px values for spacing outside canvas shapes. |
| UI text | `--t-xs` 11 · `--t-sm` 12 · `--t-md` 13 · `--t-base` 14 · `--t-lg` 16 | Barlow. Body text is 13-14. |
| Titles | `--title-sm` 17 · `--title-md` 20 · `--title-lg` 24 · `--title-xl` 30 | Barlow Condensed, weight 700. |
| Weight | `--w-normal` 400 · `--w-strong` 600 | Two weights for UI text. Nothing lighter than 400. |
| Ink | `--ink` data · `--ink-2` labels · `--ink-3` least important | Rank information with colour and weight before size. |
| Lines | `--line` card edges · `--line-soft` dividers inside a card | Fewer lines: structure comes from spacing first. |
| Sides | `--blue`, `--red` (and `-tint`) | They differ in lightness as well as hue, and every slot is also labelled (B1, R1): colour is never the only signal. |
| Shape | `--r-sm` 4 · `--r-md` 6 · `--r-lg` 10 · `--shadow-1` · `--shadow-2` | Cards get `--shadow-1`; dialogs and floating hints `--shadow-2`. |

Canvas shapes (draft board, tokens, containers, arrow labels) keep literal sizes: they are tied to
shape geometry and zoom with the canvas.

## Rules

- **Labels are quieter than data.** Section labels use `.list-title` (11px, uppercase,
  letter-spaced, `--ink-3`); the number or name they label is `--ink` and often bold.
- **Numbers line up.** Anything compared across rows uses tabular figures (`.num`, `.stats`, the
  count classes). Not on running text: this font widens hyphens with tabular figures on.
- **Chrome recedes.** The top nav and side tabs are muted until chosen. Prefer spacing and
  `--line-soft` over borders inside cards.
- **One button shape.** `.panel-button` (30px high, `--r-md`), `.panel-button-strong` for the
  one main action in a view, `.link` for inline actions.
- **Hints don't cover controls.** First-use hints are inline strips, except in the Lab, where one
  floats in the empty top-left corner of the canvas.
- **Check at 1366x768.** Live mode must not scroll at that size (`check/live.py`).
- **tldraw matches the app** through its `--tl-color-*` variables (see the end of `styles.css`);
  unused tldraw UI (the page menu) is hidden.
