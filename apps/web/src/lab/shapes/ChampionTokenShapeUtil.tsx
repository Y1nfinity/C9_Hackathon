import { resolveTags, slotLabel, tagDefinitions } from "@c9/engine";
import { memo, useMemo } from "react";
import { BaseBoxShapeUtil, HTMLContainer, type RecordProps, T, type TLShape } from "tldraw";
import { iconFor, useChampions } from "../../data/champions";
import { BUILT_IN_TAGS, kitTagsFor } from "../../data/tags";
import { useDraftStore } from "../../store/draftStore";
import { describeLabels } from "../labels";

// One champion icon on the canvas. The shape stores only the token's id and `rev` (see LabMemory
// in labSync); the champion and its labels live in the shared store.

export const CHAMPION_TOKEN = "champion-token";

declare module "tldraw" {
  export interface TLGlobalShapePropsMap {
    [CHAMPION_TOKEN]: { w: number; h: number; tokenId: string; rev: string };
  }
}

export type ChampionTokenShape = TLShape<typeof CHAMPION_TOKEN>;

export const TOKEN_W = 96;
export const TOKEN_H = 96;
/** Room for one token when laying them out: the box plus the notes and tags that hang below it. */
export const TOKEN_CELL = { w: 108, h: 152 };

const TAGS_SHOWN = 2;

export class ChampionTokenShapeUtil extends BaseBoxShapeUtil<ChampionTokenShape> {
  static override type = CHAMPION_TOKEN;
  static override props: RecordProps<ChampionTokenShape> = { w: T.number, h: T.number, tokenId: T.string, rev: T.string };

  override getDefaultProps(): ChampionTokenShape["props"] {
    return { w: TOKEN_W, h: TOKEN_H, tokenId: "", rev: "" };
  }

  override canResize() {
    return false;
  }

  override canEdit() {
    return false;
  }

  /** Arrows attach to the container around an icon, never to the icon, so they always join experiments. */
  override canBind() {
    return false;
  }

  override hideRotateHandle() {
    return true;
  }

  override getAriaDescriptor(shape: ChampionTokenShape) {
    const token = useDraftStore.getState().tokens[shape.props.tokenId];
    return token ? [token.champion, describeLabels(token), ...(token.notes ?? [])].filter(Boolean).join(", ") : undefined;
  }

  override component(shape: ChampionTokenShape) {
    return (
      <HTMLContainer style={{ width: shape.props.w, height: shape.props.h }}>
        <TokenView tokenId={shape.props.tokenId} />
      </HTMLContainer>
    );
  }

  override indicator(shape: ChampionTokenShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={10} />;
  }
}

const TokenView = memo(function TokenView({ tokenId }: { tokenId: string }) {
  const token = useDraftStore((s) => s.tokens[tokenId]);
  useChampions((s) => s.status); // re-render when icons arrive

  if (!token) return <div className="token token-missing">Champion data is missing. Delete this icon.</div>;

  const icon = iconFor(token.champion);
  const summary = describeLabels(token, { withSlot: false });
  return (
    <div className={`token token-${token.by ?? "none"} token-${token.as ?? "open"}`}>
      <span className="token-icon">
        {icon ? <img src={icon} alt="" draggable={false} /> : <span className="token-initial">{token.champion.replace(/[^A-Za-z]/g, "").slice(0, 3)}</span>}
        {token.step !== undefined && <span className="token-slot">{slotLabel(token.step)}</span>}
      </span>
      <span className="token-name">{token.champion}</span>
      <span className="token-summary">{summary || "no labels"}</span>
      <span className="token-below">
        {(token.notes ?? []).map((note) => (
          <span key={note} className="token-note">
            {note}
          </span>
        ))}
        <KitTags champion={token.champion} />
      </span>
    </div>
  );
});

function KitTags({ champion }: { champion: string }) {
  const show = useDraftStore((s) => s.showIconTags);
  const edits = useDraftStore((s) => s.tagEdits);
  const core = useMemo(
    () => resolveTags(champion, [], kitTagsFor(champion), tagDefinitions(BUILT_IN_TAGS, edits), edits).filter((t) => t.core),
    [champion, edits],
  );
  if (!show || core.length === 0) return null;
  const more = core.length - TAGS_SHOWN;
  return (
    <span className="token-tags">
      {core.slice(0, TAGS_SHOWN).map((t, i) => (
        <span key={t.id}>
          {i > 0 && ", "}
          {t.opinion ? <i>{t.label}</i> : t.label}
        </span>
      ))}
      {more > 0 && ` +${more}`}
    </span>
  );
}
