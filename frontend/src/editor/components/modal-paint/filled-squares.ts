/**
 * Which 40x40 squares of an image have at least one visible pixel, keyed "x,y"
 * (in squares). Each square only looks at its own 40x40 pixels.
 */
export function getFilledSquares(
  imageData: Pick<ImageData, "width" | "height" | "data"> | null,
): Record<string, boolean> {
  const filled: Record<string, boolean> = {};

  if (!imageData) {
    return filled;
  }

  const { width, height, data } = imageData;
  for (let x = 0; x < width; x += 40) {
    for (let y = 0; y < height; y += 40) {
      const maxX = Math.min(x + 40, width);
      const maxY = Math.min(y + 40, height);
      search: for (let px = x; px < maxX; px++) {
        for (let py = y; py < maxY; py++) {
          if (data[(py * width + px) * 4 + 3] > 0) {
            filled[`${x / 40},${y / 40}`] = true;
            break search;
          }
        }
      }
    }
  }
  return filled;
}
