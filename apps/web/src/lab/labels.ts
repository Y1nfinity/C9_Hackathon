import type { Drafter, Token, TokenLabels } from "@c9/model";
import { DRAFT_ORDER, nthStep, slotLabel } from "@c9/engine";

// Pure rules for what a click or key press does to a token's labels.

export type LabelChange =
  | { kind: "by"; by: "us" | "them" }
  | { kind: "as"; as: "pick" | "ban" | "maybe" }
  | { kind: "slot"; n: number }
  | { kind: "step"; step: number | undefined }
  | { kind: "role"; role: Token["role"] }
  | { kind: "addNote"; note: string }
  | { kind: "removeNote"; note: string };

const typeOf = (as: TokenLabels["as"]) => (as === "ban" ? "ban" : "pick");

/** Put a step on a token. A step also says pick or ban, so fill that in if it's blank. */
function withStep(labels: TokenLabels, step: number | undefined): TokenLabels {
  const slot = step === undefined ? undefined : DRAFT_ORDER[step - 1];
  if (!slot) return { ...labels, step: undefined };
  return { ...labels, step: slot.step, as: labels.as && typeOf(labels.as) === slot.type ? labels.as : slot.type };
}

/**
 * Change the labels of every selected token. Pressing a label that all of them already have takes
 * it off again. `drafterOf` says whether we draft first where a token sits.
 */
export function changeLabels(tokens: readonly Token[], change: LabelChange, drafterOf: (t: Token) => Drafter): Token[] {
  const all = (test: (t: Token) => boolean) => tokens.length > 0 && tokens.every(test);
  switch (change.kind) {
    case "by": {
      const off = all((t) => t.by === change.by);
      return tokens.map((t) => ({ ...t, by: off ? undefined : change.by }));
    }
    case "as": {
      const off = all((t) => t.as === change.as);
      return tokens.map((t) => {
        const keepsStep = t.step !== undefined && DRAFT_ORDER[t.step - 1]?.type === typeOf(change.as);
        return { ...t, as: off ? undefined : change.as, step: keepsStep && !off ? t.step : undefined };
      });
    }
    case "slot": {
      const stepFor = (t: Token) => {
        const ours = drafterOf(t);
        const drafter = t.by === "them" ? (ours === "first" ? "second" : "first") : ours;
        return nthStep(drafter, typeOf(t.as), change.n);
      };
      const off = all((t) => t.step !== undefined && t.step === stepFor(t));
      return tokens.map((t) => ({ ...t, ...withStep(t, off ? undefined : stepFor(t)) }));
    }
    case "step":
      return tokens.map((t) => ({ ...t, ...withStep(t, change.step) }));
    case "role":
      return tokens.map((t) => ({ ...t, role: change.role }));
    case "addNote": {
      const note = change.note.trim();
      if (!note) return [...tokens];
      return tokens.map((t) => ({ ...t, notes: [...(t.notes ?? []).filter((n) => n !== note), note] }));
    }
    case "removeNote":
      return tokens.map((t) => ({ ...t, notes: (t.notes ?? []).filter((n) => n !== change.note) }));
  }
}

/** A token's labels in words: "us pick B2, mid". The icon itself shows the slot as a badge instead. */
export function describeLabels(t: TokenLabels, { withSlot = true } = {}): string {
  const slot = t.step === undefined || !withSlot ? undefined : slotLabel(t.step);
  const isBan = t.as === "ban" && slot !== undefined; // the slot name already says "ban"
  const what = [t.by, isBan ? undefined : t.as, slot].filter(Boolean).join(" ");
  return [what, t.role].filter(Boolean).join(", ");
}
