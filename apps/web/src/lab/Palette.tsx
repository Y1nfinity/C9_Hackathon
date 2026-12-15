import type { Role, TagDef } from "@c9/model";
import { DRAFT_ORDER, resolveTags, tagDefinitions } from "@c9/engine";
import { useEffect, useMemo, useState } from "react";
import { type BundleIndex, type LeagueBundle, type LeagueChampion, loadIndex, loadLeague } from "../data/bundles";
import { championKey, useChampions } from "../data/champions";
import { BUILT_IN_TAGS, kitTagsFor } from "../data/tags";
import { useDraftStore } from "../store/draftStore";
import { LineEditor } from "./LineEditor";

const ROLES = ["top", "jungle", "mid", "bot", "support"] as const;
const ROLE_LABEL: Record<string, string> = { top: "Top", jungle: "Jungle", mid: "Mid", bot: "Bot", support: "Support" };
const ROLE_MIN_SHARE = 0.15;

interface Row {
  name: string;
  icon: string | null;
  stats: LeagueChampion | undefined;
}

function useLeagueData() {
  const league = useDraftStore((s) => s.league);
  const setLeague = useDraftStore((s) => s.setLeague);
  const [index, setIndex] = useState<BundleIndex | null | undefined>(undefined);
  const [bundle, setBundle] = useState<LeagueBundle | null>(null);

  useEffect(() => {
    void loadIndex().then(setIndex);
  }, []);

  const slug = league ?? index?.leagues.find((l) => l.league === "LCS")?.slug ?? index?.leagues[0]?.slug ?? null;
  useEffect(() => {
    if (!slug) return;
    let live = true;
    void loadLeague(slug).then((b) => live && setBundle(b));
    return () => {
      live = false;
    };
  }, [slug]);

  return { index, bundle, slug, setLeague };
}

export function Palette() {
  const { index, bundle, slug, setLeague } = useLeagueData();
  const champions = useChampions();
  const board = useDraftStore((s) => (s.selectedBoardId ? s.boards[s.selectedBoardId] : undefined));
  const selectedDraftSlot = useDraftStore((s) => s.selectedDraftSlot);
  const play = useDraftStore((s) => s.play);
  const tagEdits = useDraftStore((s) => s.tagEdits);

  const [query, setQuery] = useState("");
  const [role, setRole] = useState<string>("");
  const [pickRole, setPickRole] = useState<Role | "">("");
  const [tag, setTag] = useState<string>("");
  const [mode, setMode] = useState<"pick" | "tags" | "lines">("pick");
  const [inspected, setInspected] = useState<string | null>(null);

  const defs = useMemo(() => tagDefinitions(BUILT_IN_TAGS, tagEdits), [tagEdits]);
  const visibleDefs = defs.filter((d) => !d.hidden);

  const rows: Row[] = useMemo(() => {
    const stats = new Map((bundle?.champions ?? []).map((c) => [championKey(c.champion), c]));
    const names = new Map<string, { name: string; icon: string | null }>();
    for (const [key, info] of Object.entries(champions.byKey)) names.set(key, info);
    for (const c of bundle?.champions ?? []) {
      const key = championKey(c.champion);
      if (!names.has(key)) names.set(key, { name: c.champion, icon: null });
    }
    return [...names.entries()]
      .map(([key, info]) => ({ name: info.name, icon: info.icon, stats: stats.get(key) }))
      .sort((a, b) => (b.stats?.presence.k ?? -1) - (a.stats?.presence.k ?? -1) || a.name.localeCompare(b.name));
  }, [bundle, champions.byKey]);

  const tagsOf = (r: Row): TagDef[] => resolveTags(r.name, r.stats?.tags ?? [], kitTagsFor(r.name), defs, tagEdits);

  const selectedStep =
    board?.mode === "sketch" && selectedDraftSlot?.boardId === board.id ? selectedDraftSlot.step : undefined;
  const target = board
    ? selectedStep
      ? DRAFT_ORDER[selectedStep - 1]
      : DRAFT_ORDER.find((step) => !board.actions.some((action) => action.step === step.step))
    : undefined;
  const used = new Set(
    (board?.actions ?? [])
      .filter((action) => action.step !== selectedStep)
      .map((action) => action.champion)
      .filter((champion): champion is string => champion !== null),
  );
  const targetIsOurs = target ? target.drafter === board?.ourDrafter : false;
  const locked = new Set(target?.type === "pick" ? (targetIsOurs ? board?.lockedOut.us : board?.lockedOut.them) : []);
  const blockedByLaterSteps =
    board?.mode !== "sketch" && target !== undefined && board?.actions.some((action) => action.step > target.step);

  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => {
    if (q && !r.name.toLowerCase().includes(q)) return false;
    if (role && (r.stats?.roles[role]?.value ?? 0) < ROLE_MIN_SHARE) return false;
    if (tag && !tagsOf(r).some((t) => t.id === tag)) return false;
    return true;
  });

  const onTile = (r: Row) => {
    if (mode === "tags") setInspected(r.name);
    else if (mode === "pick") play(r.name, undefined, pickRole || undefined);
  };

  return (
    <aside className="palette" aria-label="Lab tools">
      <div className="palette-top">
        <div className="palette-modes" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "pick"} onClick={() => setMode("pick")}>
            Pick
          </button>
          <button type="button" role="tab" aria-selected={mode === "tags"} onClick={() => setMode("tags")}>
            Edit tags
          </button>
          <button type="button" role="tab" aria-selected={mode === "lines"} onClick={() => setMode("lines")}>
            Lines
          </button>
        </div>
        {mode !== "lines" && (
          <div className="palette-controls">
            <label className="field">
              <span>Stats from</span>
              <select value={slug ?? ""} onChange={(e) => setLeague(e.target.value)} disabled={!index}>
                {index ? (
                  index.leagues.map((l) => (
                    <option key={l.slug} value={l.slug}>
                      {l.league}, patches {l.window.label} ({l.window.games} games)
                    </option>
                  ))
                ) : (
                  <option value="">{index === undefined ? "Loading stats" : "No stats yet: run build_bundles"}</option>
                )}
              </select>
            </label>
            <input
              className="search"
              type="search"
              placeholder="Search champions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search champions"
            />
            <div className="filters">
              <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role" disabled={!bundle}>
                <option value="">Any role</option>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
              <select value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag">
                <option value="">Any tag</option>
                {visibleDefs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <label className="field">
              <span>Assign role to pick</span>
              <select
                value={pickRole}
                onChange={(e) => setPickRole(e.target.value as Role | "")}
                disabled={mode === "tags" || target?.type !== "pick"}
              >
                <option value="">No role</option>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </label>
            {mode === "pick" && (
              <p className="palette-hint">
                {!board
                  ? "Select a board on the canvas, or create one."
                  : blockedByLaterSteps
                    ? "Remove later sketch steps or switch to sketch mode to continue."
                    : target
                      ? `${selectedStep ? "Selected" : "Next"}: step ${target.step}, ${target.drafter === board.ourDrafter ? "our" : "their"} ${target.type}${target.label ? ` (${target.label})` : ""}.`
                      : "This draft is complete."}
              </p>
            )}
            {champions.status === "offline" && <p className="palette-note">Champion icons unavailable offline. Names still work.</p>}
          </div>
        )}
      </div>

      {mode === "tags" && <TagManager defs={defs} inspected={inspected} rows={rows} tagsOf={tagsOf} />}
      {mode === "lines" && <LineEditor />}

      {mode !== "lines" && (
        <ul className="tiles">
          {shown.map((r) => {
            const taken = used.has(r.name);
            const isLocked = locked.has(r.name);
            const tags = tagsOf(r);
            const disabled = mode === "pick" && (taken || isLocked || !board || !target || blockedByLaterSteps);
            return (
              <li key={r.name}>
                <button
                  type="button"
                  className={`tile${taken ? " tile-taken" : ""}${isLocked ? " tile-locked" : ""}${inspected === r.name && mode === "tags" ? " tile-inspected" : ""}`}
                  disabled={disabled}
                  onClick={() => onTile(r)}
                  title={tileTitle(r, taken, isLocked)}
                >
                  {r.icon ? <img src={r.icon} alt="" /> : <span className="tile-initial">{r.name.slice(0, 2)}</span>}
                  <span className="tile-name">{r.name}</span>
                  {r.stats && (
                    <span className="tile-stat">
                      {Math.round((r.stats.presence.value ?? 0) * 100)}% <span className="tile-n">of {r.stats.presence.n}</span>
                    </span>
                  )}
                  {tags.length > 0 && (
                    <span className="tile-tags">
                      {tags.map((t) => (
                        <span key={t.id} className={`tag tag-${t.source}`}>
                          {t.label}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {shown.length === 0 && <li className="tiles-empty">No champions match. Clear the search or filters.</li>}
        </ul>
      )}
    </aside>
  );
}

function tileTitle(r: Row, taken: boolean, locked: boolean): string {
  if (taken) return `${r.name} is already picked or banned in this draft.`;
  if (locked) return `${r.name} is locked out by Fearless for this team.`;
  if (!r.stats) return r.name;
  const p = r.stats.presence;
  const w = r.stats.winRate;
  return `${r.name}: picked or banned in ${p.k} of ${p.n} games; won ${w.k} of ${w.n} picks.`;
}

function TagManager(props: { defs: TagDef[]; inspected: string | null; rows: Row[]; tagsOf: (r: Row) => TagDef[] }) {
  const { defs, inspected, rows, tagsOf } = props;
  const s = useDraftStore();
  const [newLabel, setNewLabel] = useState("");
  const row = rows.find((r) => r.name === inspected);
  const current = new Set(row ? tagsOf(row).map((t) => t.id) : []);
  const defaults = new Set(row ? [...(row.stats?.tags ?? []), ...kitTagsFor(row.name)] : []);

  return (
    <div className="tag-manager">
      {row ? (
        <fieldset className="champ-tags">
          <legend>Tags for {row.name}</legend>
          {defs
            .filter((d) => !d.hidden)
            .map((d) => (
              <label key={d.id} className="check">
                <input
                  type="checkbox"
                  checked={current.has(d.id)}
                  onChange={(e) => s.setChampionTag(row.name, d.id, e.target.checked, defaults.has(d.id))}
                />
                {d.label}
                {defaults.has(d.id) && <span className="check-note">default</span>}
              </label>
            ))}
        </fieldset>
      ) : (
        <p className="palette-hint">Click a champion to edit its tags.</p>
      )}

      <details className="all-tags">
        <summary>Manage all tags</summary>
        <ul>
          {defs.map((d) => (
            <li key={d.id} className={d.hidden ? "tag-row tag-row-hidden" : "tag-row"}>
              <input
                aria-label={`Name of tag ${d.label}`}
                defaultValue={d.label}
                onBlur={(e) => e.target.value.trim() && e.target.value !== d.label && s.renameTag(d.id, e.target.value.trim())}
              />
              <span className="tag-source">{d.source === "data" ? "from stats" : d.source === "kit" ? "kit" : "yours"}</span>
              {d.source === "custom" ? (
                <button type="button" onClick={() => s.deleteTag(d.id)}>
                  Delete
                </button>
              ) : (
                <button type="button" onClick={() => s.setTagHidden(d.id, !d.hidden)}>
                  {d.hidden ? "Show" : "Hide"}
                </button>
              )}
            </li>
          ))}
        </ul>
        <form
          className="new-tag"
          onSubmit={(e) => {
            e.preventDefault();
            if (newLabel.trim()) s.createTag(newLabel.trim());
            setNewLabel("");
          }}
        >
          <input placeholder="New tag name" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} aria-label="New tag name" />
          <button type="submit">Add tag</button>
        </form>
        <button type="button" className="reset" onClick={() => s.resetTags()}>
          Reset all tag changes
        </button>
      </details>
    </div>
  );
}
