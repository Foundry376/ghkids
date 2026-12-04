import { expect } from "chai";
import { removeEdgeBackground } from "./remove-background";

type RGB = [number, number, number];

// Builds a 40x40 image from a function giving each pixel's color.
function image(colorAt: (x: number, y: number) => RGB) {
  const width = 40;
  const height = 40;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set([...colorAt(x, y), 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}

const alphaAt = (img: ReturnType<typeof image>, x: number, y: number) =>
  img.data[(y * img.width + x) * 4 + 3];

// A slightly uneven off-white, like an AI image's "solid" background.
const PAPER = (x: number, y: number): RGB => {
  const d = ((x * 7 + y * 13) % 11) - 5;
  return [240 + d, 236 + d, 226 + d];
};
const BARK: RGB = [122, 74, 32];

// A seeded random number generator, so the textures are the same every run.
function random(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

const removedFraction = (img: ReturnType<typeof image>) => removeEdgeBackground(img) / (40 * 40);

describe("removeEdgeBackground", () => {
  it("clears an uneven background on both sides of a sprite that touches the edges", () => {
    // A trunk running from the top edge to the bottom edge splits the background in two.
    const img = image((x, y) => (x >= 16 && x < 24 ? BARK : PAPER(x, y)));
    removeEdgeBackground(img);
    expect(alphaAt(img, 0, 0)).to.equal(0);
    expect(alphaAt(img, 39, 39)).to.equal(0);
    expect(alphaAt(img, 5, 20)).to.equal(0);
    expect(alphaAt(img, 30, 20)).to.equal(0);
    expect(alphaAt(img, 20, 20)).to.equal(255);
  });

  it("finds the background even when the sprite covers the top-left corner", () => {
    const img = image((x, y) => (x < 16 && y < 16 ? BARK : PAPER(x, y)));
    removeEdgeBackground(img);
    expect(alphaAt(img, 0, 0)).to.equal(255);
    expect(alphaAt(img, 15, 15)).to.equal(255);
    expect(alphaAt(img, 39, 0)).to.equal(0);
    expect(alphaAt(img, 20, 20)).to.equal(0);
  });

  it("clears the background around a small sprite", () => {
    const img = image((x, y) => (x >= 13 && x < 27 && y >= 13 && y < 27 ? BARK : PAPER(x, y)));
    expect(removeEdgeBackground(img)).to.equal(40 * 40 - 14 * 14);
    expect(alphaAt(img, 20, 20)).to.equal(255);
  });

  it("keeps pockets of the background color inside the sprite", () => {
    const img = image((x, y) => {
      if (x >= 18 && x < 22 && y >= 18 && y < 22) return PAPER(x, y);
      if (x >= 10 && x < 30 && y >= 10 && y < 30) return BARK;
      return PAPER(x, y);
    });
    removeEdgeBackground(img);
    expect(alphaAt(img, 0, 0)).to.equal(0);
    expect(alphaAt(img, 20, 20)).to.equal(255);
  });

  it("finds a background whose noise straddles a color boundary, against a sprite along an edge", () => {
    // Gray 127/128 checks: a background split across any fixed color buckets.
    // The grass along the bottom covers more of the edge than either half.
    const GRASS: RGB = [60, 160, 50];
    const img = image((x, y) =>
      y >= 25 ? GRASS : (x + y) % 2 ? [127, 127, 127] : [128, 128, 128],
    );
    expect(removeEdgeBackground(img)).to.equal(40 * 25);
    expect(alphaAt(img, 0, 0)).to.equal(0);
    expect(alphaAt(img, 20, 24)).to.equal(0);
    expect(alphaAt(img, 20, 25)).to.equal(255);
    expect(alphaAt(img, 0, 39)).to.equal(255);
  });

  it("leaves a sprite drawn edge to edge alone, like a metal wall with rivets", () => {
    const rivets = [
      [5, 5],
      [34, 5],
      [5, 34],
      [34, 34],
    ];
    const img = image((x, y) =>
      rivets.some(([rx, ry]) => Math.abs(x - rx) <= 1 && Math.abs(y - ry) <= 1)
        ? [40, 40, 40]
        : [128 + (x % 3), 132, 138],
    );
    expect(removeEdgeBackground(img)).to.equal(0);
    expect(alphaAt(img, 0, 0)).to.equal(255);
    expect(alphaAt(img, 20, 20)).to.equal(255);
  });

  it("leaves a grass tile made of several close shades alone", () => {
    // The base green is the most common edge color, but it runs between the
    // other shades in threads; clearing it used to leave scattered specks.
    const rand = random(1);
    const shades: RGB[] = [
      [70, 150, 50],
      [70, 150, 50],
      [60, 135, 45],
      [85, 170, 60],
      [50, 120, 40],
      [95, 185, 70],
    ];
    const rows: RGB[][] = [];
    for (let y = 0; y < 40; y++) {
      rows.push([]);
      for (let x = 0; x < 40; x++) {
        const same = y > 0 && rand() < 0.5;
        rows[y].push(same ? rows[y - 1][x] : shades[Math.floor(rand() * shades.length)]);
      }
    }
    const img = image((x, y) => rows[y][x]);
    expect(removedFraction(img)).to.equal(0);
    expect(alphaAt(img, 0, 0)).to.equal(255);
  });

  it("leaves a noisy water tile with ripples alone", () => {
    const rand = random(2);
    const img = image((x, y) => {
      if ((y + Math.round(Math.sin(x / 3 + (y % 8)) * 1.5)) % 8 === 0) return [150, 195, 245];
      const d = Math.round((rand() * 2 - 1) * 35);
      return [40 + d, 95 + d, 200 + d];
    });
    expect(removedFraction(img)).to.equal(0);
  });

  it("leaves a brick wall alone even though the edge bricks are cut off from the inner ones", () => {
    const rand = random(3);
    const MORTAR: RGB = [205, 198, 186];
    const img = image((x, y) => {
      const row = Math.floor(y / 5);
      const xo = x + (row % 2) * 5;
      if (y % 5 === 4 || xo % 10 === 9) return MORTAR;
      const d = Math.round((rand() * 2 - 1) * 10);
      return [150 + d, 62 + d, 45 + d];
    });
    expect(removedFraction(img)).to.equal(0);
  });

  it("leaves a sky that fades from one color to another alone", () => {
    const img = image(
      (_x, y) => [100 + y * 2.5, 160 + y * 1.6, 230 + y * 0.5].map(Math.round) as RGB,
    );
    expect(removedFraction(img)).to.equal(0);
  });

  it("leaves a tile of one solid color alone", () => {
    const img = image(() => [170, 170, 170]);
    expect(removedFraction(img)).to.equal(0);
    expect(alphaAt(img, 20, 20)).to.equal(255);
  });

  it("still clears the background around a sprite with a soft shadow", () => {
    const rand = random(4);
    const img = image((x, y) => {
      const d = Math.round((rand() * 2 - 1) * 3);
      const bg: RGB = [245 + d, 240 + d, 230 + d];
      if (Math.abs(x - 20) < 9 && y >= 8 && y < 32) return [230, 140, 50];
      const shadow = Math.hypot((x - 20) / 1.6, (y - 33) / 0.5) / 10;
      if (shadow < 1) return bg.map((c) => Math.round(c * shadow + 120 * (1 - shadow))) as RGB;
      return bg;
    });
    expect(removedFraction(img)).to.be.greaterThan(0.6);
    expect(alphaAt(img, 0, 0)).to.equal(0);
    expect(alphaAt(img, 20, 20)).to.equal(255);
  });

  it("still clears the background around sprites with holes, like a ladder or a ring", () => {
    const WOOD: RGB = [140, 90, 40];
    // Two rails from the top edge to the bottom edge, with a rung every 6 rows:
    // the gaps between the rungs are enclosed pockets of the background color.
    const ladder = image((x, y) =>
      x === 10 || x === 11 || x === 28 || x === 29 || (x > 11 && x < 28 && y % 6 === 0)
        ? WOOD
        : PAPER(x, y),
    );
    removeEdgeBackground(ladder);
    expect(alphaAt(ladder, 2, 20)).to.equal(0);
    expect(alphaAt(ladder, 36, 20)).to.equal(0);
    expect(alphaAt(ladder, 10, 20)).to.equal(255);
    expect(alphaAt(ladder, 20, 3)).to.equal(255);

    const ring = image((x, y) => {
      const d = Math.hypot(x - 19.5, y - 19.5);
      return d > 9 && d < 14 ? [230, 190, 40] : PAPER(x, y);
    });
    removeEdgeBackground(ring);
    expect(alphaAt(ring, 0, 0)).to.equal(0);
    expect(alphaAt(ring, 19, 19)).to.equal(255);
    expect(alphaAt(ring, 19, 8)).to.equal(255);
  });

  it("still clears a thin margin of background around a sprite that nearly fills the picture", () => {
    // A 1 pixel border, plus a notch in two corners.
    const img = image((x, y) => {
      const notch = (x < 5 && y < 5) || (x > 34 && y > 34);
      return x === 0 || y === 0 || x === 39 || y === 39 || notch ? [255, 255, 255] : BARK;
    });
    expect(removeEdgeBackground(img)).to.equal(4 * 39 + 2 * (25 - 9));
    expect(alphaAt(img, 0, 20)).to.equal(0);
    expect(alphaAt(img, 2, 2)).to.equal(0);
    expect(alphaAt(img, 20, 20)).to.equal(255);
  });

  it("still clears the background around a pale sprite with no outline, like a cloud", () => {
    const img = image((x, y) =>
      Math.hypot((x - 20) / 1.5, y - 20) < 12 ? [215, 215, 225] : [255, 255, 255],
    );
    removeEdgeBackground(img);
    expect(alphaAt(img, 0, 0)).to.equal(0);
    expect(alphaAt(img, 20, 20)).to.equal(255);
  });

  it("still clears the narrow gaps around a few separate objects, like four coins", () => {
    const centers = [
      [10.5, 10.5],
      [29.5, 10.5],
      [10.5, 29.5],
      [29.5, 29.5],
    ];
    const img = image((x, y) =>
      centers.some(([cx, cy]) => Math.hypot(x - cx, y - cy) < 9) ? [230, 180, 40] : PAPER(x, y),
    );
    removeEdgeBackground(img);
    expect(alphaAt(img, 0, 0)).to.equal(0);
    expect(alphaAt(img, 20, 20)).to.equal(0);
    expect(alphaAt(img, 10, 10)).to.equal(255);
  });
});
