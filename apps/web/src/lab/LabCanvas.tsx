import { Tldraw } from "tldraw";
import "tldraw/tldraw.css";

// The Lab: an infinite canvas for sketching drafts.
// Next: custom shapes (draft board, champion token, line arrow, comp card, piece card,
// team profile card). See .agents/skills/tldraw-shape before adding one.
export function LabCanvas() {
  return (
    <div className="lab-canvas">
      <Tldraw persistenceKey="draft-lab" />
    </div>
  );
}
