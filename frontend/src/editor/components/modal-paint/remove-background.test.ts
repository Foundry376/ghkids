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
});
