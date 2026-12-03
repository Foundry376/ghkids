import { expect } from "chai";
import { AppearanceInfo } from "../../types";
import { createCharacterAppearance } from "./characters-actions";

describe("createCharacterAppearance", () => {
  const info: AppearanceInfo = {
    anchor: { x: 1, y: 0 },
    filled: { "0,0": true, "1,0": true },
    width: 2,
    height: 1,
    variableOverlay: { showVariables: true, visibleVariables: { score: true } },
  };

  it("copies the source appearance's info, including its Sprite Variables ticks", () => {
    const action = createCharacterAppearance("char", "new", "data:image/png;base64,x", info);
    expect(action.values.spritesheet?.appearances?.new).to.deep.equal(["data:image/png;base64,x"]);
    expect(action.values.spritesheet?.appearanceInfo?.new).to.deep.equal(info);
  });

  it("leaves the info out when there's no source appearance", () => {
    expect(
      createCharacterAppearance("char", "new", "data:image/png;base64,x").values.spritesheet,
    ).to.not.have.property("appearanceInfo");
    // A blank (splat) appearance doesn't match the source's size or ticks.
    expect(
      createCharacterAppearance("char", "new", null, info).values.spritesheet,
    ).to.not.have.property("appearanceInfo");
  });
});
