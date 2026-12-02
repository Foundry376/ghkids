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
  /**
   * The saved anchor square, in the coordinates of the image that was opened
   * in the paint editor. Compare it with that image's anchor to see whether
   * the anchor really moved relative to the artwork; trimming alone never
   * moves it.
   */
  anchorInOpenedImage: Point;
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
 * @param openedImageOrigin where the top-left square of the image that was
 *   opened sits on the canvas (it moves when squares are added on the left/top)
 */
export function getSaveFrame(
  filledSquares: Record<string, boolean>,
  anchorSquare: Point,
  canvasSize: { width: number; height: number },
  openedImageOrigin: Point = { x: 0, y: 0 },
): SaveFrame {
  const inOpenedImage = (minX: number, minY: number, anchor: Point): Point => ({
    x: minX + anchor.x - openedImageOrigin.x,
    y: minY + anchor.y - openedImageOrigin.y,
  });

  const tiles = Object.keys(filledSquares).map((key) => key.split(",").map(Number));

  if (tiles.length === 0) {
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, v));
    const minX = clamp(anchorSquare.x, canvasSize.width);
    const minY = clamp(anchorSquare.y, canvasSize.height);
    const anchor = { x: 0, y: 0 };
    return {
      minX,
      minY,
      width: 1,
      height: 1,
      anchor,
      filled: { "0,0": true },
      anchorInOpenedImage: inOpenedImage(minX, minY, anchor),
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

  return {
    minX,
    minY,
    width,
    height,
    anchor,
    filled,
    anchorInOpenedImage: inOpenedImage(minX, minY, anchor),
  };
}
