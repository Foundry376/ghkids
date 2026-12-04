/**
 * Helpers for the World's "Camera Follow" variable, which scrolls a stage
 * bigger than the view so the chosen actor stays in the middle while the game
 * plays.
 */

/** What the camera looked at the last time the stage rendered. */
export type CameraFollowState = {
  actorId: string;
  stageId: string;
  x: number;
  y: number;
  /**
   * The world's evaluatedTickFrames. Every tick, step back and rewind replaces
   * it; editing the stage by hand keeps it. That tells the game moving the
   * actor apart from the author dragging it.
   */
  tick: unknown;
  running: boolean;
  /** True while a tick's sub-frames are animating, including a single step. */
  animating: boolean;
};

/**
 * How the camera should move to the followed actor: "glide" alongside the
 * actor's own animation, "jump" straight there, or stay put (null).
 */
export function cameraMoveFor(
  prev: CameraFollowState | null,
  next: CameraFollowState,
): "glide" | "jump" | null {
  // A different actor or level: look at the actor right away.
  if (!prev || prev.actorId !== next.actorId || prev.stageId !== next.stageId) {
    return "jump";
  }

  const moving = next.running || next.animating;
  if (!moving) {
    // Stopped. Follow a step back or rewind, but leave the view where the
    // author put it while they drag actors around.
    return prev.tick !== next.tick ? "jump" : null;
  }

  // Wrapping around the stage edge (or any big leap) cuts to the actor rather
  // than sweeping across the whole level, the same way its sprite does.
  if (Math.abs(prev.x - next.x) > 6 || Math.abs(prev.y - next.y) > 6) {
    return "jump";
  }
  return "glide";
}

/**
 * The scroll offset along one axis that puts `center` in the middle of the
 * view, kept between 0 and the end of the content so the view never shows
 * empty space past the edge of the stage. All values are in pixels.
 */
export function cameraScrollFor(center: number, viewSize: number, contentSize: number): number {
  const max = Math.max(0, contentSize - viewSize);
  return Math.min(max, Math.max(0, center - viewSize / 2));
}
