import type { ResolvedTag, TagDef } from "@c9/model";
import { resolveTags, tagDefinitions } from "@c9/engine";
import { useMemo, useState } from "react";
import { type LeagueChampion, useBundles } from "../data/bundles";
import { championKey, useChampions } from "../data/champions";
import { BUILT_IN_TAGS, kitTagsFor, kitTagsReviewed } from "../data/tags";
import { labEditor } from "../nav";
import { useDraftStore } from "../store/draftStore";
import { newContainerInView } from "./labActions";
import { useLeague } from "./readings";

const ROLES = ["top", "jungle", "mid", "bot", "support"] as const;
const ROLE_LABEL: Record<string, string> = { top: "Top", jungle: "Jungle", mid: "Mid", bot: "Bot", support: "Support" };
const ROLE_MIN_SHARE = 0.15;

/** Drag data type for a champion dragged from here to the canvas. */
export const CHAMPION_DRAG = "application/x-draftgraph-champion";

interface Row {
  name: string;
  icon: string | null;
  stats: LeagueChampion | undefined;
}

/** Tags under their headings, in definition order. */
function groupTags(defs: readonly TagDef[]): [string, TagDef[]][] {
  const groups = new Map<string, TagDef[]>();
  for (const d of defs) {
    const name = d.source === "custom" ? "Your tags" : (d.group ?? "Other");
    groups.set(name, [...(groups.get(name) ?? []), d]);
  }
  return [...groups.entries()];
}

export function Palette({ mode, onAdd }: { mode: "champions" | "tags"; onAdd: (champion: string, byKeyboard: boolean) => void }) {
  const { slug, league: bundle } = useLeague();
  const index = useBundles((s) => s.index);
  const setLeague = useDraftStore((s) => s.setLeague);
  const champions = useChampions();
  const showIconTags = useDraftStore((s) => s.showIconTags);
  const setShowIconTags = useDraftStore((s) => s.setShowIconTags);
  const setTab = useDraftStore((s) => s.setTab);
  const tagEdits = useDraftStore((s) => s.tagEdits);

  const [query, setQuery] = useState("");
  const [role, setRole] = useState<string>("");
  const [tag, setTag] = useState<string>("");
  const [coreOnly, setCoreOnly] = useState(true);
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

  const tagsOf = (r: Row): ResolvedTag[] => resolveTags(r.name, r.stats?.tags ?? [], kitTagsFor(r.name), defs, tagEdits);

  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => {
    if (q && !r.name.toLowerCase().includes(q)) return false;
    if (role && (r.stats?.roles[role]?.value ?? 0) < ROLE_MIN_SHARE) return false;
    if (tag && !tagsOf(r).some((t) => t.id === tag && (t.core || !coreOnly))) return false;
    return true;
  });

  const onTile = (r: Row, byKeyboard: boolean) => {
    if (mode === "tags") setInspected(r.name);
    else onAdd(r.name, byKeyboard);
  };

  return (
    <>
      <div className="palette-top">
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
                {groupTags(visibleDefs).map(([group, tags]) => (
                  <optgroup key={group} label={group}>
                    {tags.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            {tag && (
              <label className="check check-small">
                <input type="checkbox" checked={coreOnly} onChange={(e) => setCoreOnly(e.target.checked)} />
                Core tags only
              </label>
            )}
            {mode === "champions" && (
              <>
                <div className="palette-row">
                  <p className="palette-hint">Drag a champion onto the canvas, or click to add it to the selected container.</p>
                  <button type="button" className="panel-button" onClick={() => { const editor = labEditor(); if (editor) newContainerInView(editor); }}>
                    New container
                  </button>
                </div>
                <div className="palette-row">
                  <label className="check check-small">
                    <input type="checkbox" checked={showIconTags} onChange={(e) => setShowIconTags(e.target.checked)} />
                    Show core tags on the canvas
                  </label>
                  <button type="button" className="link" onClick={() => setTab("tags")}>
                    Edit tags
                  </button>
                </div>
              </>
            )}
            {mode === "tags" && (
              <div className="palette-row">
                <b>Editing tags</b>
                <button type="button" className="panel-button" onClick={() => setTab("champions")}>
                  Done
                </button>
              </div>
            )}
            {champions.status === "offline" && <p className="palette-note">Champion icons unavailable offline. Names still work.</p>}
        </div>
      </div>

      {mode === "tags" && <TagManager defs={defs} inspected={inspected} rows={rows} tagsOf={tagsOf} />}
      <ul className="tiles">
          {shown.map((r) => {
            const tags = tagsOf(r);
            const { shownTags: core, restTags: minor } = twoTags(tags);
            return (
              <li key={r.name}>
                <button
                  type="button"
                  className={`tile${inspected === r.name && mode === "tags" ? " tile-inspected" : ""}`}
                  draggable={mode === "champions"}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(CHAMPION_DRAG, r.name);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={(e) => onTile(r, e.detail === 0)}
                  title={tileTitle(r, minor)}
                >
                  {r.icon ? <img src={r.icon} alt="" draggable={false} /> : <span className="tile-initial">{r.name.slice(0, 2)}</span>}
                  <span className="tile-name">{r.name}</span>
                  {r.stats && (
                    <span className="tile-stat">
                      {Math.round((r.stats.presence.value ?? 0) * 100)}% <span className="tile-n">of {r.stats.presence.n}</span>
                    </span>
                  )}
                  {tags.length > 0 && (
                    <span className="tile-tags">
                      {core.map((t) => (
                        <span key={t.id} title={tagTitle(t)} className={`tag tag-${t.source}${t.opinion ? " tag-opinion" : ""}`}>
                          {t.label}
                        </span>
                      ))}
                      {minor.length > 0 && <span className="tag tag-more">{core.length > 0 ? `+${minor.length}` : `${minor.length} tags`}</span>}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        {shown.length === 0 && <li className="tiles-empty">No champions match. Clear the search or filters.</li>}
      </ul>
    </>
  );
}

function tagTitle(t: ResolvedTag): string | undefined {
  return t.opinion ? `${t.definition} (opinion, not a fact about the kit)` : t.definition;
}

/**
 * The two tags a card shows: the first core tag from the match data (contested, blind pick...) and
 * the first core kit tag, so a card says both how it's drafted and what it does. The rest are in
 * the card's tooltip.
 */
export function twoTags(tags: readonly ResolvedTag[]): { shownTags: ResolvedTag[]; restTags: ResolvedTag[] } {
  const core = tags.filter((t) => t.core);
  const picks = [core.find((t) => t.source === "data"), core.find((t) => t.source !== "data")].filter((t): t is ResolvedTag => t !== undefined);
  for (const t of core) if (picks.length < 2 && !picks.includes(t)) picks.push(t);
  return { shownTags: picks, restTags: tags.filter((t) => !picks.includes(t)) };
}

function tileTitle(r: Row, minor: ResolvedTag[]): string {
  const also = minor.length > 0 ? ` Other tags: ${minor.map((t) => t.label).join(", ")}.` : "";
  if (!r.stats) return `${r.name}.${also}`;
  const { pickRate, banRate, byGame = {} } = r.stats;
  const games = Object.entries(byGame).map(([bucket, g]) => `${g.presence.k} of ${g.presence.n} in game ${bucket.replace("G", "")}`);
  const split = games.length > 0 ? ` Picked or banned in ${games.join(", ")}.` : "";
  return `${r.name}: picked in ${pickRate.k} and banned in ${banRate.k} of ${pickRate.n} games.${split}${also}`;
}

function TagManager(props: { defs: TagDef[]; inspected: string | null; rows: Row[]; tagsOf: (r: Row) => ResolvedTag[] }) {
  const { defs, inspected, rows, tagsOf } = props;
  const s = useDraftStore();
  const [newLabel, setNewLabel] = useState("");
  const row = rows.find((r) => r.name === inspected);
  const current = new Set(row ? tagsOf(row).map((t) => t.id) : []);
  const kit = new Map((row ? kitTagsFor(row.name) : []).map((t) => [t.id, t]));
  const defaults = new Set([...(row?.stats?.tags ?? []), ...kit.keys()]);

  /** What sits behind a tag on this champion, or what the coach changed. */
  const noteFor = (id: string): string => {
    if (current.has(id) !== defaults.has(id)) return current.has(id) ? "added by you" : "removed by you";
    const t = kit.get(id);
    return t ? [t.core ? "core" : "minor", t.via?.join(" ")].filter(Boolean).join(", ") : "";
  };

  return (
    <div className="tag-manager">
      {row ? (
        <fieldset className="champ-tags">
          <legend>Tags for {row.name}</legend>
          {!kitTagsReviewed(row.name) && <p className="champ-tags-note">Kit tags for {row.name} haven't been reviewed yet.</p>}
          {groupTags(defs.filter((d) => !d.hidden)).map(([group, tags]) => (
            <div key={group} role="group" aria-label={group} className="champ-tags-group">
              <h4>{group}</h4>
              {tags.map((d) => (
                <label key={d.id} className="check" title={d.definition}>
                  <input
                    type="checkbox"
                    checked={current.has(d.id)}
                    onChange={(e) => s.setChampionTag(row.name, d.id, e.target.checked, defaults.has(d.id))}
                  />
                  <span>
                    {d.label}
                    {d.opinion && <span className="check-note"> opinion</span>}
                  </span>
                  <span className="check-note check-why">{noteFor(d.id)}</span>
                </label>
              ))}
            </div>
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
              <span className="tag-source">{d.source === "data" ? "from stats" : d.source === "custom" ? "yours" : d.opinion ? "kit, opinion" : "kit"}</span>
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
