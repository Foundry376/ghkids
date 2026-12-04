import { Actor, Character, RuleAction, RuleTreeItem } from "../../types";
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
