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
