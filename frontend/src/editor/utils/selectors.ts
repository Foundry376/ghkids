import { Actor, EditorState, Stage, World } from "../../types";

export function getStages(state: EditorState) {
  return state.world.stages;
}

export function getStagesList(state: EditorState) {
  return Object.values(state.world.stages).sort((a, b) => a.order - b.order);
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
 * The world the selected actors are in: the game itself, or the before or after
 * picture of the rule being recorded.
 */
export function getSelectedActorsWorld(state: EditorState) {
  const worldId = state.ui.selectedActors?.worldId;
  const { beforeWorld, afterWorld } = state.recording;
  return [beforeWorld, afterWorld].find((w) => w.id === worldId) ?? state.world;
}

/** The selected actors, in the order they were selected. */
export function getSelectedActors(state: EditorState): Actor[] {
  const selection = state.ui.selectedActors;
  if (!selection) {
    return [];
  }
  const stage = getSelectedActorsWorld(state).stages[selection.stageId];
  return selection.actorIds.map((id) => stage?.actors[id]).filter((a): a is Actor => !!a);
}
