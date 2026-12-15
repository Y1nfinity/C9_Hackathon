import type { ResolvedTag, TagDef } from "@c9/model";
import { resolveTags, tagDefinitions } from "@c9/engine";
import { useEffect, useMemo, useState } from "react";
import { type BundleIndex, type LeagueBundle, type LeagueChampion, loadIndex, loadLeague } from "../data/bundles";
import { championKey, useChampions } from "../data/champions";
import { BUILT_IN_TAGS, kitTagsFor, kitTagsReviewed } from "../data/tags";
import { useDraftStore } from "../store/draftStore";
import { LineEditor } from "./LineEditor";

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

export function Palette({ onAdd }: { onAdd: (champion: string, byKeyboard: boolean) => void }) {
  const { index, bundle, slug, setLeague } = useLeagueData();
  const champions = useChampions();
  const showIconTags = useDraftStore((s) => s.showIconTags);
  const setShowIconTags = useDraftStore((s) => s.setShowIconTags);
  const tagEdits = useDraftStore((s) => s.tagEdits);

  const [query, setQuery] = useState("");
  const [role, setRole] = useState<string>("");
  const [tag, setTag] = useState<string>("");
  const [coreOnly, setCoreOnly] = useState(true);
  const [mode, setMode] = useState<"champions" | "tags" | "lines">("champions");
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
    <aside className="palette" aria-label="Lab tools">
      <div className="palette-top">
        <div className="palette-modes" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "champions"} onClick={() => setMode("champions")}>
            Champions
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
                {groupTags(visibleDefs).map(([group, tags]) => (
                  <optgroup key={group} label={group}>
                    {tags.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                        {d.opinion ? " (opinion)" : ""}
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
                <p className="palette-hint">Drag a champion onto the canvas, or click to add it to the selected container.</p>
                <label className="check check-small">
                  <input type="checkbox" checked={showIconTags} onChange={(e) => setShowIconTags(e.target.checked)} />
                  Show core tags on the canvas
                </label>
              </>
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
            const tags = tagsOf(r);
            const core = tags.filter((t) => t.core);
            const minor = tags.filter((t) => !t.core);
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
                      {minor.length > 0 && <span className="tag tag-more">{core.length > 0 ? `+${minor.length}` : `${minor.length} minor`}</span>}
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

function tagTitle(t: ResolvedTag): string | undefined {
  return t.opinion ? `${t.definition} (opinion, not a fact about the kit)` : t.definition;
}

function tileTitle(r: Row, minor: ResolvedTag[]): string {
  const also = minor.length > 0 ? ` Minor tags: ${minor.map((t) => t.label).join(", ")}.` : "";
  if (!r.stats) return `${r.name}.${also}`;
  const p = r.stats.presence;
  const w = r.stats.winRate;
  return `${r.name}: picked or banned in ${p.k} of ${p.n} games; won ${w.k} of ${w.n} picks.${also}`;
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
