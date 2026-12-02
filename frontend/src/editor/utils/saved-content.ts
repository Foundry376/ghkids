import { Middleware } from "redux";
import { EditorState } from "../../types";
import * as Types from "../constants/action-types";

/**
 * Playing the game: starting and stopping it, its ticks, and stepping or
 * rewinding back. They move the world on from where it was laid out and back
 * again, but a save always rewinds to that layout first (see getWorldSaveData),
 * so none of it is saved and none of it makes the game "unsaved". Editing the
 * game while it's stopped partway through is a different action, and those
 * clear the history: what's on the stage becomes the new start, which is saved.
 *
 * They're recognised by action rather than by comparing states: a tick in
 * which no rule fires leaves the history alone but still hands back new
 * stages and globals, which looks just like an edit from the outside, and
 * rewinding to see what a save would store costs a whole rewind per change.
 */
const PLAYING_ACTIONS: string[] = [
  Types.ADVANCE_GAME_STATE,
  Types.STEP_BACK_GAME_STATE,
  Types.REWIND_ALL_GAME_STATE,
  Types.UPDATE_PLAYBACK_STATE,
];

/**
 * Whether an action changed the game itself - its characters, their layering
 * or the world - rather than only what the editor is showing (the selected
 * tool or character, an open modal, a recording in progress, the keys held
 * down while the game is stopped). Only the former makes the game "unsaved":
 * picking a character in the library shouldn't write a draft. The parts of
 * the editor's state that are saved and picked up again on open are lesson
 * progress (ui.tutorial) and the game's speed, so those count too. Playing
 * the game doesn't (see PLAYING_ACTIONS): pass the action's type to skip it.
 *
 * The world reducer rebuilds the world object (and its stages map) on every
 * action, so compare what's inside: everything but the stages by identity,
 * and the stages one by one.
 */
function hasLessonProgressChanged(
  prev: EditorState["ui"]["tutorial"],
  next: EditorState["ui"]["tutorial"],
): boolean {
  if (prev === next) {
    return false;
  }
  if (prev.stepIndex !== next.stepIndex) {
    return true;
  }
  // Opening a lesson (or the tour after copying a game) from its link fills in
  // which one it is before anything has happened. That alone isn't progress:
  // it would write a draft on open. It's saved with the first step taken.
  return prev.stepSet !== undefined && prev.stepSet !== next.stepSet;
}

export function hasSavedContentChanged(
  prev: EditorState,
  next: EditorState,
  actionType?: string,
): boolean {
  if (
    prev.characters !== next.characters ||
    prev.characterZOrder !== next.characterZOrder ||
    // The game's speed is saved with it and picked up again on open.
    prev.ui.playback.speed !== next.ui.playback.speed ||
    hasLessonProgressChanged(prev.ui.tutorial, next.ui.tutorial)
  ) {
    return true;
  }
  if (prev.world === next.world || (actionType && PLAYING_ACTIONS.includes(actionType))) {
    return false;
  }
  const prevWorld = prev.world as unknown as Record<string, unknown>;
  const nextWorld = next.world as unknown as Record<string, unknown>;
  const worldKeys = new Set([...Object.keys(prevWorld), ...Object.keys(nextWorld)]);
  for (const key of worldKeys) {
    if (key !== "stages" && key !== "input" && prevWorld[key] !== nextWorld[key]) {
      return true;
    }
  }
  const prevStages = prev.world.stages;
  const nextStages = next.world.stages;
  if (prevStages === nextStages) {
    return false;
  }
  const prevIds = Object.keys(prevStages);
  if (prevIds.length !== Object.keys(nextStages).length) {
    return true;
  }
  return prevIds.some((id) => prevStages[id] !== nextStages[id]);
}

/**
 * Calls `onChange` after each action that changed what a save would store.
 * A middleware rather than a store subscriber, because telling playing the
 * game apart from editing it needs the action.
 */
export function savedContentMiddleware(onChange: () => void): Middleware {
  return (store) => (next) => (action) => {
    const prev = store.getState() as EditorState;
    const result = next(action);
    const type = (action as { type?: unknown }).type;
    if (
      hasSavedContentChanged(
        prev,
        store.getState() as EditorState,
        typeof type === "string" ? type : undefined,
      )
    ) {
      onChange();
    }
    return result;
  };
}
