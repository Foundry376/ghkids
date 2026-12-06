import { expect } from "chai";
import { appearanceNameForNewSprite } from "./sprite-name";

describe("appearanceNameForNewSprite", () => {
  it("names a default appearance after the sprite", () => {
    expect(appearanceNameForNewSprite("idle", "kart")).to.equal("kart");
    expect(appearanceNameForNewSprite("untitled", "kart")).to.equal("kart");
    expect(appearanceNameForNewSprite("Untitled", "kart")).to.equal("kart");
    expect(appearanceNameForNewSprite("", "kart")).to.equal("kart");
    expect(appearanceNameForNewSprite(undefined, "kart")).to.equal("kart");
  });

  it("keeps a name typed for the appearance", () => {
    expect(appearanceNameForNewSprite("Left", "Rival")).to.equal("Left");
    expect(appearanceNameForNewSprite("idle left", "Rival")).to.equal("idle left");
  });
});
