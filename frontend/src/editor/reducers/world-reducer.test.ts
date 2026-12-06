import { expect } from "chai";
import u from "updeep";

import { EditorState, World, WorldMinimal } from "../../types";
import { adjustForAppearanceAnchorChange } from "../actions/characters-actions";
import { selectStageId } from "../actions/ui-actions";
import {
  createStageVariable,
  setStageVariableValue,
  upsertGlobal,
  upsertStageVariable,
} from "../actions/world-actions";
import { CREATE_STAGE } from "../constants/action-types";
import { WORLDS } from "../constants/constants";
import {
  makeActor,
  makeCharacter,
  makeEventGroup,
  makeGlobals,
  makeRule,
  makeStage,
  makeWorld,
  runSimulation,
} from "../utils/__tests__/test-fixtures";
import { makeId } from "../utils/utils";
import { MAX_HISTORY_LENGTH } from "../utils/world-constants";
import { rewindWorldToStart } from "../utils/world-operator";
import initialState from "./initial-state";
import worldReducer from "./world-reducer";

function reduce(state: WorldMinimal, action: Parameters<typeof worldReducer>[1]): WorldMinimal {
  return worldReducer(state as World, action, initialState as EditorState) as WorldMinimal;
}

function createStageAction(stageId: string, stageName: string) {
  return { type: CREATE_STAGE, worldId: WORLDS.ROOT, stageId, stageName } as const;
}

describe("worldReducer stage-variable invariant", () => {
  describe("UPSERT_STAGE_VARIABLE (creating)", () => {
    it("seeds the new variable's initial value on every stage", () => {
      const before = initialState.world as WorldMinimal;
      const stageIds = Object.keys(before.stages);
      expect(stageIds.length).to.be.greaterThan(0);

      const create = createStageVariable(WORLDS.ROOT);
      const after = reduce(before, create);

      for (const stageId of stageIds) {
        expect(after.stages[stageId].variableValues[create.stageVariableId]).to.equal("0");
      }
      expect(after.stageVariables[create.stageVariableId]).to.deep.include({
        id: create.stageVariableId,
        name: "Untitled",
      });
    });

    it("renaming an existing variable does NOT re-seed values", () => {
      const before = initialState.world as WorldMinimal;
      const create = createStageVariable(WORLDS.ROOT);
      let next = reduce(before, create);
      const firstStageId = Object.keys(next.stages)[0];

      next = reduce(
        next,
        setStageVariableValue(WORLDS.ROOT, firstStageId, create.stageVariableId, "42"),
      );
      expect(next.stages[firstStageId].variableValues[create.stageVariableId]).to.equal("42");

      next = reduce(next, upsertStageVariable(WORLDS.ROOT, create.stageVariableId, { name: "Score" }));
      expect(next.stages[firstStageId].variableValues[create.stageVariableId]).to.equal("42");
      expect(next.stageVariables[create.stageVariableId].name).to.equal("Score");
    });
  });

  describe("CREATE_STAGE", () => {
    it("copies variableValues from the currently-selected stage", () => {
      const before = initialState.world as WorldMinimal;
      const create = createStageVariable(WORLDS.ROOT);
      let next = reduce(before, create);
      const sourceStageId = Object.keys(next.stages)[0];
      next = reduce(
        next,
        setStageVariableValue(WORLDS.ROOT, sourceStageId, create.stageVariableId, "7"),
      );
      // also override a built-in so we can confirm the copy includes built-ins
      next = reduce(next, setStageVariableValue(WORLDS.ROOT, sourceStageId, "height", "9"));

      const newStageId = makeId("stage");
      next = reduce(next, createStageAction(newStageId, "Level 2"));
      expect(next.stages[newStageId].variableValues[create.stageVariableId]).to.equal("7");
      expect(next.stages[newStageId].variableValues.height).to.equal("9");
    });

    it("starts the new stage without wrapping, even when the current stage wraps", () => {
      const before = initialState.world as WorldMinimal;
      const sourceStageId = Object.keys(before.stages)[0];
      expect(before.stages[sourceStageId].variableValues.wrapX).to.equal("false");
      expect(before.stages[sourceStageId].variableValues.wrapY).to.equal("false");

      let next = reduce(before, setStageVariableValue(WORLDS.ROOT, sourceStageId, "wrapX", "true"));
      next = reduce(next, setStageVariableValue(WORLDS.ROOT, sourceStageId, "wrapY", "true"));

      const newStageId = makeId("stage");
      next = reduce(next, createStageAction(newStageId, "Level 2"));
      expect(next.stages[newStageId].variableValues.wrapX).to.equal("false");
      expect(next.stages[newStageId].variableValues.wrapY).to.equal("false");
      expect(next.stages[sourceStageId].variableValues.wrapX).to.equal("true");
    });

    it("starts the new stage with an empty Camera Follow: its actor isn't on it", () => {
      const before = initialState.world as WorldMinimal;
      const sourceStageId = Object.keys(before.stages)[0];
      let next = reduce(
        before,
        setStageVariableValue(WORLDS.ROOT, sourceStageId, "cameraFollow", "actor:hero"),
      );

      const newStageId = makeId("stage");
      next = reduce(next, createStageAction(newStageId, "Level 2"));
      expect(next.stages[newStageId].variableValues.cameraFollow).to.equal("");
      expect(next.stages[sourceStageId].variableValues.cameraFollow).to.equal("actor:hero");
    });
  });

  describe("SET_STAGE_VARIABLE_VALUE", () => {
    it("no-ops on undefined (so the every-var-on-every-stage invariant holds)", () => {
      const before = initialState.world as WorldMinimal;
      const stageId = Object.keys(before.stages)[0];

      let next = reduce(before, setStageVariableValue(WORLDS.ROOT, stageId, "wrapX", "false"));
      expect(next.stages[stageId].variableValues.wrapX).to.equal("false");

      next = reduce(next, setStageVariableValue(WORLDS.ROOT, stageId, "wrapX", undefined));
      expect(next.stages[stageId].variableValues.wrapX).to.equal("false");
    });
  });
});

describe("worldReducer edits after playing", () => {
  // Every tick, a rule adds 1 to Score and to the level's Lives.
  const characters = {
    "char-1": makeCharacter({
      id: "char-1",
      rules: [
        makeEventGroup({
          id: "idle",
          event: "idle",
          rules: [
            makeRule({
              id: "count",
              mainActorId: "rule-actor",
              actors: { "rule-actor": makeActor({ id: "rule-actor", characterId: "char-1" }) },
              actions: [
                { type: "global", global: "score", operation: "add", value: { constant: "1" } },
                {
                  type: "stageVariable",
                  stageVariable: "lives",
                  operation: "add",
                  value: { constant: "1" },
                },
              ],
            }),
          ],
        }),
      ],
    }),
  };
  const stage = makeStage({
    id: "stage-1",
    actors: { a1: makeActor({ id: "a1", characterId: "char-1", position: { x: 1, y: 1 } }) },
    variableValues: { lives: "0" },
  });
  const world: World = {
    ...makeWorld({
      stage,
      globals: makeGlobals({ score: { id: "score", name: "Score", value: "0" } }),
    }),
    stageVariables: {
      ...makeWorld({ stage }).stageVariables,
      lives: { id: "lives", name: "Lives" },
    },
  };

  // Saving rewinds to the start, so an edit has to survive a rewind.
  const saved = (next: WorldMinimal) =>
    rewindWorldToStart(next as World, characters as EditorState["characters"]);

  it("keeps a global's value typed in after playing", () => {
    const played = runSimulation(world, characters, 3);
    expect(played.globals.score.value).to.equal("3");

    const edited = reduce(played, upsertGlobal(WORLDS.ROOT, "score", { value: "10" }));
    expect((edited as World).history).to.deep.equal([]);
    expect(saved(edited).globals.score.value).to.equal("10");
  });

  it("keeps a level variable's value typed in after playing", () => {
    const played = runSimulation(world, characters, 3);
    expect(played.stages["stage-1"].variableValues.lives).to.equal("3");

    const edited = reduce(played, setStageVariableValue(WORLDS.ROOT, "stage-1", "lives", "9"));
    expect((edited as World).history).to.deep.equal([]);
    expect(saved(edited).stages["stage-1"].variableValues.lives).to.equal("9");
  });

  it("makes the edited layout the new start, even after a run longer than the history", () => {
    const played = runSimulation(world, characters, MAX_HISTORY_LENGTH + 5);
    expect(played.startSnapshot).not.to.equal(undefined);

    const edited = reduce(played, setStageVariableValue(WORLDS.ROOT, "stage-1", "lives", "9"));
    expect(edited).not.to.have.property("startSnapshot");

    const playedAgain = runSimulation(edited as World, characters, MAX_HISTORY_LENGTH + 5);
    const start = saved(playedAgain);
    expect(start.stages["stage-1"].variableValues.lives).to.equal("9");
    expect(start.globals.score.value).to.equal(String(MAX_HISTORY_LENGTH + 5));
  });

  it("makes the shifted layout the new start when a drawing's anchor moves", () => {
    const played = runSimulation(world, characters, 3);
    const { appearance } = played.stages["stage-1"].actors.a1;

    const edited = reduce(
      played,
      adjustForAppearanceAnchorChange("char-1", appearance, { x: 0, y: 0 }, { x: 1, y: 0 }),
    );
    expect((edited as World).history).to.deep.equal([]);
    expect(edited).not.to.have.property("startSnapshot");
    expect(saved(edited).globals.score.value).to.equal("3");
  });
});

describe("worldReducer switching levels after playing", () => {
  // Level 1's actor walks right and switches to level 2, where another actor
  // adds 1 to Score every tick. Level 3 is empty.
  const characters = {
    "char-1": makeCharacter({
      id: "char-1",
      rules: [
        makeEventGroup({
          id: "idle",
          event: "idle",
          rules: [
            makeRule({
              id: "win",
              mainActorId: "rule-actor",
              actors: { "rule-actor": makeActor({ id: "rule-actor", characterId: "char-1" }) },
              actions: [
                { type: "move", actorId: "rule-actor", delta: { x: 1, y: 0 } },
                {
                  type: "global",
                  global: "selectedStageId",
                  operation: "set",
                  value: { constant: "level-2" },
                },
              ],
            }),
          ],
        }),
      ],
    }),
    "char-2": makeCharacter({
      id: "char-2",
      rules: [
        makeEventGroup({
          id: "idle",
          event: "idle",
          rules: [
            makeRule({
              id: "count",
              mainActorId: "rule-actor",
              actors: { "rule-actor": makeActor({ id: "rule-actor", characterId: "char-2" }) },
              actions: [
                { type: "global", global: "score", operation: "add", value: { constant: "1" } },
              ],
            }),
          ],
        }),
      ],
    }),
  };
  const level1 = makeStage({
    id: "level-1",
    actors: { a1: makeActor({ id: "a1", characterId: "char-1", position: { x: 1, y: 1 } }) },
  });
  const level2 = makeStage({
    id: "level-2",
    actors: { b1: makeActor({ id: "b1", characterId: "char-2", position: { x: 5, y: 5 } }) },
  });
  const level3 = makeStage({ id: "level-3", actors: {} });
  const world: World = {
    ...makeWorld({
      stage: level1,
      globals: makeGlobals({ score: { id: "score", name: "Score", value: "0" } }),
    }),
    stages: { "level-1": level1, "level-2": level2, "level-3": level3 },
  };
  const longRun = MAX_HISTORY_LENGTH + 5;
  const saved = (next: WorldMinimal) =>
    rewindWorldToStart(next as World, characters as EditorState["characters"]);

  it("goes back to the starting level when a rule switched it during the run", () => {
    const played = runSimulation(world, characters, longRun);
    expect(played.globals.selectedStageId.value).to.equal("level-2");

    const start = saved(played);
    expect(start.globals.selectedStageId.value).to.equal("level-1");
    expect(start.globals.score.value).to.equal("0");
    expect(start.stages).to.deep.equal(world.stages);
  });

  it("stays on a level picked by hand after the run, but puts the game back", () => {
    const played = runSimulation(world, characters, longRun);
    const picked = reduce(played, selectStageId(WORLDS.ROOT, "level-3"));
    expect(picked.globals.selectedStageId.value).to.equal("level-3");
    expect((picked as World).history).to.have.length(MAX_HISTORY_LENGTH);

    const start = saved(picked);
    expect(start.globals.selectedStageId.value).to.equal("level-3");
    expect(start.globals.score.value).to.equal("0");
    expect(start.stages).to.deep.equal(world.stages);
  });

  it("undoes a rule's level switch made after a level was picked by hand", () => {
    // The run starts on level 2. Picking level 1 by hand and playing on, the
    // rule there moves its actor and switches back to level 2. Going back to
    // the start lands on level 1, the one picked, with everything put back.
    const onLevel2 = u({ globals: { selectedStageId: { value: "level-2" } } }, world) as World;
    const played = runSimulation(onLevel2, characters, 3);
    const picked = reduce(played, selectStageId(WORLDS.ROOT, "level-1"));
    const playedOn = runSimulation(picked as World, characters, longRun);
    expect(playedOn.globals.selectedStageId.value).to.equal("level-2");
    expect(playedOn.stages["level-1"].actors.a1.position).to.deep.equal({ x: 2, y: 1 });

    const start = saved(playedOn);
    expect(start.globals.selectedStageId.value).to.equal("level-1");
    expect(start.globals.score.value).to.equal("0");
    expect(start.stages).to.deep.equal(world.stages);
  });
});
