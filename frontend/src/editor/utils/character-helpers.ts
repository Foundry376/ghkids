import { Actor, AppearanceInfo, Character, Characters, RuleAction, RuleTreeItem } from "../../types";
import { deepClone, makeId } from "./utils";

export function defaultAppearanceId(spritesheet: Character["spritesheet"]): string {
  return Object.keys(spritesheet.appearances)[0];
}

/**
 * The appearance highlighted in the Appearances panel, which is also the one
 * the panel's "+" button copies: the appearance the user clicked in the panel,
 * or else the one the selected actor is showing. Ids the character doesn't have
 * (a deleted appearance, or one from a previously selected character) are
 * skipped. Returns null when neither applies.
 */
export function highlightedAppearanceId(
  spritesheet: Character["spritesheet"],
  pickedAppearanceId: string | null,
  selectedActorAppearanceId: string | null,
): string | null {
  for (const id of [pickedAppearanceId, selectedActorAppearanceId]) {
    if (id && spritesheet.appearances[id]) {
      return id;
    }
  }
  return null;
}

/** The variables a sprite can show as labels: its own, then its Horizontal and Vertical position. */
export function labelableVariables(character: Character): { id: string; name: string }[] {
  return [
    ...Object.entries(character.variables || {}).map(([id, v]) => ({ id, name: v.name })),
    { id: "x", name: "Horizontal" },
    { id: "y", name: "Vertical" },
  ];
}

export function labelVariableValue(
  character: Character,
  actor: Actor | null | undefined,
  variableId: string,
): string {
  if (variableId === "x" || variableId === "y") {
    return actor ? String(actor.position[variableId]) : "";
  }
  return actor?.variableValues?.[variableId] ?? character.variables?.[variableId]?.defaultValue ?? "";
}

type VariableOverlay = NonNullable<AppearanceInfo["variableOverlay"]>;
type SpriteLabels = NonNullable<VariableOverlay["spriteLabels"]>;

/** Moves every label box by (dx, dy) image pixels, keeping it inside a width x height image. */
export function moveSpriteLabels(
  labels: SpriteLabels,
  dx: number,
  dy: number,
  width: number,
  height: number,
): SpriteLabels {
  const moved: SpriteLabels = {};
  for (const [id, label] of Object.entries(labels)) {
    const w = Math.min(label.rect.width, width);
    const h = Math.min(label.rect.height, height);
    moved[id] = {
      ...label,
      rect: {
        x: Math.min(Math.max(0, label.rect.x + dx), width - w),
        y: Math.min(Math.max(0, label.rect.y + dy), height - h),
        width: w,
        height: h,
      },
    };
  }
  return moved;
}

const SQUARE = 40;
const ONE_SQUARE_INFO = { anchor: { x: 0, y: 0 }, width: 1, height: 1 };

/**
 * The variable labels an appearance shows.
 *
 * Labels painted onto the sprite ("On") are shared: an appearance whose saved
 * overlay has no `spriteLabels` (never set up, or saved before labels existed)
 * shows the painted labels of the character's first appearance that has some,
 * so a box keeps its "A" when it changes from closed to open. They're lined up
 * on the anchor square and kept inside this appearance's picture.
 *
 * Labels floating above the sprite ("Above") are never shared. Older saves
 * stored them on every drawing, so an appearance with none was chosen that way.
 */
export function variableOverlayForAppearance(
  spritesheet: Character["spritesheet"],
  appearanceId: string,
): { overlay: VariableOverlay | undefined; inherited: boolean } {
  const info = spritesheet.appearanceInfo?.[appearanceId] ?? ONE_SQUARE_INFO;
  const own = spritesheet.appearanceInfo?.[appearanceId]?.variableOverlay;
  if (own?.spriteLabels) {
    return { overlay: own, inherited: false };
  }
  const sourceId = Object.keys(spritesheet.appearances).find(
    (id) =>
      Object.keys(spritesheet.appearanceInfo?.[id]?.variableOverlay?.spriteLabels ?? {}).length > 0,
  );
  if (!sourceId) {
    return { overlay: own, inherited: false };
  }
  const source = spritesheet.appearanceInfo![sourceId]!;
  const visibleVariables = own?.visibleVariables ?? {};
  // A variable this appearance already shows Above isn't painted on too.
  const labels = Object.fromEntries(
    Object.entries(source.variableOverlay!.spriteLabels!).filter(([id]) => !visibleVariables[id]),
  );
  return {
    overlay: {
      showVariables: own?.showVariables ?? false,
      visibleVariables,
      spriteLabels: moveSpriteLabels(
        labels,
        (info.anchor.x - source.anchor.x) * SQUARE,
        (info.anchor.y - source.anchor.y) * SQUARE,
        info.width * SQUARE,
        info.height * SQUARE,
      ),
    },
    inherited: true,
  };
}

/**
 * Returns character ids in the order the Set Character Order dialog and the
 * Library list them: the character drawn in front of the others, whose actors
 * also take their turn first on each step, comes first. `characterZOrder` is
 * stored the other way round (bottom-most first). Characters missing from it
 * go last, since the stage draws them underneath and runs them last.
 */
export function characterIdsFrontFirst(
  characters: Characters,
  characterZOrder: string[],
): string[] {
  const ordered = characterZOrder.filter((id) => characters[id]).reverse();
  const missing = Object.keys(characters).filter((id) => !ordered.includes(id));
  return [...ordered, ...missing];
}

/**
 * Makes an independent copy of a character under a new id. The copy gets its own
 * spritesheet, variables and rules (with fresh rule ids), and every actor in its
 * rules that was the original character now refers to the copy, so the copy's
 * rules act on the copy instead of on the original. Appearance and variable ids
 * are kept, since the copy has the same appearances and variables.
 */
export function cloneCharacter(
  character: Character,
  newId: string,
  overrides: Partial<Pick<Character, "name">> = {},
): Character {
  const copy = deepClone(character);
  const oldId = character.id;

  const retarget = (actor: Actor) => {
    if (actor.characterId === oldId) {
      actor.characterId = newId;
    }
  };
  const retargetAction = (action: RuleAction) => {
    if (action.type === "create") {
      retarget(action.actor);
    }
  };
  const rewrite = (node: RuleTreeItem) => {
    node.id = makeId("rule");
    if (node.type === "rule") {
      Object.values(node.actors).forEach(retarget);
      node.actions.forEach(retargetAction);
    }
    if (node.type === "group-flow" && node.check) {
      node.check.id = `${node.id}-check`;
      Object.values(node.check.actors).forEach(retarget);
    }
    if ("rules" in node) {
      node.rules.forEach(rewrite);
    }
  };
  copy.rules.forEach(rewrite);

  return { ...copy, ...overrides, id: newId };
}
