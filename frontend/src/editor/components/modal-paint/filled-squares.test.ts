import { expect } from "chai";
import { getFilledSquares } from "./filled-squares";

// A transparent image `squaresWide` x `squaresHigh` squares, with the given
// pixels made opaque.
function image(squaresWide: number, squaresHigh: number, opaque: [number, number][]) {
  const width = squaresWide * 40;
  const height = squaresHigh * 40;
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x, y] of opaque) {
    data[(y * width + x) * 4 + 3] = 255;
  }
  return { width, height, data };
}

describe("getFilledSquares", () => {
  it("finds the squares that have a visible pixel", () => {
    expect(
      getFilledSquares(
        image(2, 2, [
          [5, 5],
          [60, 70],
        ]),
      ),
    ).to.deep.equal({
      "0,0": true,
      "1,1": true,
    });
  });

  it("doesn't count a pixel in the first column of a square as filling the square to its left", () => {
    expect(getFilledSquares(image(2, 1, [[40, 10]]))).to.deep.equal({ "1,0": true });
  });

  it("doesn't count a pixel in the first row of a square as filling the square above it", () => {
    expect(getFilledSquares(image(1, 2, [[10, 40]]))).to.deep.equal({ "0,1": true });
  });

  it("doesn't count a pixel at the start of the next row as filling the last square of a row", () => {
    // Pixel (0, 1) sits right after pixel (79, 0) in memory
    expect(getFilledSquares(image(2, 1, [[0, 1]]))).to.deep.equal({ "0,0": true });
  });

  it("counts pixels on the last column and row of a square", () => {
    expect(getFilledSquares(image(2, 2, [[39, 39]]))).to.deep.equal({ "0,0": true });
    expect(getFilledSquares(image(1, 1, []))).to.deep.equal({});
  });
});
