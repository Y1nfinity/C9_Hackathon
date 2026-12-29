import type { Reading } from "@c9/engine";
import type { EvidenceRef } from "@c9/model";
import { type TeamBundle, useBundles } from "../data/bundles";
import { championKey } from "../data/champions";
import { banPairsAmong, championEvidence, evidence, evidenceText, pairsAmong, teamBans, teamFirstRotation } from "./evidence";
import { useLeague } from "./readings";

// Numbers behind a reading. Each is an EvidenceRef: a share, how many games it comes from, and the
// patches. It shows what happened, not what to do.

/** A share in a table cell. The games it's out of are in the column heading; "–" means no data. */
function Share({ of }: { of: EvidenceRef | undefined }) {
  if (!of) return <td className="no-data">–</td>;
  return (
    <td className={of.lowEvidence ? "low-evidence" : undefined} title={`${evidenceText(of)}, patches ${of.patchWindow}`}>
      {Math.round(of.value * 100)}%
    </td>
  );
}

export function MatchData({ reading }: { reading: Reading }) {
  const { league } = useLeague();
  const teams = useBundles((s) => s.teams);
  const { us: usId, them: themId } = reading.resolved.teams;
  const them = themId ? teams[themId] : undefined;
  const us = usId ? teams[usId] : undefined;
  if (!league) return null;

  const champions = [...new Map(reading.resolved.tokens.map((t) => [championKey(t.champion), t.champion])).values()];
  const rows = champions.map((champion) => ({ champion, data: championEvidence(league, champion) }));
  const known = rows.flatMap((r) => (r.data ? [r.data] : []));
  const unseen = rows.filter((r) => !r.data).map((r) => r.champion);
  const ourPicks = [...reading.us.picks.map((p) => p.token.champion), ...reading.maybes.filter((t) => t.by === "us").map((t) => t.champion)];
  const pairs = pairsAmong(league, [...new Set(ourPicks)]);
  const ourPairs = us ? pairsAmong(us, [...new Set(ourPicks)], us.teamId) : [];
  const banPairs = banPairsAmong(league, reading.us.bans, reading.them.bans);
  const buckets = known[0]?.byGame ?? [];
  const side = reading.resolved.ourSide;

  return (
    <details className="panel-section panel-fold">
      <summary>
        <h3>From match data</h3>
      </summary>
      <p className="panel-hint">
        {league.league}, patches {league.window.label}, {league.window.games} games.
      </p>
      {known.length > 0 && (
        <table className="stats">
          <thead>
            <tr>
              <th rowSpan={2} scope="col">
                Champion
              </th>
              <th scope="col">Picked</th>
              <th scope="col">Banned</th>
              {buckets.length > 0 && (
                <th colSpan={buckets.length} scope="colgroup">
                  Either, in game
                </th>
              )}
            </tr>
            <tr>
              <td>of {league.window.games}</td>
              <td>of {league.window.games}</td>
              {buckets.map((b) => (
                <td key={b.bucket}>
                  <b>{b.bucket.replace("G", "")}</b> of {b.present.n}
                </td>
              ))}
            </tr>
          </thead>
          <tbody>
            {known.map((c) => (
              <tr key={c.champion}>
                <th scope="row">{c.champion}</th>
                <Share of={c.picked} />
                <Share of={c.banned} />
                {buckets.map((b) => (
                  <Share key={b.bucket} of={c.byGame.find((g) => g.bucket === b.bucket)?.present} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {unseen.length > 0 && <p className="panel-hint">Not picked or banned in these games: {unseen.join(", ")}.</p>}

      {(pairs.length > 0 || ourPairs.length > 0) && (
        <>
          <h4>Played together</h4>
          <ul className="plain">
            {pairs.map((p) => (
              <li key={p.a + p.b}>
                {p.a} + {p.b}: {p.together.k} of {p.together.n} games
              </li>
            ))}
            {ourPairs.map((p) => (
              <li key={`us${p.a}${p.b}`}>
                {p.a} + {p.b}, {us?.name} only: {p.together.k} of {p.together.n} games
              </li>
            ))}
          </ul>
        </>
      )}
      {banPairs.length > 0 && (
        <>
          <h4>Bans often traded in the first phase</h4>
          <ul className="plain">
            {banPairs.slice(0, 4).map((p) => (
              <li key={p.a + p.b}>
                {p.a} and {p.b}: {p.together.k} of {p.together.n} games. Chance alone would give about {Math.round(p.expected)}.
              </li>
            ))}
          </ul>
        </>
      )}

      {them && <TeamHabits team={them} reading={reading} side={side && (side === "blue" ? "red" : "blue")} order={reading.ourDrafter && (reading.ourDrafter === "first" ? "second" : "first")} />}
      {us && <TeamCard team={us} />}
    </details>
  );
}

const SHOWN = 6;

function TeamHabits(props: { team: TeamBundle; reading: Reading; side: "blue" | "red" | undefined; order: "first" | "second" | undefined }) {
  const { team, reading, side, order } = props;
  const ours = new Set([...reading.us.picks.map((p) => p.token), ...reading.maybes.filter((t) => t.by === "us")].map((t) => championKey(t.champion)));
  const bans = teamBans(team, side);
  const picks = teamFirstRotation(team, order);
  const theyBanOurs = bans.filter((b) => ours.has(championKey(b.champion)));
  const row = (r: (typeof bans)[number]) => (
    <li key={r.champion} className={r.rate.lowEvidence ? "low-evidence" : undefined}>
      {r.champion}: {evidenceText(r.rate)}
    </li>
  );
  return (
    <>
      <h4>
        {team.name}, patches {team.window.label}
      </h4>
      {theyBanOurs.length > 0 && (
        <p className="panel-hint">They ban {theyBanOurs.map((b) => `${b.champion} in ${b.rate.k} of ${b.rate.n} games`).join(", ")}.</p>
      )}
      <div className="two-fields">
        <div>
          <p className="list-title">Their bans{side ? ` on ${side}` : ""}</p>
          <ul className="plain">{bans.slice(0, SHOWN).map(row)}</ul>
        </div>
        <div>
          <p className="list-title">First rotation{order ? `, picking ${order}` : ""}</p>
          <ul className="plain">{picks.slice(0, SHOWN).map(row)}</ul>
        </div>
      </div>
      <TeamCard team={team} />
    </>
  );
}

/** Who plays for a team and what they play most. */
function TeamCard({ team }: { team: TeamBundle }) {
  const record = evidence("team.record", team.record, team.window, team.teamId);
  return (
    <details className="team-card">
      <summary>{team.name}: players and champions</summary>
      <p className="panel-hint">
        Patches {team.window.label}
        {record && `, won ${record.k} of ${record.n} games`}. Games on each champion in brackets.
      </p>
      <ul className="plain">
        {team.roster.map((p) => (
          <li key={p.playerId}>
            <b>{p.name}</b> {p.role}, {p.games} games:{" "}
            {[...p.pool]
              .sort((a, b) => b.winRate.n - a.winRate.n)
              .slice(0, SHOWN)
              .map((c) => `${c.champion} (${c.winRate.n})`)
              .join(", ")}
          </li>
        ))}
      </ul>
    </details>
  );
}
