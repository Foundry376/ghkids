type RGBAImage = Pick<ImageData, "data" | "width" | "height">;

/**
 * Makes the solid background of an AI-drawn sprite transparent, in place.
 *
 * The background color is the most common color along the image's edges. Every
 * pixel close to that color and connected to an edge is cleared, so the sprite
 * can touch the edges and split the background into pieces, while pockets of
 * that color inside the sprite stay. If this would clear nearly the whole
 * image, the edge color is probably the sprite itself (a wall or floor tile
 * drawn edge to edge), so nothing is cleared: a background left behind can
 * still be removed with the magic wand, but an erased wall can't be brought back.
 *
 * Returns the number of pixels cleared.
 */
export function removeEdgeBackground(
  image: RGBAImage,
  { tolerance = 24, maxClearedFraction = 0.9 } = {},
): number {
  const { data, width, height } = image;
  if (!width || !height) return 0;

  const edge: number[] = [];
  for (let x = 0; x < width; x++) {
    edge.push(x, (height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    edge.push(y * width, y * width + width - 1);
  }

  // The most common edge color: the one the most edge pixels are within
  // `tolerance` of. (Fixed color buckets would split a background whose noise
  // straddles a bucket boundary, and let a sprite along one edge outvote it.)
  // Trying a few hundred edge pixels as the color is plenty.
  const near = (i: number, j: number) =>
    Math.abs(data[i * 4] - data[j * 4]) <= tolerance &&
    Math.abs(data[i * 4 + 1] - data[j * 4 + 1]) <= tolerance &&
    Math.abs(data[i * 4 + 2] - data[j * 4 + 2]) <= tolerance;
  const step = Math.ceil(edge.length / 256);
  let common: number[] = [];
  for (let k = 0; k < edge.length; k += step) {
    const group = edge.filter((j) => near(edge[k], j));
    if (group.length > common.length) common = group;
  }
  const bg = [0, 1, 2].map(
    (c) => common.reduce((sum, i) => sum + data[i * 4 + c], 0) / common.length,
  );

  const isBackground = (i: number) =>
    data[i * 4 + 3] > 0 &&
    Math.abs(data[i * 4] - bg[0]) <= tolerance &&
    Math.abs(data[i * 4 + 1] - bg[1]) <= tolerance &&
    Math.abs(data[i * 4 + 2] - bg[2]) <= tolerance;

  const cleared = new Set(edge.filter(isBackground));
  const queue = [...cleared];
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % width;
    for (const n of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
      if (n >= 0 && n < width * height && !cleared.has(n) && isBackground(n)) {
        cleared.add(n);
        queue.push(n);
      }
    }
  }

  if (cleared.size > maxClearedFraction * width * height) {
    return 0;
  }
  for (const i of cleared) {
    data.fill(0, i * 4, i * 4 + 4);
  }
  return cleared.size;
}
