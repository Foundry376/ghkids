import { expect } from "chai";
import { transformLabelRect } from "./sprite-labels";

describe("transformLabelRect", () => {
  // A label across the bottom-left of a one-square sprite.
  const rect = { x: 4, y: 24, width: 20, height: 8 };
  const anchor = { x: 0, y: 0 };

  it("leaves the box alone when the sprite isn't turned", () => {
    expect(transformLabelRect(rect, anchor, "0")).to.deep.equal(rect);
  });

  it("moves the box to the top-left and makes it tall when the sprite turns 90º", () => {
    expect(transformLabelRect(rect, anchor, "90")).to.deep.equal({
      x: 8,
      y: 4,
      width: 8,
      height: 20,
    });
  });

  it("mirrors the box when the sprite flips", () => {
    expect(transformLabelRect(rect, anchor, "flip-x")).to.deep.equal({
      x: 16,
      y: 24,
      width: 20,
      height: 8,
    });
  });

  it("turns around the center of the anchor square, like the sprite's picture", () => {
    // A label filling the left square of a two-square sprite anchored on its right square.
    const left = { x: 0, y: 0, width: 40, height: 40 };
    expect(transformLabelRect(left, { x: 1, y: 0 }, "flip-x")).to.deep.equal({
      x: 80,
      y: 0,
      width: 40,
      height: 40,
    });
  });
});
