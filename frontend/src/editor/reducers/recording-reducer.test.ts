import { expect } from "chai";

import { EditorState, RecordingState, RuleCondition, WorldMinimal } from "../../types";
import { upsertGlobal } from "../actions/world-actions";
import * as Types from "../constants/action-types";
import { WORLDS } from "../constants/constants";
import {
  makeActor,
  makeCharacter,
  makeGlobals,
  makeStage,
  makeWorld,
} from "../utils/__tests__/test-fixtures";
import { getCurrentStageForWorld } from "../utils/selectors";
import initialState from "./initial-state";
import recordingReducer, { beforeWorldShowingCondition } from "./recording-reducer";

// updeep freezes its results under Node but not in the browser, and the
// recording reducer fills in afterWorld after updeep has built its state.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.UPDEEP_MODE =
  "dangerously_never_freeze";

const hero = makeActor({ id: "hero", characterId: "hero-char", position: { x: 2, y: 2 } });
const world = makeWorld({
  stage: makeStage({ id: "stage-1", actors: { hero } }),
  globals: makeGlobals({ score: { id: "score", name: "Score", value: "0" } }),
});
const entireState = {
  ...initialState,
  world,
  characters: { "hero-char": makeCharacter({ id: "hero-char" }) },
} as unknown as EditorState;

function startRecording(): RecordingState {
  return recordingReducer(
    initialState.recording,
    { type: Types.SETUP_RECORDING_FOR_ACTOR, characterId: "hero-char", actor: hero },
    entireState,
  );
}

describe("recordingReducer", () => {
  describe("editing a world variable in the after picture", () => {
    it("records a global action with the new value", () => {
      const next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "score", { value: "5" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([
        { type: "global", global: "score", operation: "set", value: { constant: "5" } },
      ]);
      expect(next.afterWorld.globals.score.value).to.equal("5");
    });

    it("replaces an earlier action for the same variable", () => {
      let next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "score", { value: "5" }),
        entireState,
      );
      next = recordingReducer(
        next,
        upsertGlobal(WORLDS.AFTER, "score", { value: "6" }),
        entireState,
      );
      expect(next.actions).to.have.length(1);
      expect(next.afterWorld.globals.score.value).to.equal("6");
    });

    it("doesn't record renaming the variable", () => {
      const next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "score", { name: "Points" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([]);
    });

    it("keeps the after picture on the rule's level when Current Level changes", () => {
      const level2 = makeStage({ id: "stage-2", actors: {} });
      const twoLevels = { ...world, stages: { ...world.stages, [level2.id]: level2 } };
      const state = { ...entireState, world: twoLevels } as EditorState;
      const recording = recordingReducer(
        initialState.recording,
        { type: Types.SETUP_RECORDING_FOR_ACTOR, characterId: "hero-char", actor: hero },
        state,
      );
      const next = recordingReducer(
        recording,
        upsertGlobal(WORLDS.AFTER, "selectedStageId", { value: "stage-2" }),
        state,
      );
      expect(next.actions).to.deep.equal([
        {
          type: "global",
          global: "selectedStageId",
          operation: "set",
          value: { constant: "stage-2" },
        },
      ]);
      expect(next.afterWorld.globals.selectedStageId.value).to.equal("stage-2");
      expect(getCurrentStageForWorld(next.afterWorld)?.id).to.equal("stage-1");
      expect(getCurrentStageForWorld(next.afterWorld)?.actors.hero).to.exist;
    });

    it("doesn't record edits to the live world", () => {
      const next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.ROOT, "score", { value: "5" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([]);
    });
  });
});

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
    const next = beforeWorldShowingCondition(
      beforeWorld,
      appearanceCondition({ comparator: "!=" }),
    );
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
