import { MutableRefObject, useEffect, useLayoutEffect, useRef } from "react";

import { EditorState, RuleExtent, Stage as StageType, WorldMinimal } from "../../../types";
import {
  getStageCameraFollow,
  getStageHeight,
  getStageWidth,
} from "../../utils/builtin-stage-variables";
import { cameraMoveFor, cameraScrollFor, CameraFollowState } from "../../utils/camera-follow";

type ElementRef = MutableRefObject<HTMLDivElement | null | undefined>;

/**
 * Camera Follow: on a level bigger than the view, scroll so the actor in the
 * level's Camera Follow variable stays in the middle while the game plays,
 * steps or rewinds. Each level has its own, so switching levels follows that
 * level's actor. The scroll stops at the stage's edges. While the game is
 * stopped, the author can scroll around freely; the camera only moves again
 * when the game does.
 *
 * Also keeps the scroll out of the way of rule pictures: a rule picture starts
 * unscrolled, and the author's view comes back when recording ends.
 */
export function useCameraFollow({
  scrollEl,
  stageEl,
  stage,
  world,
  playback,
  recordingExtent,
  recordingCentered,
  animatingTick,
}: {
  /** The scrolling wrapper around the stage. */
  scrollEl: ElementRef;
  /** The stage itself. */
  stageEl: ElementRef;
  stage: StageType;
  world: WorldMinimal;
  playback: EditorState["ui"]["playback"];
  recordingExtent?: RuleExtent;
  recordingCentered?: boolean;
  animatingTick?: boolean;
}) {
  const stageWidth = getStageWidth(stage);
  const stageHeight = getStageHeight(stage);

  const cameraFollowId = getStageCameraFollow(stage);
  const followedActor = cameraFollowId ? stage.actors[cameraFollowId] : undefined;
  const followX = followedActor?.position.x;
  const followY = followedActor?.position.y;
  // Glide for as long as the actor's own move takes (see renderActor in stage.tsx).
  const followGlideMs =
    (followedActor?.animationStyle || "linear") === "linear"
      ? playback.speed / (followedActor?.frameCount || 1)
      : 0;
  const cameraLast = useRef<CameraFollowState | null>(null);
  const cameraGlide = useRef<{ frame: number; left: number; top: number } | null>(null);
  const stopCameraGlide = () => {
    if (cameraGlide.current) cancelAnimationFrame(cameraGlide.current.frame);
    cameraGlide.current = null;
  };

  useEffect(() => stopCameraGlide, []);

  useEffect(() => {
    const wrap = scrollEl.current;
    const stageNode = stageEl.current;
    if (recordingExtent) {
      return; // rule pictures center on the rule instead
    }
    if (!wrap || !stageNode || followX === undefined || followY === undefined) {
      cameraLast.current = null;
      return;
    }
    const next: CameraFollowState = {
      actorId: cameraFollowId,
      stageId: stage.id,
      x: followX,
      y: followY,
      tick: world.evaluatedTickFrames,
      running: playback.running,
      animating: !!animatingTick,
    };
    const move = cameraMoveFor(cameraLast.current, next);
    cameraLast.current = next;
    if (!move) {
      return;
    }

    // The stage starts at the scroll area's top-left on any axis it overflows
    // (on the others there's nothing to scroll). Measure the cell size rather
    // than using the stage's scale, which catches up with its zoom a render late.
    const cellPx = stageNode.getBoundingClientRect().width / stageWidth;
    const target = {
      // 1-indexed Y-up: cell (x, y) is centered (x - 0.5, stageHeight - y + 0.5)
      // cells from the stage's top-left corner.
      left: cameraScrollFor((followX - 0.5) * cellPx, wrap.clientWidth, stageWidth * cellPx),
      top: cameraScrollFor(
        (stageHeight - followY + 0.5) * cellPx,
        wrap.clientHeight,
        stageHeight * cellPx,
      ),
    };

    const glide = cameraGlide.current;
    if (move === "glide" && glide && glide.left === target.left && glide.top === target.top) {
      return; // already on its way there
    }
    stopCameraGlide();

    if (move === "jump" || followGlideMs <= 0) {
      wrap.scrollLeft = target.left;
      wrap.scrollTop = target.top;
      return;
    }

    const from = { left: wrap.scrollLeft, top: wrap.scrollTop };
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / followGlideMs);
      wrap.scrollLeft = from.left + (target.left - from.left) * t;
      wrap.scrollTop = from.top + (target.top - from.top) * t;
      cameraGlide.current = t < 1 ? { ...target, frame: requestAnimationFrame(step) } : null;
    };
    cameraGlide.current = { ...target, frame: requestAnimationFrame(step) };
  }, [
    scrollEl,
    stageEl,
    recordingExtent,
    cameraFollowId,
    stage.id,
    followX,
    followY,
    followGlideMs,
    stageWidth,
    stageHeight,
    world.evaluatedTickFrames,
    playback.running,
    animatingTick,
  ]);

  // A rule picture centers itself with an offset (see centerOnExtent in
  // stage.tsx) that assumes the view isn't scrolled, and it reuses the stage
  // that was showing the game. Start it unscrolled, then put the author's view
  // back after. The view is saved in a layout effect because the stage's own
  // effects run first otherwise, and re-zooming it for the rule picture
  // already scrolls the view.
  const scrollBeforeRecording = useRef<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const wrap = scrollEl.current;
    if (!wrap || !recordingCentered) return;
    stopCameraGlide();
    scrollBeforeRecording.current = { left: wrap.scrollLeft, top: wrap.scrollTop };
    wrap.scrollLeft = 0;
    wrap.scrollTop = 0;
  }, [scrollEl, recordingCentered]);

  useEffect(() => {
    const wrap = scrollEl.current;
    const stageNode = stageEl.current;
    const saved = scrollBeforeRecording.current;
    if (!wrap || !stageNode || recordingCentered || !saved) return;
    scrollBeforeRecording.current = null;
    // The stage slides back from the rule's spot, and until it gets there the
    // view can't scroll all the way. Scroll again once it has.
    const restore = (event?: TransitionEvent) => {
      if (event && event.target !== stageNode) return;
      wrap.scrollLeft = saved.left;
      wrap.scrollTop = saved.top;
    };
    restore();
    stageNode.addEventListener("transitionend", restore);
    return () => stageNode.removeEventListener("transitionend", restore);
  }, [scrollEl, stageEl, recordingCentered]);
}
