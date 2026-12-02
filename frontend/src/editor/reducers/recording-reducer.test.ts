import { expect } from "chai";

import { RuleCondition, WorldMinimal } from "../../types";
import { getCurrentStageForWorld } from "../utils/selectors";
import { makeActor, makeStage, makeWorld } from "../utils/__tests__/test-fixtures";
import { beforeWorldShowingCondition } from "./recording-reducer";

const beforeWorld: WorldMinimal = makeWorld({
  stage: makeStage({
    id: "stage",
    actors: { b: makeActor({ id: "b", characterId: "brick", appearance: "idle" }) },
  }),
});

function appearanceCondition(overrides: Partial<RuleCondition> = {}): RuleCondition {
  return {
    key: "main-actor-appearance",
    enabled: true,
    left: { actorId: "b", variableId: "appearance" },
    comparator: "=",
    right: { constant: "cracked" },
    ...overrides,
  };
}

const appearanceIn = (world: WorldMinimal) => getCurrentStageForWorld(world)!.actors.b!.appearance;

describe("beforeWorldShowingCondition", () => {
  it("draws the actor with the appearance an 'appearance is' condition asks for", () => {
    const next = beforeWorldShowingCondition(beforeWorld, appearanceCondition());
    expect(appearanceIn(next)).to.equal("cracked");
    expect(appearanceIn(beforeWorld)).to.equal("idle");
  });

  it("leaves the picture alone for an 'is not' condition", () => {
    const next = beforeWorldShowingCondition(beforeWorld, appearanceCondition({ comparator: "!=" }));
    expect(next).to.equal(beforeWorld);
  });

  it("leaves the picture alone for other variables and for actors not in the picture", () => {
    expect(
      beforeWorldShowingCondition(
        beforeWorld,
        appearanceCondition({ left: { actorId: "b", variableId: "var:hits" } }),
      ),
    ).to.equal(beforeWorld);
    expect(
      beforeWorldShowingCondition(
        beforeWorld,
        appearanceCondition({ left: { actorId: "gone", variableId: "appearance" } }),
      ),
    ).to.equal(beforeWorld);
  });
});
