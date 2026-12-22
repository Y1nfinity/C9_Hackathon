import { useId, useMemo, useState } from "react";
import { championKey, useChampions } from "../data/champions";
import { KIT } from "../data/tags";

/** Every champion's display name. The tag file covers them when Data Dragon is offline. */
export function useChampionNames(): string[] {
  const byKey = useChampions((s) => s.byKey);
  return useMemo(() => {
    const names = new Map(Object.keys(KIT.champions).map((n) => [championKey(n), n]));
    for (const [key, info] of Object.entries(byKey)) names.set(key, info.name);
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }, [byKey]);
}

interface Props {
  label: string;
  value: string;
  /** Only ever called with a real champion's name, or "" when cleared. */
  onPick: (champion: string) => void;
  /** Empty the field after each pick, for adding to a list. */
  clearAfter?: boolean;
}

/** A text field that suggests champions. The engine matches names exactly, so free text won't do. */
export function ChampionPicker({ label, value, onPick, clearAfter = false }: Props) {
  const names = useChampionNames();
  const listId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? value;
  const match = (t: string) => names.find((n) => championKey(n) === championKey(t));
  const unknown = typed !== null && typed.trim() !== "" && !match(typed);

  const commit = (t: string) => {
    const name = match(t);
    if (!name && t.trim() !== "") return;
    if (name !== value || clearAfter) onPick(name ?? "");
    setTyped(clearAfter && name ? "" : null);
  };

  return (
    <label className="field">
      <span>{label}</span>
      <input
        list={listId}
        value={text}
        placeholder="Type a champion"
        aria-invalid={unknown}
        onChange={(e) => {
          setTyped(e.target.value);
          // Choosing from the list arrives as one change to a full name.
          const inserted = (e.nativeEvent as InputEvent).inputType;
          if ((inserted === undefined || inserted === "insertReplacementText") && match(e.target.value)) commit(e.target.value);
        }}
        onKeyDown={(e) => e.key === "Enter" && commit(text)}
        onBlur={() => commit(text)}
      />
      <datalist id={listId}>
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {unknown && <span className="field-note">No champion is called that. Pick one from the list.</span>}
    </label>
  );
}
