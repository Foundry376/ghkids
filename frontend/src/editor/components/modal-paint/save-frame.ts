import type { Point } from "./helpers";

export interface SaveFrame {
  /** Top-left square of the saved image, in squares of the paint canvas. */
  minX: number;
  minY: number;
  /** Size of the saved image, in squares. */
  width: number;
  height: number;
  /** Anchor square, relative to the saved image. */
  anchor: Point;
  /** Filled squares, relative to the saved image. */
  filled: Record<string, boolean>;
}

/**
 * Works out which squares of the paint canvas to keep when saving an
 * appearance: the smallest block of squares that holds everything drawn.
 *
 * A blank appearance (nothing drawn, e.g. after "Clear Canvas") keeps just its
 * anchor square and still counts as filling it. That way an "invisible" actor
 * still sits on its square, so it can be clicked and its rules still find it.
 *
 * @param filledSquares squares of the canvas with any visible pixel, keyed "x,y"
 * @param anchorSquare the anchor square on the canvas
 * @param canvasSize size of the canvas, in squares
 */
export function getSaveFrame(
  filledSquares: Record<string, boolean>,
  anchorSquare: Point,
  canvasSize: { width: number; height: number },
): SaveFrame {
  const tiles = Object.keys(filledSquares).map((key) => key.split(",").map(Number));

  if (tiles.length === 0) {
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, v));
    return {
      minX: clamp(anchorSquare.x, canvasSize.width),
      minY: clamp(anchorSquare.y, canvasSize.height),
      width: 1,
      height: 1,
      anchor: { x: 0, y: 0 },
      filled: { "0,0": true },
    };
  }

  const minX = Math.min(...tiles.map(([x]) => x));
  const minY = Math.min(...tiles.map(([, y]) => y));
  const width = Math.max(...tiles.map(([x]) => x)) - minX + 1;
  const height = Math.max(...tiles.map(([, y]) => y)) - minY + 1;

  // Keep the anchor inside the saved image
  const anchor: Point = {
    x: Math.max(0, Math.min(width - 1, anchorSquare.x - minX)),
    y: Math.max(0, Math.min(height - 1, anchorSquare.y - minY)),
  };

  const filled: Record<string, boolean> = {};
  for (const [x, y] of tiles) {
    filled[`${x - minX},${y - minY}`] = true;
  }

  return { minX, minY, width, height, anchor, filled };
}
