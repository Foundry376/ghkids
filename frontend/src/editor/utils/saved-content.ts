import { EditorState } from "../../types";

/**
 * Whether an action changed the game itself - its characters, their layering
 * or the world - rather than only what the editor is showing (the selected
 * tool or character, an open modal, a recording in progress, the keys held
 * down while the game is stopped). Only the former makes the game "unsaved":
 * picking a character in the library shouldn't write a draft. The one part
 * of the editor's state that is saved and picked up again on open is lesson
 * progress (ui.tutorial), so moving through a lesson's steps counts too.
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

export function hasSavedContentChanged(prev: EditorState, next: EditorState): boolean {
  if (
    prev.characters !== next.characters ||
    prev.characterZOrder !== next.characterZOrder ||
    hasLessonProgressChanged(prev.ui.tutorial, next.ui.tutorial)
  ) {
    return true;
  }
  if (prev.world === next.world) {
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
