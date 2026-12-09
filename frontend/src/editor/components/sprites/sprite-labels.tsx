import { Actor, ActorTransform, Character, SpriteLabel } from "../../../types";
import { STAGE_CELL_SIZE } from "../../constants/constants";
import { labelableVariables, labelVariableValue } from "../../utils/character-helpers";

// [a, b, c, d] maps (x, y) to (ax + by, cx + dy), matching SPRITE_TRANSFORM_CSS
// in screen coordinates (y down).
const TRANSFORM_MATRICES: { [key in ActorTransform]: [number, number, number, number] } = {
  "0": [1, 0, 0, 1],
  "90": [0, -1, 1, 0],
  "180": [-1, 0, 0, -1],
  "270": [0, 1, -1, 0],
  "flip-x": [-1, 0, 0, 1],
  "flip-y": [1, 0, 0, -1],
  d1: [0, 1, 1, 0],
  d2: [0, -1, -1, 0],
};

/** Where a label's box lands when the sprite is turned around the center of its anchor square. */
// eslint-disable-next-line react-refresh/only-export-components
export function transformLabelRect(
  rect: SpriteLabel["rect"],
  anchor: { x: number; y: number },
  transform: ActorTransform,
): SpriteLabel["rect"] {
  const [a, b, c, d] = TRANSFORM_MATRICES[transform] ?? TRANSFORM_MATRICES["0"];
  const ox = (anchor.x + 0.5) * STAGE_CELL_SIZE;
  const oy = (anchor.y + 0.5) * STAGE_CELL_SIZE;
  const [x1, y1, x2, y2] = [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y + rect.height],
  ].flatMap(([x, y]) => [ox + a * (x - ox) + b * (y - oy), oy + c * (x - ox) + d * (y - oy)]);
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

const SpriteLabels = ({
  character,
  actor,
  labels,
  anchor = { x: 0, y: 0 },
  transform = "0",
  scale = 1,
  transitionDuration,
}: {
  character: Character;
  actor: Actor | null;
  labels: { [variableId: string]: SpriteLabel } | undefined;
  anchor?: { x: number; y: number };
  transform?: ActorTransform;
  /** Screen pixels per image pixel. */
  scale?: number;
  transitionDuration?: number;
}) => {
  const variableIds = labelableVariables(character).map((v) => v.id);

  return (
    <>
      {Object.entries(labels || {})
        .filter(([variableId]) => variableIds.includes(variableId))
        .map(([variableId, label]) => {
          const rect = transformLabelRect(label.rect, anchor, transform);
          const text = labelVariableValue(character, actor, variableId);
          // Monospace characters are about 0.6em wide, so the text fits without measuring it.
          const fontSize = Math.max(
            4,
            Math.min(rect.height * 0.8, rect.width / (Math.max(1, text.length) * 0.62)),
          );
          return (
            <div
              key={variableId}
              style={{
                position: "absolute",
                left: rect.x * scale,
                top: rect.y * scale,
                width: rect.width * scale,
                height: rect.height * scale,
                transitionProperty: "left, top, width, height",
                transitionDuration: `${transitionDuration ?? 0}ms`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                whiteSpace: "nowrap",
                pointerEvents: "none",
                fontFamily: "monospace",
                fontSize: fontSize * scale,
                fontWeight: label.bold ? "bold" : "normal",
                lineHeight: 1,
                color: label.color,
              }}
            >
              {text}
            </div>
          );
        })}
    </>
  );
};

export default SpriteLabels;
