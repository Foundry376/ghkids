import { expect } from "chai";

import { EditorState, RecordingState, Rule, RuleCondition, WorldMinimal } from "../../types";
import { updateRecordingActions } from "../actions/recording-actions";
import { changeActors } from "../actions/stage-actions";
import { setStageVariableValue, upsertGlobal } from "../actions/world-actions";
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

const hero = makeActor({
  id: "hero",
  characterId: "hero-char",
  position: { x: 2, y: 2 },
  variableValues: { coins: "3" },
});
const world = {
  ...makeWorld({
    stage: makeStage({ id: "stage-1", actors: { hero }, variableValues: { round: "1" } }),
    globals: makeGlobals({
      score: { id: "score", name: "Score", value: "0" },
      player: { id: "player", name: "Player", value: "Ada" },
    }),
  }),
  stageVariables: { round: { id: "round", name: "Round" } },
};
const entireState = {
  ...initialState,
  world,
  characters: {
    "hero-char": makeCharacter({
      id: "hero-char",
      variables: {
        coins: { id: "coins", name: "Coins", defaultValue: "0" },
        lives: { id: "lives", name: "Lives", defaultValue: "3" },
      },
    }),
  },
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

    it("records going down by one as Subtract 1", () => {
      const next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "score", { value: "-1" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([
        { type: "global", global: "score", operation: "subtract", value: { constant: "1" } },
      ]);
      expect(next.afterWorld.globals.score.value).to.equal("-1");
    });

    it("records going up by one as Add 1", () => {
      const next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "score", { value: "1" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([
        { type: "global", global: "score", operation: "add", value: { constant: "1" } },
      ]);
      expect(next.afterWorld.globals.score.value).to.equal("1");
    });

    it("keeps Put for a change bigger than one", () => {
      const next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "score", { value: "2" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([
        { type: "global", global: "score", operation: "set", value: { constant: "2" } },
      ]);
    });

    it("keeps Put for values that aren't numbers", () => {
      let next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "player", { value: "Bob" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([
        { type: "global", global: "player", operation: "set", value: { constant: "Bob" } },
      ]);
      // An emptied box isn't 0, so 0 -> "" -> 1 doesn't count up from it either.
      next = recordingReducer(
        next,
        upsertGlobal(WORLDS.AFTER, "score", { value: "" }),
        entireState,
      );
      expect(next.actions![1]).to.deep.equal({
        type: "global",
        global: "score",
        operation: "set",
        value: { constant: "" },
      });
    });

    it("compares a second edit with the before picture, not the first edit", () => {
      let next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "score", { value: "1" }),
        entireState,
      );
      next = recordingReducer(
        next,
        upsertGlobal(WORLDS.AFTER, "score", { value: "2" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([
        { type: "global", global: "score", operation: "set", value: { constant: "2" } },
      ]);
      next = recordingReducer(
        next,
        upsertGlobal(WORLDS.AFTER, "score", { value: "1" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([
        { type: "global", global: "score", operation: "add", value: { constant: "1" } },
      ]);
    });

    it("keeps an Add the kid chose when the box re-sends the value it shows", () => {
      let next = recordingReducer(
        startRecording(),
        upsertGlobal(WORLDS.AFTER, "score", { value: "5" }),
        entireState,
      );
      next = recordingReducer(
        next,
        updateRecordingActions([
          { type: "global", global: "score", operation: "add", value: { constant: "5" } },
        ]),
        entireState,
      );
      // Leaving the box commits what it shows, which is unchanged.
      next = recordingReducer(
        next,
        upsertGlobal(WORLDS.AFTER, "score", { value: "5" }),
        entireState,
      );
      expect(next.actions).to.deep.equal([
        { type: "global", global: "score", operation: "add", value: { constant: "5" } },
      ]);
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

  describe("editing a saved rule", () => {
    // A 3-wide rule recorded on the hero: one square on each side of it.
    function heroRule(mainActorId: string, xmin: number): Rule {
      return {
        type: "rule",
        id: "rule",
        name: "Rule",
        mainActorId,
        conditions: [],
        actions: [],
        extent: { xmin, xmax: 1, ymin: 0, ymax: 0, ignored: {} },
        actors: {
          [mainActorId]: makeActor({
            id: mainActorId,
            characterId: "hero-char",
            position: { x: 0, y: 0 },
          }),
        },
      };
    }

    function editRule(rule: Rule) {
      const next = recordingReducer(
        initialState.recording,
        { type: Types.EDIT_RULE_RECORDING, characterId: "hero-char", rule },
        entireState,
      );
      const actor = getCurrentStageForWorld(next.beforeWorld)!.actors[rule.mainActorId];
      return { extent: next.extent, position: actor.position };
    }

    it("puts the rule where its main actor really is, so its Horizontal and Vertical are real", () => {
      // The hero is at (2,2) on the 10x10 level.
      expect(editRule(heroRule("hero", -1))).to.deep.equal({
        position: { x: 2, y: 2 },
        extent: { xmin: 1, xmax: 3, ymin: 2, ymax: 2, ignored: {} },
      });
    });

    it("centers the rule when its main actor isn't on the level", () => {
      expect(editRule(heroRule("gone", -1)).position).to.deep.equal({ x: 6, y: 5 });
    });

    it("centers the rule when it wouldn't fit on the level around its main actor", () => {
      // Two squares left of the hero would be off the left edge.
      expect(editRule(heroRule("hero", -2)).position).to.deep.equal({ x: 7, y: 5 });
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

describe("recordingReducer: editing an actor's variable in the after picture", () => {
  const changeHero = (values: Record<string, string>) =>
    changeActors(
      { worldId: WORLDS.AFTER, stageId: "stage-1", actorIds: ["hero"] },
      { variableValues: values },
    );

  it("records going up by one as Add 1", () => {
    const next = recordingReducer(startRecording(), changeHero({ coins: "4" }), entireState);
    expect(next.actions).to.deep.equal([
      {
        type: "variable",
        actorId: "hero",
        variable: "coins",
        operation: "add",
        value: { constant: "1" },
      },
    ]);
    expect(getCurrentStageForWorld(next.afterWorld)!.actors.hero.variableValues.coins).to.equal(
      "4",
    );
  });

  it("compares with the character's default when the actor has no value of its own", () => {
    const next = recordingReducer(startRecording(), changeHero({ lives: "2" }), entireState);
    expect(next.actions).to.deep.equal([
      {
        type: "variable",
        actorId: "hero",
        variable: "lives",
        operation: "subtract",
        value: { constant: "1" },
      },
    ]);
  });

  it("keeps Put for a change bigger than one", () => {
    const next = recordingReducer(startRecording(), changeHero({ coins: "10" }), entireState);
    expect(next.actions).to.deep.equal([
      {
        type: "variable",
        actorId: "hero",
        variable: "coins",
        operation: "set",
        value: { constant: "10" },
      },
    ]);
  });
});

describe("recordingReducer: moving a door's destination in the after picture", () => {
  const door = makeActor({
    id: "door",
    characterId: "door-char",
    position: { x: 4, y: 4 },
    variableValues: { "door-dest-x": "5", "door-dest-y": "4" },
  });
  const doorState = {
    ...entireState,
    world: {
      ...world,
      stages: { "stage-1": { ...world.stages["stage-1"], actors: { hero, door } } },
    },
    characters: {
      ...entireState.characters,
      "door-char": makeCharacter({
        id: "door-char",
        kind: "door",
        variables: {
          "door-dest-x": { id: "door-dest-x", name: "Destination X", defaultValue: "0" },
          "door-dest-y": { id: "door-dest-y", name: "Destination Y", defaultValue: "0" },
        },
      }),
    },
  } as unknown as EditorState;

  it("records Put for a move of one square, with both coordinates", () => {
    const recording = recordingReducer(
      initialState.recording,
      { type: Types.SETUP_RECORDING_FOR_ACTOR, characterId: "door-char", actor: door },
      doorState,
    );
    const next = recordingReducer(
      recording,
      changeActors(
        { worldId: WORLDS.AFTER, stageId: "stage-1", actorIds: ["door"] },
        { variableValues: { "door-dest-x": "6", "door-dest-y": "5" } },
      ),
      doorState,
    );
    expect(next.actions).to.deep.equal([
      {
        type: "variable",
        actorId: "door",
        variable: "door-dest-x",
        operation: "set",
        value: { constant: "6" },
      },
      {
        type: "variable",
        actorId: "door",
        variable: "door-dest-y",
        operation: "set",
        value: { constant: "5" },
      },
    ]);
  });
});

describe("recordingReducer: walking through a door in the after picture", () => {
  const doorCharacter = makeCharacter({
    id: "door-char",
    kind: "door",
    variables: {
      "door-dest-x": { id: "door-dest-x", name: "Destination X", defaultValue: "0" },
      "door-dest-y": { id: "door-dest-y", name: "Destination Y", defaultValue: "0" },
      "door-dest-stage": {
        id: "door-dest-stage",
        name: "Destination Level",
        defaultValue: "",
        type: "stage",
      },
    },
  });
  const level2 = makeStage({ id: "stage-2", actors: {} });

  function stateWithDoorTo(destStage: string, extraActors = {}) {
    const door = makeActor({
      id: "door",
      characterId: "door-char",
      position: { x: 3, y: 2 },
      variableValues: { "door-dest-x": "1", "door-dest-y": "1", "door-dest-stage": destStage },
    });
    return {
      ...entireState,
      world: {
        ...world,
        stages: {
          "stage-1": { ...world.stages["stage-1"], actors: { hero, door, ...extraActors } },
          "stage-2": level2,
          "stage-3": { ...level2, id: "stage-3" },
        },
      },
      characters: { ...entireState.characters, "door-char": doorCharacter },
    } as unknown as EditorState;
  }

  // Start recording the hero, with the frame grown to take in the door.
  function startRecordingWithDoor(state: EditorState) {
    const recording = recordingReducer(
      initialState.recording,
      { type: Types.SETUP_RECORDING_FOR_ACTOR, characterId: "hero-char", actor: hero },
      state,
    );
    return recordingReducer(
      recording,
      {
        type: Types.SET_RECORDING_EXTENT,
        extent: { xmin: 2, xmax: 3, ymin: 2, ymax: 3, ignored: {} },
      },
      state,
    );
  }

  function recordAndWalk(state: EditorState, recording?: RecordingState, actorId = "hero") {
    return recordingReducer(
      recording ?? startRecordingWithDoor(state),
      changeActors(
        { worldId: WORLDS.AFTER, stageId: "stage-1", actorIds: [actorId] },
        { position: { x: 3, y: 2 } },
      ),
      state,
    );
  }

  // The level of the door the rule goes through, since it can run on any door.
  const setLevel2 = {
    type: "global",
    global: "selectedStageId",
    operation: "set",
    value: { actorId: "door", variableId: "door-dest-stage" },
  };

  it("also switches to the door's level when it leads to another level", () => {
    const next = recordAndWalk(stateWithDoorTo("stage-2"));
    expect(next.actions).to.deep.equal([
      { type: "move", actorId: "hero", offset: { x: 1, y: 0 } },
      { type: "teleport", actorId: "hero", doorActorId: "door" },
      setLevel2,
    ]);
    // The after picture still shows the rule's own level.
    expect(next.afterWorld.globals.selectedStageId.value).to.equal("stage-2");
    expect(getCurrentStageForWorld(next.afterWorld)?.id).to.equal("stage-1");
  });

  it("doesn't change the level for a door on the same level", () => {
    for (const dest of ["", "stage-1"]) {
      const next = recordAndWalk(stateWithDoorTo(dest));
      expect(next.actions!.map((a) => a.type)).to.deep.equal(["move", "teleport"]);
    }
  });

  it("doesn't change the level for a door to a level that was deleted", () => {
    const next = recordAndWalk(stateWithDoorTo("stage-gone"));
    expect(next.actions!.map((a) => a.type)).to.deep.equal(["move", "teleport"]);
  });

  it("doesn't add a second level change", () => {
    const friend = makeActor({ id: "friend", characterId: "hero-char", position: { x: 2, y: 3 } });
    const state = stateWithDoorTo("stage-2", { friend });
    let next = recordAndWalk(state);
    next = recordAndWalk(state, next, "friend");
    expect(next.actions!.filter((a) => a.type === "global")).to.deep.equal([setLevel2]);
    expect(next.actions!.filter((a) => a.type === "teleport")).to.have.length(2);
  });

  it("keeps a level change the rule already makes", () => {
    const state = stateWithDoorTo("stage-2");
    let next = recordingReducer(
      startRecordingWithDoor(state),
      upsertGlobal(WORLDS.AFTER, "selectedStageId", { value: "stage-3" }),
      state,
    );
    next = recordAndWalk(state, next);
    expect(next.actions!.filter((a) => a.type === "global")).to.deep.equal([
      { ...setLevel2, value: { constant: "stage-3" } },
    ]);
  });
});

describe("recordingReducer: editing a Level variable in the after picture", () => {
  it("records going up by one as Add 1", () => {
    const next = recordingReducer(
      startRecording(),
      setStageVariableValue(WORLDS.AFTER, "stage-1", "round", "2"),
      entireState,
    );
    expect(next.actions).to.deep.equal([
      { type: "stageVariable", stageVariable: "round", operation: "add", value: { constant: "1" } },
    ]);
    expect(next.afterWorld.stages["stage-1"].variableValues.round).to.equal("2");
  });

  it("keeps Put for a change bigger than one", () => {
    const next = recordingReducer(
      startRecording(),
      setStageVariableValue(WORLDS.AFTER, "stage-1", "round", "5"),
      entireState,
    );
    expect(next.actions).to.deep.equal([
      { type: "stageVariable", stageVariable: "round", operation: "set", value: { constant: "5" } },
    ]);
  });
});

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
