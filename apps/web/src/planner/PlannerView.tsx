import { DRAFT_ORDER } from "@c9/engine";

// The Planner: series overview, playbook editor, live draft mode, post-series review.
// Placeholder: shows the draft order from the engine to prove the packages are wired up.
export function PlannerView() {
  return (
    <section className="planner">
      <h1>Planner</h1>
      <p>Series plans and playbooks will live here.</p>
      <ol className="draft-order">
        {DRAFT_ORDER.map((s) => (
          <li key={s.step} data-drafter={s.drafter} data-type={s.type}>
            {s.type === "pick" ? s.label : `${s.drafter} ban`}
          </li>
        ))}
      </ol>
    </section>
  );
}
