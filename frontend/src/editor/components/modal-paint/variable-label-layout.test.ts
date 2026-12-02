import { expect } from "chai";
import { estimateVariableLabelWidth, variableLabelAlign } from "./variable-label-layout";

describe("estimateVariableLabelWidth", () => {
  it("grows with the text, plus padding and border", () => {
    expect(estimateVariableLabelWidth("")).to.equal(10);
    expect(estimateVariableLabelWidth("Points: 10")).to.be.closeTo(10 * 6.7 + 10, 0.001);
  });

  it("counts emoji and CJK characters as two columns", () => {
    expect(estimateVariableLabelWidth("⭐")).to.equal(estimateVariableLabelWidth("ab"));
    expect(estimateVariableLabelWidth("分数")).to.equal(estimateVariableLabelWidth("abcd"));
  });
});

describe("variableLabelAlign", () => {
  const stageWidth = 14 * 40;

  it("centers a label over the sprite when it fits", () => {
    expect(variableLabelAlign(80, 5 * 40 + 20, stageWidth)).to.equal("center");
  });

  it("pushes a label against the left edge when it would run past it", () => {
    // first column
    expect(variableLabelAlign(80, 20, stageWidth)).to.equal("left");
    // third column, but the label is long
    expect(variableLabelAlign(220, 2 * 40 + 20, stageWidth)).to.equal("left");
  });

  it("pushes a label against the right edge when it would run past it", () => {
    // last column
    expect(variableLabelAlign(80, 13 * 40 + 20, stageWidth)).to.equal("right");
    // second-to-last column, but the label is long
    expect(variableLabelAlign(180, 12 * 40 + 20, stageWidth)).to.equal("right");
  });

  it("starts a label wider than the stage at the left edge", () => {
    expect(variableLabelAlign(600, 13 * 40 + 20, stageWidth)).to.equal("left");
  });
});
