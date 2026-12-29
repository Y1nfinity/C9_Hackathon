import type { CompTag, PickRead, Reading, TeamRead } from "@c9/engine";
import { continuations, draftKey, fearlessLockouts, maxGames, pressureChampions, seriesLockouts, slotLabel, snapshotOfReading, toBoard, versionsOf } from "@c9/engine";
import type { Container, Drafter, FearlessMode, SeriesPlan, Side, Token } from "@c9/model";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { type Editor, useValue } from "tldraw";
import { iconFor } from "../data/champions";
import { loadTeam, useBundles } from "../data/bundles";
import { useNav } from "../nav";
import { useTeam } from "../planner/common";
import { DraftState } from "../readouts/DraftState";
import { PressureList } from "../readouts/PressureList";
import { pressureFacts, pressureSource } from "../readouts/pressureFacts";
import { draftStateFacts } from "../readouts/stateFacts";
import { useDraftStore } from "../store/draftStore";
import { ChampionPicker } from "./ChampionPicker";
import { containerPlans } from "./plans";
import { boardToContainer, changeContainer, containerOf, openAsBoard, shapeOfContainer, showContainer, showLine, showTokens, splitVersions } from "./labActions";
import { LineEditor } from "./LineEditor";
import { MatchData } from "./MatchData";
import { Promote } from "./Promote";
import { statusText, useLeague, useReadings } from "./readings";
import { CONTAINER } from "./shapes/ContainerShapeUtil";
import { DRAFT_BOARD, type DraftBoardShape } from "./shapes/DraftBoardShapeUtil";

// The side panel's "This draft" tab: what the selected container, arrow or board says in full, or a
// list of every container when nothing is selected.

/** Space-separated ids of the containers around the selection. */
function selectedContainers(editor: Editor): string {
  const ids = editor.getSelectedShapes().flatMap((s) => {
    const container = s.type === CONTAINER ? s : containerOf(editor, s);
    return container ? [String(container.meta.containerId)] : [];
  });
  return [...new Set(ids)].join(" ");
}

export function ReadingPanel({ editor }: { editor: Editor }) {
  const readings = useReadings();
  const lines = useDraftStore((s) => s.lines);
  const containers = useDraftStore((s) => s.containers);
  const lineId = useDraftStore((s) => s.selectedLineId);
  const pinned = useDraftStore((s) => s.pinnedReading);
  const around = useValue("selected containers", () => selectedContainers(editor), [editor]);
  const selection = useValue("selection", () => editor.getSelectedShapeIds().join(), [editor]);
  const board = useValue("selected board", () => {
    const only = editor.getOnlySelectedShape();
    return only?.type === DRAFT_BOARD ? (only as DraftBoardShape) : null;
  }, [editor]);

  const line = lineId ? lines[lineId] : undefined;
  if (line && !line.removed) {
    return <LineEditor line={line} ignored={continuations({ containers, lines }).ignored.find((i) => i.lineId === line.id)?.reason} />;
  }
  if (board) {
    return (
      <div className="panel-body">
        <h2 className="panel-title">Draft board</h2>
        <p className="panel-hint">Boards are read-only. Turn this one into a container to edit it.</p>
        <button type="button" className="panel-button" onClick={() => boardToContainer(editor, board)}>
          Turn into container
        </button>
      </div>
    );
  }

  const ids = pinned && pinned.selection === selection ? [pinned.containerId] : around.split(" ").filter(Boolean);
  const only = ids.length === 1 && ids[0] ? readings.get(ids[0]) : undefined;
  if (only) return <FullReading key={only.container.id} editor={editor} reading={only} readings={readings} />;
  return <Overview editor={editor} readings={readings} selected={ids} />;
}

// ---- every container ------------------------------------------------------------------------

function Overview({ editor, readings, selected }: { editor: Editor; readings: Map<string, Reading>; selected: string[] }) {
  const compare = useDraftStore((s) => s.compare);
  // Which plan each container is on, kept as a string so moving shapes doesn't re-render this.
  const where = new Map<string, string>(JSON.parse(useValue("container plans", () => JSON.stringify([...containerPlans(editor)]), [editor])) as [string, string][]);
  const current = useValue("current plan", () => editor.getCurrentPageId(), [editor]);
  const pages = useValue("plan names", () => editor.getPages().map((p) => ({ id: p.id as string, name: p.name })), [editor]);
  const all = [...readings.values()];
  const here = all.filter((r) => (where.get(r.container.id) ?? current) === current);
  const elsewhere = pages.filter((p) => p.id !== current).map((p) => ({ ...p, readings: all.filter((r) => where.get(r.container.id) === p.id) })).filter((p) => p.readings.length > 0);

  const item = (r: Reading) => (
    <li key={r.container.id}>
      <button type="button" onClick={() => showContainer(editor, r.container.id)}>
        <b>{r.container.name}</b>
        <span>
          {statusText(r)}
          {r.status === "read" && r.problems.length > 0 && <em>, {r.problems.length} to check</em>}
        </span>
      </button>
    </li>
  );

  return (
    <div className="panel-body">
      {selected.length > 1 ? (
        <>
          <h2 className="panel-title">{selected.length} containers selected</h2>
          <button type="button" className="panel-button" disabled={selected.length > 4} onClick={() => compare(selected)}>
            {selected.length > 4 ? "Select 2 to 4 to compare" : "Compare side by side"}
          </button>
          <Promote ids={selected} />
        </>
      ) : (
        <>
          <h2 className="panel-title">This board</h2>
          <p className="panel-hint">
            {here.length === 0
              ? "Press C and drag around some champions to make a container. Each container is read as one draft."
              : "Click one to read it, or shift-click two to four on the canvas to compare them."}
          </p>
        </>
      )}
      {here.length > 0 && <ul className="overview">{here.map(item)}</ul>}
      {elsewhere.map((p) => (
        <section key={p.id} className="overview-plan" aria-label={`Containers on ${p.name}`}>
          <h3 className="list-title">On {p.name}</h3>
          <ul className="overview">{p.readings.map(item)}</ul>
        </section>
      ))}
    </div>
  );
}

// ---- one container --------------------------------------------------------------------------

interface ReadingProps {
  editor: Editor;
  reading: Reading;
  readings: Map<string, Reading>;
}

function ContainerDraftState({ reading }: { reading: Reading }) {
  const { league } = useLeague();
  const them = useTeam(reading.resolved.teams.them);
  const ours = useTeam(reading.resolved.teams.us);
  const series = useDraftStore((s) => (reading.container.readAs ? s.seriesPlans[reading.container.readAs.seriesId] : undefined));
  const facts = useMemo(() => (league ? draftStateFacts(league, them) : undefined), [league, them]);
  const snapshot = useMemo(() => (facts ? snapshotOfReading(reading, facts.usualRole) : undefined), [reading, facts]);
  // Read as a game of a series, the Fearless cost counts the games that may follow it.
  const context = useMemo(() => {
    if (!league) return undefined;
    const game = reading.container.readAs?.gameNumber;
    return { league, ours, theirs: them, fearless: series?.fearless ?? "full", gamesAfter: series && game ? Math.max(0, maxGames(series.format) - game) : 0 } as const;
  }, [league, ours, them, series, reading.container.readAs?.gameNumber]);
  const pressures = useMemo(() => (context && snapshot ? pressureChampions(snapshot, pressureFacts(context)) : []), [context, snapshot]);
  if (!facts || !snapshot) return null;
  return (
    <Section title="Draft state">
      <DraftState snapshot={snapshot} facts={facts} />
      {context && <PressureList pressures={pressures} source={pressureSource(context)} />}
    </Section>
  );
}

/** A section of the reading; reference sections start folded so the decisions come first. */
export function Section({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="panel-section panel-fold" open={open}>
      <summary>
        <h3>{title}</h3>
      </summary>
      {children}
    </details>
  );
}

function FullReading({ editor, reading, readings }: ReadingProps) {
  const compare = useDraftStore((s) => s.compare);
  const { container, resolved, problems, status, us, them, noTeam, uncounted } = reading;
  const id = container.id;
  const show = (tokens: readonly Token[]) => showTokens(editor, id, tokens.map((t) => t.id));
  const others = [...readings.values()].filter((r) => r.container.id !== id);
  const key = draftKey(reading);
  const twins = key ? others.filter((r) => draftKey(r) === key) : [];
  const parent = resolved.path.length > 1 ? readings.get(resolved.path[resolved.path.length - 2] ?? "") : undefined;
  const tidy = toBoard(reading);

  return (
    <div className="panel-body">
      <h2 className="panel-title">{container.name}</h2>
      <p className="panel-hint">
        {statusText(reading)}
        {parent && (
          <>
            . Continues from{" "}
            <button type="button" className="link" onClick={() => showContainer(editor, parent.container.id)}>
              {parent.container.name}
            </button>
          </>
        )}
      </p>
      {twins.length > 0 && <p className="panel-hint">Same draft as {twins.map((r) => r.container.name).join(", ")}.</p>}

      {status === "read" && (
        <>
          {problems.length > 0 && (
            <Section title="To check">
              <ul className="problems">
                {problems.map((p) => (
                  <li key={p.code + p.message}>
                    <button type="button" onClick={() => (p.lineId ? showLine(editor, p.lineId) : showTokens(editor, id, p.tokenIds))}>
                      {p.message}
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <ContainerDraftState reading={reading} />
          <Team title="Us" team={us} show={show} />
          <Team title="Them" team={them} show={show} />
          {noTeam.length > 0 && (
            <Section title="No team yet">
              <Names tokens={noTeam} show={show} />
            </Section>
          )}
          <VersionList editor={editor} reading={reading} />
          {uncounted.length > 0 && (
            <Section title="Not counted">
              <p className="panel-hint">Label these as a pick, ban or maybe to include them.</p>
              <Names tokens={uncounted} show={show} />
            </Section>
          )}
          {resolved.replaced.length > 0 && (
            <Section title="Changed from earlier" open={false}>
              <ul className="plain">
                {resolved.replaced.map(({ old, by }) => (
                  <li key={old.id}>{replacedText(old, by)}</li>
                ))}
              </ul>
            </Section>
          )}
        </>
      )}

      <Promote ids={[id]} />
      <AlreadyPicked editor={editor} reading={reading} others={others} />
      <Setup editor={editor} reading={reading} />
      {status === "read" && <MatchData reading={reading} />}

      <div className="panel-actions">
        <select
          aria-label="Compare with"
          value=""
          disabled={others.length === 0}
          onChange={(e) => e.target.value && compare([id, e.target.value])}
        >
          <option value="">Compare with…</option>
          {others.map((r) => (
            <option key={r.container.id} value={r.container.id}>
              {r.container.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="panel-button"
          disabled={!tidy}
          title={tidy ? undefined : "Needs at least one slot, and to know who picks first"}
          onClick={() => openAsBoard(editor, reading)}
        >
          Open as draft board
        </button>
      </div>
      {tidy && tidy.leftOut.length > 0 && (
        <p className="panel-hint">The board leaves out {tidy.leftOut.map((t) => t.champion).join(", ")}: no slot of their own.</p>
      )}
    </div>
  );
}

const what = (t: Token) => [t.champion, t.as ? `(${t.as}${t.step ? `, ${slotLabel(t.step)}` : ""})` : ""].filter(Boolean).join(" ");
const replacedText = (old: Token, by: Token) => (old.champion === by.champion ? `${what(old)} is now ${by.as ? what(by) : "unlabelled"}` : `${what(by)} replaces ${what(old)}`);

function Names({ tokens, show }: { tokens: readonly Token[]; show: (t: readonly Token[]) => void }) {
  return (
    <p className="names">
      {tokens.map((t) => (
        <button key={t.id} type="button" className="chip" onClick={() => show([t])}>
          {t.champion}
        </button>
      ))}
    </p>
  );
}

function Team({ title, team, show }: { title: string; team: TeamRead; show: (t: readonly Token[]) => void }) {
  const { picks, bans, tags, missing } = team;
  if (picks.length === 0 && bans.length === 0) return null;
  return (
    <Section title={title}>
      {picks.length > 0 && (
        <ul className="picks-read">
          {picks.map((p) => (
            <PickRow key={p.token.id} pick={p} onClick={() => show([p.token])} />
          ))}
        </ul>
      )}
      {bans.length > 0 && (
        <p className="bans-read">
          <span>Bans</span> {bans.map((t) => t.champion).join(", ")}
        </p>
      )}
      {tags.length > 0 && (
        <dl className="brings">
          {tags.map((t) => (
            <TagRow key={t.tag.id} tag={t} />
          ))}
        </dl>
      )}
      {missing.length > 0 && (
        <p className="lacks">
          <span>Nobody is known for</span>{" "}
          {missing.map(({ tag, minor }) => `${tag.label.toLowerCase()}${minor.length > 0 ? ` (a little from ${minor.join(", ")})` : ""}`).join(", ")}
        </p>
      )}
    </Section>
  );
}

function PickRow({ pick, onClick }: { pick: PickRead; onClick: () => void }) {
  const icon = iconFor(pick.token.champion);
  return (
    <li>
      <button type="button" onClick={onClick}>
        {icon ? <img src={icon} alt="" /> : <span className="mini-initial">{pick.token.champion.slice(0, 2)}</span>}
        <b>{pick.token.champion}</b>
        <span>{[pick.token.step && slotLabel(pick.token.step), pick.role && (pick.roleFrom === "usual" ? `usually ${pick.role}` : pick.role)].filter(Boolean).join(", ")}</span>
      </button>
    </li>
  );
}

function TagRow({ tag: { tag, champions } }: { tag: CompTag }) {
  return (
    <div title={tag.opinion ? `${tag.definition} (opinion, not a fact about the kit)` : tag.definition}>
      <dt>
        {tag.label}
        {tag.opinion && <i> opinion</i>}
      </dt>
      <dd>{champions.join(", ")}</dd>
    </div>
  );
}

const SPLIT_ALL_MAX = 6;

function VersionList({ editor, reading }: { editor: Editor; reading: Reading }) {
  const versions = useMemo(() => versionsOf(reading), [reading]);
  const { groups, loose, list, count, exact } = versions;
  if (groups.length === 0 && loose.length === 0) return null;
  return (
    <Section title={groups.length === 0 ? "Maybes" : `Versions: ${exact ? count : `at least ${count.toLocaleString()}`}`}>
      {groups.length > 0 && (
        <ul className="plain">
          {groups.map((g) => (
            <li key={g.label}>
              <b>{g.label}:</b> {g.options.map((t) => t.champion).join(" or ")}
            </li>
          ))}
        </ul>
      )}
      {groups.length > 0 && count === 0 && <p className="panel-warn">No version works: every maybe is already used or locked by Fearless.</p>}
      {list.length > 0 && (
        <details open={list.length <= 4}>
          <summary>{count > list.length ? `First ${list.length} versions` : list.length === 1 ? "The only version" : "Each version"}</summary>
          {list.length > 1 && list.length <= SPLIT_ALL_MAX && count === list.length && (
            <button type="button" className="panel-button" onClick={() => splitVersions(editor, reading, list)}>
              Split into {list.length} containers
            </button>
          )}
          <ol className="versions">
            {list.map((v) => {
              const text = v.choices.map((t, i) => `${groups[i]?.label} ${t.champion}`).join(", ");
              return (
                <li key={text}>
                  <span>{text}</span>
                  <button type="button" aria-label={`Make a container for ${text}`} onClick={() => splitVersions(editor, reading, [v])}>
                    Make container
                  </button>
                </li>
              );
            })}
          </ol>
        </details>
      )}
      {loose.length > 0 && (
        <p className="panel-hint">
          {loose.map((t) => t.champion).join(", ")}: {groups.length > 0 ? "not in any version, because they have" : "give them"} no open slot, or no team and role.
        </p>
      )}
    </Section>
  );
}

// ---- Fearless and settings ------------------------------------------------------------------

type LockFor = "both" | "us" | "them";

function useChange(editor: Editor, reading: Reading) {
  return (changes: Partial<Omit<Container, "id">>) => {
    const shape = shapeOfContainer(editor, reading.container.id);
    if (shape) changeContainer(editor, shape.id, changes);
  };
}

function AlreadyPicked({ editor, reading, others }: { editor: Editor; reading: Reading; others: Reading[] }) {
  const change = useChange(editor, reading);
  const [team, setTeam] = useState<LockFor>("both");
  const [mode, setMode] = useState<Exclude<FearlessMode, "off">>("full");
  // The container's own locks as saved: the reading's copy also holds any series locks (read as game N).
  const own = useDraftStore((s) => s.containers[reading.container.id]?.lockedOut) ?? reading.container.lockedOut;
  const all = reading.resolved.lockedOut;
  const plans = useDraftStore((s) => s.seriesPlans);
  const index = useBundles((s) => s.index);
  const { readAs } = reading.container;
  const readPlan = readAs ? plans[readAs.seriesId] : undefined;
  const seriesLocks = readPlan && readAs ? seriesLockouts(readPlan, readAs.gameNumber).lockedOut : undefined;
  const { us: teamUs, them: teamThem } = reading.resolved.teams;
  const matching = Object.values(plans).filter((p) => (!teamUs || p.ourTeamId === teamUs) && (!teamThem || p.opponentTeamId === teamThem));
  const seriesName = (p: SeriesPlan) => p.name || `${index?.teams.find((t) => t.teamId === p.ourTeamId)?.name ?? "Us"} vs ${index?.teams.find((t) => t.teamId === p.opponentTeamId)?.name ?? "…"}`;
  const fromWhere = (c: string) =>
    seriesLocks && (seriesLocks.us.includes(c) || seriesLocks.them.includes(c)) && readPlan && readAs ? `Locked by ${seriesName(readPlan)} before game ${readAs.gameNumber}` : "From the container this continues from";

  const add = (us: readonly string[], them: readonly string[]) =>
    change({ lockedOut: { us: [...new Set([...own.us, ...us])], them: [...new Set([...own.them, ...them])] } });
  const addFrom = (id: string) => {
    const from = others.find((r) => r.container.id === id);
    if (!from) return;
    const as = (picks: PickRead[], drafter: Drafter) => picks.map(({ token }) => ({ step: 0, drafter, type: "pick" as const, champion: token.champion }));
    const locks = fearlessLockouts([{ ourDrafter: "first", actions: [...as(from.us.picks, "first"), ...as(from.them.picks, "second")] }], mode);
    add(locks.us, locks.them);
  };
  const who = (c: string) => (all.us.includes(c) && all.them.includes(c) ? "" : all.us.includes(c) ? " (us)" : " (them)");
  const champions = [...new Set([...all.us, ...all.them])];

  return (
    <Section title="Already picked this series" open={Boolean(readAs)}>
      {(matching.length > 0 || readAs) && (
        <label className="field">
          <span>Read as a game of a series</span>
          <select
            aria-label="Read as a game of a series"
            value={readAs ? `${readAs.seriesId}:${readAs.gameNumber}` : ""}
            onChange={(e) => {
              const [seriesId, game] = e.target.value.split(":");
              change({ readAs: seriesId && game ? { seriesId, gameNumber: Number(game) } : undefined });
            }}
          >
            <option value="">Not part of a series</option>
            {(readPlan && !matching.includes(readPlan) ? [...matching, readPlan] : matching).map((p) => (
              <optgroup key={p.id} label={seriesName(p)}>
                {p.games.map((g) => (
                  <option key={g.gameNumber} value={`${p.id}:${g.gameNumber}`}>
                    Game {g.gameNumber}
                    {g.gameNumber > 1 ? `, after ${g.gameNumber - 1} ${g.gameNumber === 2 ? "game" : "games"}` : ""}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      {readAs && !readPlan && <p className="panel-warn">The series this read as was deleted.</p>}
      {champions.length > 0 && (
        <p className="names">
          {champions.map((c) =>
            own.us.includes(c) || own.them.includes(c) ? (
              <button
                key={c}
                type="button"
                className="chip"
                aria-label={`Remove ${c}`}
                onClick={() => change({ lockedOut: { us: own.us.filter((x) => x !== c), them: own.them.filter((x) => x !== c) } })}
              >
                {c}
                {who(c)} ×
              </button>
            ) : (
              <span key={c} className="chip chip-fixed" title={fromWhere(c)}>
                {c}
                {who(c)}
              </span>
            ),
          )}
        </p>
      )}
      <div className="two-fields">
        <ChampionPicker label="Add a champion" value="" clearAfter onPick={(c) => c && add(team === "them" ? [] : [c], team === "us" ? [] : [c])} />
        <label className="field">
          <span>Locked for</span>
          <select value={team} onChange={(e) => setTeam(e.target.value as LockFor)}>
            <option value="both">Both teams</option>
            <option value="us">Us</option>
            <option value="them">Them</option>
          </select>
        </label>
      </div>
      {others.length > 0 && (
        <div className="two-fields">
          <label className="field">
            <span>Add picks from</span>
            <select value="" onChange={(e) => addFrom(e.target.value)}>
              <option value="">A container</option>
              {others.map((r) => (
                <option key={r.container.id} value={r.container.id}>
                  {r.container.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Fearless rule</span>
            <select value={mode} onChange={(e) => setMode(e.target.value as "full" | "soft")}>
              <option value="full">Full, both teams</option>
              <option value="soft">Soft, own picks</option>
            </select>
          </label>
        </div>
      )}
    </Section>
  );
}

const ORDER_NAME: Record<Drafter, string> = { first: "We pick first", second: "They pick first" };

function Setup({ editor, reading }: { editor: Editor; reading: Reading }) {
  const change = useChange(editor, reading);
  const index = useBundles((s) => s.index);
  const { container, resolved, ourDrafter, drafterFrom } = reading;
  const [note, setNote] = useState(container.note ?? "");
  useEffect(() => setNote(container.note ?? ""), [container.note]);
  useEffect(() => {
    for (const id of [resolved.teams.us, resolved.teams.them]) if (id) loadTeam(id);
  }, [resolved.teams.us, resolved.teams.them]);

  const automatic = container.ourDrafter ? "Work it out" : ourDrafter ? `${ORDER_NAME[ourDrafter]} (${drafterFrom === "set" ? "as before" : "from slots"})` : "Not known yet";
  const teamSelect = (label: string, by: "us" | "them") => (
    <label className="field">
      <span>{label}</span>
      <select
        value={container.teams?.[by] ?? ""}
        disabled={!index}
        onChange={(e) => change({ teams: { ...container.teams, [by]: e.target.value || undefined } })}
      >
        <option value="">{container.teams?.[by] || !resolved.teams[by] ? "Not set" : `${index?.teams.find((t) => t.teamId === resolved.teams[by])?.name} (as before)`}</option>
        {[...new Set(index?.teams.map((t) => t.league))].sort().map((league) => (
          <optgroup key={league} label={league}>
            {index?.teams.filter((t) => t.league === league).map((t) => (
              <option key={t.teamId} value={t.teamId}>
                {t.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );

  return (
    <Section title="Setup" open={!container.ourDrafter || !reading.resolved.teams.us || !reading.resolved.teams.them}>
      <div className="two-fields">
        <label className="field">
          <span>Pick order</span>
          <select value={container.ourDrafter ?? ""} onChange={(e) => change({ ourDrafter: (e.target.value || undefined) as Drafter | undefined })}>
            <option value="">{automatic}</option>
            <option value="first">We pick first (B1)</option>
            <option value="second">They pick first</option>
          </select>
        </label>
        <label className="field">
          <span>Our side</span>
          <select value={container.ourSide ?? ""} onChange={(e) => change({ ourSide: (e.target.value || undefined) as Side | undefined })}>
            <option value="">{resolved.ourSide && !container.ourSide ? `${resolved.ourSide === "blue" ? "Blue" : "Red"} (as before)` : "Not set"}</option>
            <option value="blue">Blue</option>
            <option value="red">Red</option>
          </select>
        </label>
        {teamSelect("Our team", "us")}
        {teamSelect("Opponent", "them")}
      </div>
      {resolved.teams.them && (
        <button type="button" className="link" onClick={() => useNav.getState().scout(resolved.teams.them ?? null)}>
          Scout {index?.teams.find((t) => t.teamId === resolved.teams.them)?.name ?? "the opponent"}
        </button>
      )}
      <label className="field">
        <span>Note</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (container.note ?? "") && change({ note: note || undefined })} />
      </label>
    </Section>
  );
}
