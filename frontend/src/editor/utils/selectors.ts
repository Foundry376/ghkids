import u from "updeep";

import { Actor, EditorState, Stage, World } from "../../types";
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

export function getCurrentStageForWorld(
  world: Pick<World, "stages" | "globals" | "previewStageId">,
): Stage | null {
  if (!world) {
    return null;
  }
  const stageIds = Object.keys(world.stages);
  if (stageIds.length === 0) {
    return null;
  }

  const currentId = world.previewStageId ?? world.globals.selectedStageId?.value ?? stageIds[0];
  // Fall back to first stage if selected stage was deleted
  return world.stages[currentId] ?? world.stages[stageIds[0]] ?? null;
}

/**
 * The level a game starts on when it's played: its first level. Current Level
 * is saved with the rest of the world, so without this a game saved while its
 * author was looking at Level 2 would start there. The first level is the one
 * the editor lists first.
 */
export function getStartStageId(world: Pick<World, "stages">): string | null {
  return getStagesListForWorld(world)[0]?.id ?? null;
}

function withStageSelected(state: EditorState, stageId: string): EditorState {
  if (state.world.globals.selectedStageId?.value === stageId) {
    return state;
  }
  return u({ world: { globals: { selectedStageId: { value: stageId } } } }, state) as EditorState;
}

/** Open the game on its first level, as the player does. See getStartStageId. */
export function withStartStageSelected(state: EditorState): EditorState {
  const startStageId = getStartStageId(state.world);
  return startStageId ? withStageSelected(state, startStageId) : state;
}

/**
 * Open the game in the editor on the level it was saved on, so the author picks
 * up where they left off. Falls back to the first level if that level is gone.
 */
export function withSavedStageSelected(
  state: EditorState,
  savedStageId: string | undefined,
): EditorState {
  if (savedStageId && state.world.stages[savedStageId]) {
    return withStageSelected(state, savedStageId);
  }
  return withStartStageSelected(state);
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
