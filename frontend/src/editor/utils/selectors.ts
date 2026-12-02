import u from "updeep";

import { EditorState, Stage, World } from "../../types";
import InitialStage from "../reducers/initial-state-stage";

export function getStages(state: EditorState) {
  return state.world.stages;
}

const levelNameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The world's levels in the order the editor lists them. Levels used to be
 * created with the same `order` as Level 1, and the server doesn't keep the
 * order of the stages' keys, so for ties put the game's original first level
 * first and the rest by name ("Level 2" before "Level 10").
 */
export function getStagesListForWorld(world: Pick<World, "stages">): Stage[] {
  return Object.values(world.stages).sort(
    (a, b) =>
      (a.order ?? 0) - (b.order ?? 0) ||
      Number(b.id === InitialStage.id) - Number(a.id === InitialStage.id) ||
      levelNameCollator.compare(a.name ?? "", b.name ?? "") ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export function getStagesList(state: EditorState) {
  return getStagesListForWorld(state.world);
}

export function getCurrentStage(state: EditorState) {
  return getCurrentStageForWorld(state.world);
}

export function getCurrentStageForWorld(world: Pick<World, "stages" | "globals">): Stage | null {
  if (!world) {
    return null;
  }
  const stageIds = Object.keys(world.stages);
  if (stageIds.length === 0) {
    return null;
  }

  const currentId = world.globals.selectedStageId?.value ?? stageIds[0];
  // Fall back to first stage if selected stage was deleted
  return world.stages[currentId] ?? world.stages[stageIds[0]] ?? null;
}

/**
 * The level a game starts on when it's opened, to edit or to play: its first
 * level. Current Level is saved with the rest of the world, so without this a
 * game saved while its author was looking at Level 2 would start there.
 * Levels made before they were numbered all have order 0; among those, the
 * game's original Level 1 comes first.
 */
export function getStartStageId(world: Pick<World, "stages">): string | null {
  const stages = Object.values(world.stages);
  if (stages.length === 0) {
    return null;
  }
  const lowest = Math.min(...stages.map((s) => s.order ?? 0));
  const first = stages.filter((s) => (s.order ?? 0) === lowest);
  return (first.find((s) => s.id === InitialStage.id) ?? first[0]).id;
}

/** Open the game on its first level. See getStartStageId. */
export function withStartStageSelected(state: EditorState): EditorState {
  const startStageId = getStartStageId(state.world);
  if (!startStageId || state.world.globals.selectedStageId?.value === startStageId) {
    return state;
  }
  return u({ world: { globals: { selectedStageId: { value: startStageId } } } }, state) as EditorState;
}
