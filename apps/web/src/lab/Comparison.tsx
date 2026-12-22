import { compareReadings } from "@c9/engine";
import { useDraftStore } from "../store/draftStore";
import { statusText, useReadings } from "./readings";

/** Two to four containers side by side along the bottom of the canvas, with differences marked. */
export function Comparison() {
  const ids = useDraftStore((s) => s.comparing);
  const compare = useDraftStore((s) => s.compare);
  const readings = useReadings();
  const shown = ids.flatMap((id) => readings.get(id) ?? []).slice(0, 4);
  if (shown.length < 2) return null;

  return (
    <section className="comparison" aria-label="Comparison">
      <table>
        <thead>
          <tr>
            <td>
              <button type="button" className="panel-button" onClick={() => compare([])}>
                Close
              </button>
            </td>
            {shown.map((r) => (
              <th key={r.container.id} scope="col">
                {r.container.name}
                <span>{statusText(r)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {compareReadings(shown).map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {row.cells.map((cell, i) => (
                <td key={shown[i]?.container.id}>
                  {cell.length === 0 ? (
                    <span className="no-data">none</span>
                  ) : (
                    cell.map((c) => (
                      <span key={c.text} className={c.differs ? "diff" : "same"}>
                        {c.text}
                      </span>
                    ))
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="panel-hint">
        <span className="diff">Highlighted</span> means it isn't the same in all of them.
      </p>
    </section>
  );
}
