export { DRAFT_ORDER, stepAt } from "./draftOrder";
export type { DraftStep, Phase } from "./draftOrder";
export { applyAction, fearlessLockouts, NO_LOCKOUTS } from "./draft";
export type { ApplyResult, DraftError, DraftErrorCode, DraftWarning } from "./draft";

// TODO (build with tests first, see .agents/skills/draft-rules):
// - matchBranch(playbook, actionsSoFar): which branch is live, which conditions broke
