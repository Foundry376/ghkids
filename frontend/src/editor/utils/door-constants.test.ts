import { expect } from "chai";
import { Actor, Characters } from "../../types";
import { doorDestinationIsCovered } from "./door-constants";

describe("door-constants", () => {
  describe("doorDestinationIsCovered", () => {
    const characters: Characters = {
      hero: {
        id: "hero",
        name: "Hero",
        rules: [],
        spritesheet: {
          appearances: { idle: ["data:..."] },
          appearanceNames: { idle: "idle" },
        },
        variables: {},
      },
      big: {
        id: "big",
        name: "Big",
        rules: [],
        spritesheet: {
          appearances: { idle: ["data:..."] },
          appearanceNames: { idle: "idle" },
          appearanceInfo: {
            idle: {
              width: 2,
              height: 1,
              anchor: { x: 0, y: 0 },
              filled: { "0,0": true, "1,0": true },
            },
          },
        },
        variables: {},
      },
    };

    const actor = (id: string, characterId: string, x: number, y: number): Actor => ({
      id,
      characterId,
      variableValues: {},
      appearance: "idle",
      position: { x, y },
    });

    it("is true when an actor stands on the arrival square", () => {
      const actors = { k: actor("k", "hero", 1, 4) };
      expect(doorDestinationIsCovered(actors, characters, { x: 1, y: 4 })).to.be.true;
    });

    it("is false when the arrival square is empty", () => {
      const actors = { k: actor("k", "hero", 2, 4) };
      expect(doorDestinationIsCovered(actors, characters, { x: 1, y: 4 })).to.be.false;
      expect(doorDestinationIsCovered({}, characters, { x: 1, y: 4 })).to.be.false;
    });

    it("counts any square of a multi-square actor", () => {
      const actors = { b: actor("b", "big", 3, 4) };
      expect(doorDestinationIsCovered(actors, characters, { x: 4, y: 4 })).to.be.true;
      expect(doorDestinationIsCovered(actors, characters, { x: 5, y: 4 })).to.be.false;
    });
  });
});
