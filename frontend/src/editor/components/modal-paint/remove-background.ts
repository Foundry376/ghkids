type RGBAImage = Pick<ImageData, "data" | "width" | "height">;

/**
 * Makes the solid background of an AI-drawn sprite transparent, in place.
 *
 * The background color is the most common color along the image's edges. Every
 * pixel close to that color and connected to an edge is cleared, so the sprite
 * can touch the edges and split the background into pieces, while pockets of
 * that color inside the sprite stay.
 *
 * Nothing is cleared when the edge color looks like part of the picture rather
 * than a backdrop: a wall, floor, grass or water tile drawn edge to edge. A
 * background left behind can still be removed with the magic wand, but an
 * erased wall can't be brought back. The edge color is part of the picture when:
 * - clearing it would erase nearly the whole image (a solid tile),
 * - the cleared area would be mostly thin threads rather than open space, and
 *   what's left is in many small pieces (one shade of a grass, dirt or water
 *   texture; a sprite with a thin margin around it is one piece, and a few
 *   coins or stars packed close together are a few big ones),
 * - the color also fills much of the inside, cut off from the edges, and the
 *   cleared area isn't wide open either (the bricks of a brick wall, the
 *   stones of a stone wall; a ladder's or a ring's holes sit in a wide-open
 *   background, so those sprites are still cleared), or
 * - it fades into similar colors instead of meeting the sprite's outline (a
 *   gradient, or a texture made of close shades).
 *
 * Returns the number of pixels cleared.
 */
export function removeEdgeBackground(
  image: RGBAImage,
  {
    tolerance = 24,
    maxClearedFraction = 0.9,
    minOpenFraction = 0.7,
    minSmallPieces = 4,
    smallPieceFraction = 0.03,
    maxInsideFraction = 0.15,
    wideOpenFraction = 0.8,
    maxBlendedFraction = 0.6,
  } = {},
): number {
  const { data, width, height } = image;
  if (!width || !height) return 0;
  const total = width * height;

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

  // How far a pixel's color is from the background color (largest channel difference).
  const distance = (i: number) =>
    Math.max(
      Math.abs(data[i * 4] - bg[0]),
      Math.abs(data[i * 4 + 1] - bg[1]),
      Math.abs(data[i * 4 + 2] - bg[2]),
    );
  const isBackground = (i: number) => data[i * 4 + 3] > 0 && distance(i) <= tolerance;

  // The four neighbors of pixel i that are inside the image.
  const neighbors = (i: number) => {
    const x = i % width;
    const result: number[] = [];
    if (x > 0) result.push(i - 1);
    if (x < width - 1) result.push(i + 1);
    if (i >= width) result.push(i - width);
    if (i < total - width) result.push(i + width);
    return result;
  };

  const cleared = new Uint8Array(total);
  const queue = edge.filter(isBackground);
  for (const i of queue) cleared[i] = 1;
  let clearedCount = queue.length;
  while (queue.length) {
    const i = queue.pop()!;
    for (const n of neighbors(i)) {
      if (!cleared[n] && isBackground(n)) {
        cleared[n] = 1;
        clearedCount++;
        queue.push(n);
      }
    }
  }
  if (!clearedCount || clearedCount > maxClearedFraction * total) {
    return 0;
  }

  // Open space: cleared pixels with only cleared pixels (or the image's edge)
  // within `reach` of them. The AI image is shrunk to the canvas, so a texture's
  // grain grows with the canvas: reach is 1 pixel on a 40 pixel square.
  const reach = Math.max(1, Math.round(Math.min(width, height) / 40));
  const openRow = new Uint8Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let all = 1;
      for (let nx = Math.max(0, x - reach); nx <= Math.min(width - 1, x + reach) && all; nx++) {
        all = cleared[y * width + nx];
      }
      openRow[y * width + x] = all;
    }
  }
  let open = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let all = 1;
      for (let ny = Math.max(0, y - reach); ny <= Math.min(height - 1, y + reach) && all; ny++) {
        all = openRow[ny * width + x];
      }
      open += all;
    }
  }

  // How many small pieces the kept pixels fall into. A texture's other shades
  // are scattered in many small pieces. A sprite with a thin margin of
  // background around it is one piece, and a few coins or stars are a few big
  // ones, so a mostly thin background doesn't count against those.
  let smallPieces = 0;
  const seen = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (cleared[i] || seen[i]) continue;
    let size = 0;
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      size++;
      for (const n of neighbors(stack.pop()!)) {
        if (!cleared[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    if (size < smallPieceFraction * total) smallPieces++;
  }

  // Background-colored pixels the flood didn't reach, and the kept pixels the
  // cleared area touches: how many of those are close to the background color.
  let inside = 0;
  let border = 0;
  let blended = 0;
  for (let i = 0; i < total; i++) {
    if (cleared[i] || data[i * 4 + 3] === 0) continue;
    if (isBackground(i)) inside++;
    if (neighbors(i).some((n) => cleared[n])) {
      border++;
      if (distance(i) <= tolerance * 1.5) blended++;
    }
  }

  if (
    (open < minOpenFraction * clearedCount && smallPieces >= minSmallPieces) ||
    (inside > maxInsideFraction * (inside + clearedCount) &&
      open < wideOpenFraction * clearedCount) ||
    blended > maxBlendedFraction * border
  ) {
    return 0;
  }

  for (let i = 0; i < total; i++) {
    if (cleared[i]) data.fill(0, i * 4, i * 4 + 4);
  }
  return clearedCount;
}
