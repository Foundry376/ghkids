import { expect } from "chai";
import { getSaveFrame } from "./save-frame";

describe("getSaveFrame", () => {
  it("trims to the squares that have something drawn in them", () => {
    const frame = getSaveFrame(
      { "1,1": true, "2,1": true, "2,3": true },
      { x: 2, y: 1 },
      { width: 4, height: 4 },
    );
    expect(frame).to.deep.equal({
      minX: 1,
      minY: 1,
      width: 2,
      height: 3,
      anchor: { x: 1, y: 0 },
      filled: { "0,0": true, "1,0": true, "1,2": true },
      anchorInOpenedImage: { x: 2, y: 1 },
    });
  });

  it("keeps the anchor inside the trimmed image", () => {
    const frame = getSaveFrame({ "2,2": true }, { x: 0, y: 0 }, { width: 3, height: 3 });
    expect(frame.anchor).to.deep.equal({ x: 0, y: 0 });
    expect(frame.minX).to.equal(2);
    expect(frame.width).to.equal(1);
  });

  it("keeps a blank appearance as one filled square at its anchor", () => {
    // Clear Canvas on a 4x2 sign anchored at its second square
    const frame = getSaveFrame({}, { x: 1, y: 0 }, { width: 4, height: 2 });
    expect(frame).to.deep.equal({
      minX: 1,
      minY: 0,
      width: 1,
      height: 1,
      anchor: { x: 0, y: 0 },
      filled: { "0,0": true },
      anchorInOpenedImage: { x: 1, y: 0 },
    });
  });

  it("never gives a blank appearance a size below one square", () => {
    const frame = getSaveFrame({}, { x: 9, y: -3 }, { width: 1, height: 1 });
    expect(frame.width).to.equal(1);
    expect(frame.height).to.equal(1);
    expect(frame.minX).to.equal(0);
    expect(frame.minY).to.equal(0);
  });
});

describe("getSaveFrame anchorInOpenedImage", () => {
  it("doesn't move the anchor when a blank appearance is trimmed to its anchor square", () => {
    // Clear Canvas on a 2x2 appearance anchored at its bottom-right square
    const frame = getSaveFrame({}, { x: 1, y: 1 }, { width: 2, height: 2 });
    expect(frame.anchor).to.deep.equal({ x: 0, y: 0 });
    expect(frame.anchorInOpenedImage).to.deep.equal({ x: 1, y: 1 });
  });

  it("doesn't move the anchor when empty squares are trimmed off the left", () => {
    // 2x1 appearance anchored on the right; the left square was erased
    const frame = getSaveFrame({ "1,0": true }, { x: 1, y: 0 }, { width: 2, height: 1 });
    expect(frame.anchor).to.deep.equal({ x: 0, y: 0 });
    expect(frame.anchorInOpenedImage).to.deep.equal({ x: 1, y: 0 });
  });

  it("doesn't move the anchor when a square is added on the left and drawn in", () => {
    // 1x1 appearance; a column was added on the left (origin moved to x=1)
    const frame = getSaveFrame(
      { "0,0": true, "1,0": true },
      { x: 1, y: 0 },
      { width: 2, height: 1 },
      { x: 1, y: 0 },
    );
    expect(frame.anchor).to.deep.equal({ x: 1, y: 0 });
    expect(frame.anchorInOpenedImage).to.deep.equal({ x: 0, y: 0 });
  });

  it("reports a real move when the anchor square was changed", () => {
    // 2x1 appearance, anchor moved from (0,0) to (1,0)
    const frame = getSaveFrame(
      { "0,0": true, "1,0": true },
      { x: 1, y: 0 },
      { width: 2, height: 1 },
    );
    expect(frame.anchorInOpenedImage).to.deep.equal({ x: 1, y: 0 });
  });
});
