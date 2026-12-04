import { expect } from "chai";
import { isStillFocused } from "./useDraggableContainer";

describe("useDraggableContainer isStillFocused", () => {
  it("is true while the input is on the page and focused", () => {
    const input = { isConnected: true };
    expect(isStillFocused(input, input)).to.equal(true);
  });

  it("is false once the focused input has been removed from the page", () => {
    // Browsers don't fire blur for a removed element, so the input can still
    // look like the active element we remembered.
    const input = { isConnected: false };
    expect(isStillFocused(input, input)).to.equal(false);
  });

  it("is false when focus has moved somewhere else", () => {
    expect(isStillFocused({ isConnected: true }, { isConnected: true })).to.equal(false);
    expect(isStillFocused({ isConnected: true }, null)).to.equal(false);
  });

  it("is false when no input was focused", () => {
    expect(isStillFocused(null, null)).to.equal(false);
  });
});
