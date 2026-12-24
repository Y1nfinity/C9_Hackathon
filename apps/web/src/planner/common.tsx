import type { ChampionId, EvidenceRef } from "@c9/model";
import { useEffect } from "react";
import { type BundleIndex, type LeagueBundle, loadIndex, loadLeague, loadTeam, type TeamBundle, useBundles } from "../data/bundles";
import { iconFor, useChampions } from "../data/champions";
import { evidenceText } from "../lab/evidence";

/** A champion's square icon, or its first letters when Data Dragon can't be reached. */
export function Champ({ name, size = 26, dim = false }: { name: ChampionId; size?: number; dim?: boolean }) {
  useChampions((s) => s.status); // re-render once icons arrive
  const icon = iconFor(name);
  return (
    <span className={`champ${dim ? " champ-dim" : ""}`} title={name} style={{ width: size, height: size }}>
      {icon ? <img src={icon} alt="" /> : <span>{name.slice(0, 2)}</span>}
    </span>
  );
}

/** "62% (8 of 13)", greyed when n is under 5; "no games" when there's nothing. */
export function Ev({ e, empty = "no games" }: { e: EvidenceRef | undefined; empty?: string }) {
  if (!e) return <span className="no-data">{empty}</span>;
  return (
    <span className={e.lowEvidence ? "low-evidence" : undefined} title={`${e.statKey}, patches ${e.patchWindow}${e.lowEvidence ? ". Fewer than 5 games" : ""}`}>
      {evidenceText(e)}
    </span>
  );
}

export function useIndex(): BundleIndex | null | undefined {
  const index = useBundles((s) => s.index);
  useEffect(() => loadIndex(), []);
  return index;
}

/** A team's bundle: undefined while loading, null when there's no file for it. */
export function useTeam(id: string | undefined): TeamBundle | null | undefined {
  const team = useBundles((s) => (id ? s.teams[id] : null));
  useEffect(() => {
    if (id) loadTeam(id);
  }, [id]);
  return team;
}

/** The league bundle for a team's league. */
export function useLeagueOf(team: TeamBundle | null | undefined): LeagueBundle | null {
  const index = useIndex();
  const slug = team ? index?.leagues.find((l) => l.league === team.league)?.slug : undefined;
  const league = useBundles((s) => (slug ? (s.leagues[slug] ?? null) : null));
  useEffect(() => {
    if (slug) loadLeague(slug);
  }, [slug]);
  return league;
}

export function teamName(index: BundleIndex | null | undefined, id: string | undefined): string {
  return index?.teams.find((t) => t.teamId === id)?.name ?? (id ? `Team ${id}` : "No team");
}

/** A team chooser, grouped by league. */
export function TeamSelect({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  const index = useIndex();
  const leagues = [...new Set(index?.teams.map((t) => t.league) ?? [])].sort();
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a team</option>
        {leagues.map((league) => (
          <optgroup key={league} label={league}>
            {index?.teams
              .filter((t) => t.league === league)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((t) => (
                <option key={t.teamId} value={t.teamId}>
                  {t.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
