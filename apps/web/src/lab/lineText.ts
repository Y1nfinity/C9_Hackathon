import { type IgnoredLine, slotLabel } from "@c9/engine";
import type { Party, Trigger } from "@c9/model";

const WHO: Record<Party, string> = { us: "we", them: "they" };

export const needsChampion = (t: Trigger) => t.kind !== "always" && !t.champion;

/** What an arrow says: "if they ban Orianna". */
export function triggerText(t: Trigger): string {
  if (t.kind === "always") return "always";
  const champion = t.champion || "…";
  if (t.kind === "open-at") return `if ${champion} is open at ${slotLabel(t.step)}`;
  if (!t.by) return `if ${champion} is ${t.kind}`;
  return `if ${WHO[t.by]} ${t.kind === "banned" ? "ban" : "pick"} ${champion}`;
}

export const WHY_IGNORED: Record<IgnoredLine["reason"], string> = {
  "second-parent": "not read: only the first arrow in counts",
  loop: "not read: this makes a loop",
  "not-container": "not read: an old draft board can't be continued",
};
