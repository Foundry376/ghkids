import { expect } from "chai";
import { World } from "../../types";
import {
  makeActor,
  makeCharacter,
  makeEventGroup,
  makeGlobals,
  makeInput,
  makeExtent,
  makeRule,
  makeStage,
  makeWorld,
  runScenario,
  runSimulation,
} from "./__tests__/test-fixtures";
import { getStageCameraFollow } from "./builtin-stage-variables";
import { DOOR_VARIABLE_IDS } from "./door-constants";
import { getCurrentStageForWorld } from "./selectors";
import WorldOperator, { canRewindToStart, rewindWorldToStart } from "./world-operator";
import {
  movementOnIdleScenario,
  movementOnKeyPressScenario,
  movementMultipleFramesScenario,
  stageBoundaryScenario,
  stageWrappingScenario,
  actorDeletionScenario,
  actorCreationScenario,
  appearanceChangeScenario,
  transformRotationScenario,
  variableSetScenario,
  variableAddScenario,
  variableAccumulateScenario,
  conditionNotMetScenario,
  conditionMetScenario,
  conditionGreaterThanScenario,
  globalModifyScenario,
  stageVariableModifyScenario,
  stageVariableConditionScenario,
  commentIgnoredScenario,
} from "./__tests__/scenarios/basic-scenarios";
import {
  collisionScenario,
  coinCollectionScenario,
  contestedSquareTopMoverRightScenario,
  contestedSquareTopMoverLeftScenario,
} from "./__tests__/scenarios/multi-actor-scenarios";
import {
  doAllGroupContinuesToLaterRulesScenario,
  doAllGroupContinuesInsideFirstGroupScenario,
  doAllGroupRunsOncePerTickScenario,
  doAllGroupInsideLoopRepeatsScenario,
} from "./__tests__/scenarios/flow-container-scenarios";
import { chaseGameScenario } from "./__tests__/scenarios/chase-game-scenario";
import { scoreAccumulationScenario } from "./__tests__/scenarios/score-game-scenario";
import { MAX_HISTORY_LENGTH } from "./world-constants";

/**
 * Integration tests for the WorldOperator simulation engine.
 *
 * These tests verify that game rules evaluate correctly over multiple frames.
 * Each test sets up an initial game state, runs the simulation for N frames,
 * and verifies the final state matches expectations.
 *
 * Test scenarios are defined in separate files under __tests__/scenarios/
 */

describe("world-operator integration", () => {
  describe("basic movement rules", () => {
    it("should move an actor right on idle event", () => {
      runScenario(movementOnIdleScenario());
    });

    it("should move an actor on key press event", () => {
      runScenario(movementOnKeyPressScenario());
    });

    it("should move actor multiple times over multiple frames", () => {
      runScenario(movementMultipleFramesScenario());
    });

    it("should stop at stage boundary (non-wrapping)", () => {
      runScenario(stageBoundaryScenario());
    });
  });

  describe("stepping back", () => {
    it("leaves the keys the player is pressing now, not the ones from that tick", () => {
      const { world, characters } = movementOnKeyPressScenario();
      const played = WorldOperator(world, characters).tick({ clearInput: true }) as World;
      expect(played.history).to.have.length(1);
      expect(played.input).to.deep.equal(makeInput());

      const rewound = WorldOperator(played, characters).untick() as World;
      expect(rewound.stages).to.deep.equal(world.stages);
      expect(rewound.input).to.deep.equal(makeInput());
    });
  });

  describe("actor deletion and creation", () => {
    it("should delete an actor", () => {
      runScenario(actorDeletionScenario());
    });

    it("should create a new actor", () => {
      runScenario(actorCreationScenario());
    });
  });

  describe("appearance changes", () => {
    it("should change actor appearance", () => {
      runScenario(appearanceChangeScenario());
    });
  });

  describe("variable operations", () => {
    it("should set a variable value", () => {
      runScenario(variableSetScenario());
    });

    it("should add to a variable value", () => {
      runScenario(variableAddScenario());
    });

    it("should accumulate variable over multiple frames", () => {
      runScenario(variableAccumulateScenario());
    });
  });

  describe("conditions", () => {
    it("should only trigger rule when condition is met", () => {
      runScenario(conditionNotMetScenario());
    });

    it("should trigger rule when condition is met", () => {
      runScenario(conditionMetScenario());
    });

    it("should check greater than condition", () => {
      runScenario(conditionGreaterThanScenario());
    });
  });

  describe("global variables", () => {
    it("should modify a global variable", () => {
      runScenario(globalModifyScenario());
    });
  });

  describe("stage variables", () => {
    it("should modify a stage-scoped variable on the current stage", () => {
      runScenario(stageVariableModifyScenario());
    });

    it("rule condition referencing a stage variable should match against the current stage", () => {
      runScenario(stageVariableConditionScenario());
    });
  });

  describe("multi-actor interactions", () => {
    it("should handle collision scenario with two actors", () => {
      runScenario(collisionScenario());
    });

    it("should delete coin when player reaches it", () => {
      runScenario(coinCollectionScenario());
    });
  });

  describe("tick order", () => {
    it("lets the top-layered character win a contested square", () => {
      runScenario(contestedSquareTopMoverRightScenario());
    });

    it("gives the square to the other actor when the layering is flipped", () => {
      runScenario(contestedSquareTopMoverLeftScenario());
    });
  });

  describe("Do All & Continue containers", () => {
    it("continues on to the rules after the group", () => {
      runScenario(doAllGroupContinuesToLaterRulesScenario());
    });

    it("continues when nested inside a Do First Match group", () => {
      runScenario(doAllGroupContinuesInsideFirstGroupScenario());
    });

    it("runs its rules exactly once per tick", () => {
      runScenario(doAllGroupRunsOncePerTickScenario());
    });

    it("still repeats when it is the body of a loop", () => {
      runScenario(doAllGroupInsideLoopRepeatsScenario());
    });
  });

  describe("history", () => {
    it("keeps every tick until the limit, then the newest ones", () => {
      const { world, characters } = movementOnIdleScenario();
      const wrapping: World = {
        ...world,
        stages: {
          [Object.keys(world.stages)[0]]: {
            ...Object.values(world.stages)[0],
            variableValues: { ...Object.values(world.stages)[0].variableValues, wrapX: "true" },
          },
        },
      };
      const played = runSimulation(wrapping, characters, 300);
      expect(played.history).to.have.length(300);
      expect(rewindWorldToStart(played, characters).stages).to.deep.equal(wrapping.stages);

      const playedLonger = runSimulation(played, characters, MAX_HISTORY_LENGTH);
      expect(playedLonger.history).to.have.length(MAX_HISTORY_LENGTH);
    });
  });

  describe("going back to the start after a long run", () => {
    // The actor walks right every tick on a wrapping stage, so it never stops.
    const { world: idleWorld, characters } = movementOnIdleScenario();
    const stageId = Object.keys(idleWorld.stages)[0];
    const world: World = {
      ...idleWorld,
      stages: {
        [stageId]: {
          ...idleWorld.stages[stageId],
          variableValues: { ...idleWorld.stages[stageId].variableValues, wrapX: "true" },
        },
      },
    };
    // Not a multiple of the stage's width, so the actor isn't back where it began.
    const longRun = MAX_HISTORY_LENGTH + 37;

    it("remembers where the run started when it records the first tick", () => {
      const played = runSimulation(world, characters, 1);
      expect(played.startSnapshot?.stages[stageId].actors).to.equal(world.stages[stageId].actors);
      expect(played.startSnapshot?.globals).to.equal(world.globals);

      // Later ticks keep the snapshot from the first one.
      const playedOn = runSimulation(played, characters, 3);
      expect(playedOn.startSnapshot).to.equal(played.startSnapshot);
    });

    it("rewinds to the true start once the history has dropped its oldest ticks", () => {
      const played = runSimulation(world, characters, longRun);
      expect(played.history).to.have.length(MAX_HISTORY_LENGTH);
      expect(played.stages).not.to.deep.equal(world.stages);

      const rewound = rewindWorldToStart(played, characters);
      expect(rewound.stages).to.deep.equal(world.stages);
      expect(rewound.globals).to.deep.equal(world.globals);
      expect(rewound.history).to.have.length(0);
      expect(canRewindToStart(rewound)).to.equal(false);
    });

    it("leaves the snapshot out of the rewound world, so it isn't saved", () => {
      const played = runSimulation(world, characters, longRun);
      const rewound = rewindWorldToStart(played, characters);
      expect(rewound).not.to.have.property("startSnapshot");
      expect(JSON.stringify(rewound)).not.to.contain("startSnapshot");
    });

    it("still gets to the start after stepping back as far as the history goes", () => {
      let current = runSimulation(world, characters, longRun);
      while (current.history.length > 0) {
        current = WorldOperator(current, characters).untick() as World;
      }
      // Stepping back stops 37 ticks in, short of the start...
      expect(current.stages).not.to.deep.equal(world.stages);
      expect(canRewindToStart(current)).to.equal(true);

      // ...and playing on from there doesn't make that the new start.
      current = runSimulation(current, characters, 2);
      expect(rewindWorldToStart(current, characters).stages).to.deep.equal(world.stages);
    });

    it("puts every level back after a long run on a level the game switched to", () => {
      // Level 1's actor switches to level 2, where another actor counts up
      // the Score every tick.
      const levelCharacters = {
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
      const levelsWorld: World = {
        ...makeWorld({
          stage: level1,
          globals: makeGlobals({ score: { id: "score", name: "Score", value: "0" } }),
        }),
        stages: { "level-1": level1, "level-2": level2 },
      };

      const played = runSimulation(levelsWorld, levelCharacters, longRun);
      expect(played.globals.selectedStageId.value).to.equal("level-2");
      expect(played.globals.score.value).to.equal(String(longRun - 1));
      expect(played.history).to.have.length(MAX_HISTORY_LENGTH);

      const rewound = rewindWorldToStart(played, levelCharacters);
      expect(rewound.globals.selectedStageId.value).to.equal("level-1");
      expect(rewound.globals.score.value).to.equal("0");
      expect(rewound.stages).to.deep.equal(levelsWorld.stages);
    });
  });

  describe("transforms", () => {
    it("should set actor transform (rotation)", () => {
      runScenario(transformRotationScenario());
    });
  });

  describe("comments", () => {
    it("should ignore free-standing and attached comments during evaluation", () => {
      runScenario(commentIgnoredScenario());
    });
  });

  describe("stage wrapping", () => {
    it("should wrap actor position on wrapping stage", () => {
      runScenario(stageWrappingScenario());
    });
  });

  describe("complex multi-frame scenarios", () => {
    it("should simulate a simple chase game", () => {
      runScenario(chaseGameScenario());
    });

    it("should handle score accumulation game", () => {
      runScenario(scoreAccumulationScenario());
    });
  });

  describe("sounds", () => {
    const coin = "https://example.com/coin.mp3";
    const jump = "https://example.com/jump.mp3";
    const rule = makeRule({
      id: "play-sounds",
      mainActorId: "rule-actor",
      actors: { "rule-actor": makeActor({ id: "rule-actor", characterId: "char-1" }) },
      actions: [
        { type: "sound", url: coin, name: "Coin" },
        { type: "sound", url: jump, name: "Jump" },
        { type: "sound", url: coin, name: "Coin" },
      ],
    });
    const characters = {
      "char-1": makeCharacter({
        id: "char-1",
        rules: [makeEventGroup({ id: "idle", event: "idle", rules: [rule] })],
      }),
    };
    const world = makeWorld({
      stage: makeStage({
        id: "stage-1",
        actors: { a1: makeActor({ id: "a1", characterId: "char-1", position: { x: 1, y: 1 } }) },
      }),
    });

    it("collects each sound played during a tick once", () => {
      const result = runSimulation(world, characters, 1);
      expect(result.evaluatedSounds).to.deep.equal([coin, jump]);
    });

    it("stays silent when previewing a rule", () => {
      const result = WorldOperator(world, characters).resetForRule(rule, {
        offset: { x: 1, y: 1 },
        applyActions: true,
      }) as World;
      expect(result.evaluatedSounds).to.deep.equal([]);
    });
  });

  describe("previewing a rule that changes the level", () => {
    const rule = makeRule({
      id: "next-level",
      mainActorId: "rule-actor",
      actors: { "rule-actor": makeActor({ id: "rule-actor", characterId: "char-1" }) },
      actions: [
        { type: "move", actorId: "rule-actor", offset: { x: 1, y: 0 } },
        {
          type: "global",
          global: "selectedStageId",
          operation: "set",
          value: { constant: "stage-2" },
        },
      ],
    });
    const characters = { "char-1": makeCharacter({ id: "char-1" }) };
    const level1 = makeStage({ id: "stage-1", actors: {} });
    const level2 = makeStage({
      id: "stage-2",
      actors: {
        other: makeActor({ id: "other", characterId: "char-1", position: { x: 5, y: 5 } }),
      },
    });
    const world = makeWorld({ stage: level1 });
    world.stages[level2.id] = level2;

    it("shows the rule's actors on its own level after the actions", () => {
      const result = WorldOperator(world, characters).resetForRule(rule, {
        offset: { x: 1, y: 1 },
        applyActions: true,
      }) as World;
      expect(getCurrentStageForWorld(result)?.id).to.equal("stage-1");
      expect(result.globals.selectedStageId.value).to.equal("stage-2");
      expect(result.stages["stage-1"].actors["rule-actor"].position).to.deep.equal({ x: 2, y: 1 });
      expect(result.stages["stage-2"]).to.equal(level2);
    });
  });

  describe("clicking one of several copies", () => {
    // The rule was recorded on slot-b, so its rule actor keeps slot-b's stage id
    // and the click condition compares against it.
    const recordedId = "actor:slot-b";
    const dropOnClick = makeRule({
      id: "drop-on-click",
      mainActorId: recordedId,
      actors: { [recordedId]: makeActor({ id: recordedId, characterId: "slot" }) },
      conditions: [
        {
          key: "clicked",
          enabled: true,
          left: { globalId: "click" },
          comparator: "=",
          right: { constant: recordedId },
        },
      ],
      actions: [{ type: "appearance", actorId: recordedId, value: { constant: "dropped" } }],
    });
    const characters = { slot: makeCharacter({ id: "slot", rules: [dropOnClick] }) };
    const slotIds = ["actor:slot-a", recordedId, "actor:slot-c"];
    const world = makeWorld({
      stage: makeStage({
        id: "stage-1",
        actors: Object.fromEntries(
          slotIds.map((id, i) => [
            id,
            makeActor({ id, characterId: "slot", position: { x: i + 1, y: 5 } }),
          ]),
        ),
      }),
    });
    const droppedAfterClicking = (...clickedIds: string[]) => {
      const result = runSimulation(world, characters, 1, [makeInput({ clicks: clickedIds })]);
      const actors = result.stages["stage-1"].actors;
      return slotIds.filter((id) => actors[id].appearance === "dropped");
    };

    it("fires only for the copy the rule was recorded on when that copy is clicked", () => {
      expect(droppedAfterClicking(recordedId)).to.deep.equal([recordedId]);
    });

    it("fires only for another copy when that copy is clicked", () => {
      expect(droppedAfterClicking("actor:slot-c")).to.deep.equal(["actor:slot-c"]);
    });

    it("fires for every copy clicked since the last tick, not just the first", () => {
      expect(droppedAfterClicking("actor:slot-c", "actor:slot-a")).to.deep.equal([
        "actor:slot-a",
        "actor:slot-c",
      ]);
    });

    it("fires once for a copy clicked twice since the last tick", () => {
      // Clicks are kept per actor, so a second click on the same copy is the
      // same click.
      const result = runSimulation(world, characters, 2, [
        makeInput({ clicks: ["actor:slot-a", "actor:slot-a"] }),
        makeInput(),
      ]);
      expect(result.stages["stage-1"].actors["actor:slot-a"].appearance).to.equal("dropped");
      expect(result.history).to.have.length(1);
    });

    it("leaves out only the clicked copies when checking Clicked Actor is not this one", () => {
      const notMe = makeRule({
        ...dropOnClick,
        id: "not-me",
        conditions: [{ ...dropOnClick.conditions[0], comparator: "!=" }],
      });
      const result = runSimulation(world, { slot: { ...characters.slot, rules: [notMe] } }, 1, [
        makeInput({ clicks: ["actor:slot-a", "actor:slot-c"] }),
      ]);
      const actors = result.stages["stage-1"].actors;
      expect(slotIds.filter((id) => actors[id].appearance === "dropped")).to.deep.equal([
        recordedId,
      ]);
    });

    it("lets each clicked copy see itself as Clicked Actor while its rules run", () => {
      const rememberClicked = makeRule({
        ...dropOnClick,
        id: "remember-clicked",
        actions: [
          {
            type: "variable",
            actorId: recordedId,
            variable: "picked",
            operation: "set",
            value: { globalId: "click" },
          },
        ],
      });
      const slot = {
        ...characters.slot,
        rules: [rememberClicked],
        variables: { picked: { id: "picked", name: "picked", defaultValue: "" } },
      };
      const result = runSimulation(world, { slot }, 1, [
        makeInput({ clicks: ["actor:slot-c", "actor:slot-a"] }),
      ]);
      const actors = result.stages["stage-1"].actors;
      expect(actors["actor:slot-a"].variableValues.picked).to.equal("actor:slot-a");
      expect(actors["actor:slot-c"].variableValues.picked).to.equal("actor:slot-c");
      expect(actors[recordedId].variableValues.picked).to.equal(undefined);
      // Afterwards the global names the first actor clicked, as it did before.
      expect(result.globals.click.value).to.equal("actor:slot-c");
    });

    it("can still check that the clicked actor is not this one", () => {
      const notMe = makeRule({
        ...dropOnClick,
        id: "not-me",
        conditions: [{ ...dropOnClick.conditions[0], comparator: "!=" }],
      });
      const result = runSimulation(world, { slot: { ...characters.slot, rules: [notMe] } }, 1, [
        makeInput({ clicks: [recordedId] }),
      ]);
      const actors = result.stages["stage-1"].actors;
      expect(slotIds.filter((id) => actors[id].appearance === "dropped")).to.deep.equal([
        "actor:slot-a",
        "actor:slot-c",
      ]);
    });

    it("stores the clicked copy's id when a rule puts Clicked Actor into a variable", () => {
      // Every copy runs this, including ones that weren't clicked.
      const followClicked = makeRule({
        id: "follow-clicked",
        mainActorId: recordedId,
        actors: dropOnClick.actors,
        actions: [
          {
            type: "stageVariable",
            stageVariable: "cameraFollow",
            operation: "set",
            value: { globalId: "click" },
          },
        ],
      });
      const result = runSimulation(
        world,
        { slot: { ...characters.slot, rules: [followClicked] } },
        1,
        [makeInput({ clicks: [recordedId] })],
      );
      expect(result.stages["stage-1"].variableValues.cameraFollow).to.equal(recordedId);
    });

    it("stores the matched copy's id when a rule puts itself into a variable", () => {
      const followMe = makeRule({
        ...dropOnClick,
        id: "follow-me",
        actions: [
          {
            type: "stageVariable",
            stageVariable: "cameraFollow",
            operation: "set",
            value: { constant: recordedId },
          },
        ],
      });
      const result = runSimulation(world, { slot: { ...characters.slot, rules: [followMe] } }, 1, [
        makeInput({ clicks: ["actor:slot-c"] }),
      ]);
      expect(result.stages["stage-1"].variableValues.cameraFollow).to.equal("actor:slot-c");
    });
  });

  describe("a camera-follows-me rule on a game with a player on each level", () => {
    // Recorded on Level 1's player, so the action holds that player's id.
    const followMe = makeRule({
      id: "follow-me",
      mainActorId: "actor:p1",
      actors: { "actor:p1": makeActor({ id: "actor:p1", characterId: "player" }) },
      actions: [
        {
          type: "stageVariable",
          stageVariable: "cameraFollow",
          operation: "set",
          value: { constant: "actor:p1" },
        },
      ],
    });
    const characters = { player: makeCharacter({ id: "player", rules: [followMe] }) };
    const level1 = makeStage({
      id: "stage-1",
      actors: {
        "actor:p1": makeActor({ id: "actor:p1", characterId: "player", position: { x: 2, y: 3 } }),
      },
    });
    const level2 = makeStage({
      id: "stage-2",
      actors: {
        "actor:p2": makeActor({ id: "actor:p2", characterId: "player", position: { x: 4, y: 2 } }),
      },
    });
    const onLevel = (stage: typeof level1) => {
      const world = makeWorld({ stage });
      world.stages = { [level1.id]: level1, [level2.id]: level2 };
      return world;
    };

    it("follows Level 1's player on Level 1", () => {
      const result = runSimulation(onLevel(level1), characters, 1);
      expect(result.stages[level1.id].variableValues.cameraFollow).to.equal("actor:p1");
    });

    it("follows Level 2's player on Level 2, not the one the rule was recorded on", () => {
      const result = runSimulation(onLevel(level2), characters, 1);
      expect(result.stages[level2.id].variableValues.cameraFollow).to.equal("actor:p2");
      // Each level has its own: the rule on Level 2 leaves Level 1's alone.
      expect(result.stages[level1.id].variableValues.cameraFollow).to.equal("");
    });

    it("points this level's camera for a rule from when Camera Follow was a World variable", () => {
      const oldRule = makeRule({
        ...followMe,
        actions: [
          {
            type: "global",
            global: "cameraFollow",
            operation: "set",
            value: { constant: "actor:p1" },
          },
        ],
      });
      const result = runSimulation(
        onLevel(level2),
        { player: makeCharacter({ id: "player", rules: [oldRule] }) },
        1,
      );
      expect(result.stages[level2.id].variableValues.cameraFollow).to.equal("actor:p2");
      expect(result.globals.cameraFollow).to.equal(undefined);
    });
  });

  describe("Camera Follow when the game changes level", () => {
    // A key switches to Level 2. Each level's camera follows its own player,
    // and no rule says anything about the camera.
    const goToLevel2 = makeRule({
      id: "go-to-level-2",
      mainActorId: "actor:p1",
      actors: { "actor:p1": makeActor({ id: "actor:p1", characterId: "player" }) },
      actions: [
        {
          type: "global",
          global: "selectedStageId",
          operation: "set",
          value: { constant: "stage-2" },
        },
      ],
    });
    const characters = { player: makeCharacter({ id: "player", rules: [goToLevel2] }) };

    it("follows the new level's own actor", () => {
      const level1 = makeStage({
        id: "stage-1",
        actors: {
          "actor:p1": makeActor({
            id: "actor:p1",
            characterId: "player",
            position: { x: 2, y: 3 },
          }),
        },
        variableValues: { cameraFollow: "actor:p1" },
      });
      const level2 = makeStage({
        id: "stage-2",
        actors: {
          "actor:p2": makeActor({
            id: "actor:p2",
            characterId: "player",
            position: { x: 4, y: 2 },
          }),
        },
        variableValues: { cameraFollow: "actor:p2" },
      });
      const world = makeWorld({ stage: level1 });
      world.stages = { [level1.id]: level1, [level2.id]: level2 };

      const result = runSimulation(world, characters, 1);
      const current = getCurrentStageForWorld(result)!;
      expect(current.id).to.equal("stage-2");
      expect(getStageCameraFollow(current)).to.equal("actor:p2");
    });
  });

  describe("comparing actors from different places", () => {
    // Bunny's "target" variable holds a stage actor id, as it would after
    // "Put Clicked Actor into target". The rule was recorded on bunny-rec but
    // matches bunny-2 here, so its rule actor id isn't bunny-2's stage id.
    const recordedId = "actor:bunny-rec";
    const hopWhenTargetClicked = makeRule({
      id: "hop-when-target-clicked",
      mainActorId: recordedId,
      actors: { [recordedId]: makeActor({ id: recordedId, characterId: "bunny" }) },
      conditions: [
        {
          key: "clicked-target",
          enabled: true,
          left: { globalId: "click" },
          comparator: "=",
          right: { actorId: recordedId, variableId: "target" },
        },
      ],
      actions: [{ type: "appearance", actorId: recordedId, value: { constant: "hopped" } }],
    });
    const characters = {
      bunny: makeCharacter({
        id: "bunny",
        rules: [hopWhenTargetClicked],
        variables: { target: { id: "target", name: "target", defaultValue: "" } },
      }),
    };
    const world = makeWorld({
      stage: makeStage({
        id: "stage-1",
        actors: {
          "actor:bunny-2": makeActor({
            id: "actor:bunny-2",
            characterId: "bunny",
            position: { x: 2, y: 5 },
            variableValues: { target: "actor:bunny-2" },
          }),
        },
      }),
    });

    it("matches an actor id stored in a variable when another actor was clicked first", () => {
      const result = runSimulation(world, characters, 1, [
        makeInput({ clicks: ["actor:elsewhere", "actor:bunny-2"] }),
      ]);
      expect(result.stages["stage-1"].actors["actor:bunny-2"].appearance).to.equal("hopped");
    });

    it("gives the rule's actions the clicked actor its condition matched", () => {
      // A bunny that wasn't clicked itself, watching another actor.
      const rememberTarget = makeRule({
        ...hopWhenTargetClicked,
        id: "remember-target",
        actions: [
          {
            type: "variable",
            actorId: recordedId,
            variable: "seen",
            operation: "set",
            value: { globalId: "click" },
          },
        ],
      });
      const bunny = {
        ...characters.bunny,
        rules: [rememberTarget],
        variables: {
          ...characters.bunny.variables,
          seen: { id: "seen", name: "seen", defaultValue: "" },
        },
      };
      const watcher = makeActor({
        id: "actor:watcher",
        characterId: "bunny",
        position: { x: 4, y: 5 },
        variableValues: { target: "actor:carrot" },
      });
      const watching = makeWorld({
        stage: makeStage({ id: "stage-1", actors: { [watcher.id]: watcher } }),
      });
      const result = runSimulation(watching, { bunny }, 1, [
        makeInput({ clicks: ["actor:elsewhere", "actor:carrot"] }),
      ]);
      expect(result.stages["stage-1"].actors[watcher.id].variableValues.seen).to.equal(
        "actor:carrot",
      );
      const details = result.evaluatedRuleDetails[watcher.id]["remember-target"];
      expect(details.conditions[0]).to.include({
        passed: true,
        leftValue: "actor:carrot",
        rightValue: "actor:carrot",
      });
      expect(result.globals.click.value).to.equal("actor:elsewhere");
    });

    it("matches Clicked Actor against an actor id stored in a variable", () => {
      const result = runSimulation(world, characters, 1, [
        makeInput({ clicks: ["actor:bunny-2"] }),
      ]);
      expect(result.stages["stage-1"].actors["actor:bunny-2"].appearance).to.equal("hopped");
    });
  });

  describe("actors sharing a square", () => {
    // "Fall down", with the actor's own square and the one below set to
    // "don't care" so two stacked actors can still fall.
    const fall = makeRule({
      id: "fall",
      mainActorId: "rule-actor",
      actors: { "rule-actor": makeActor({ id: "rule-actor", characterId: "rock" }) },
      extent: makeExtent({ ymin: -1, ignored: { "0,0": true, "0,-1": true } }),
      actions: [{ type: "move", actorId: "rule-actor", offset: { x: 0, y: -1 } }],
    });
    const characters = {
      rock: makeCharacter({
        id: "rock",
        rules: [makeEventGroup({ id: "idle", event: "idle", rules: [fall] })],
      }),
    };
    const world = makeWorld({
      stage: makeStage({
        id: "stage-1",
        actors: {
          a: makeActor({ id: "a", characterId: "rock", position: { x: 1, y: 5 } }),
          b: makeActor({ id: "b", characterId: "rock", position: { x: 1, y: 5 } }),
        },
      }),
    });

    it("runs each actor's rule on that actor, not on the one it's stacked with", () => {
      const result = runSimulation(world, characters, 1);
      expect(result.stages["stage-1"].actors.a.position).to.deep.equal({ x: 1, y: 4 });
      expect(result.stages["stage-1"].actors.b.position).to.deep.equal({ x: 1, y: 4 });
    });

    it("matches the other rule actor to the other stacked actor, not to itself again", () => {
      // The rule shows two rocks on the square, with the main one listed last.
      const fallFromPile = makeRule({
        id: "fall-from-pile",
        mainActorId: "main",
        actors: {
          other: makeActor({ id: "other", characterId: "rock" }),
          main: makeActor({ id: "main", characterId: "rock" }),
        },
        extent: makeExtent({ ymin: -1, ignored: { "0,-1": true } }),
        actions: [{ type: "move", actorId: "main", offset: { x: 0, y: -1 } }],
      });
      const pileCharacters = {
        rock: makeCharacter({
          id: "rock",
          rules: [makeEventGroup({ id: "idle", event: "idle", rules: [fallFromPile] })],
        }),
      };
      // a goes first and falls off the pile; b is then alone, which the rule
      // doesn't show, so it stays.
      const result = runSimulation(world, pileCharacters, 1);
      expect(result.stages["stage-1"].actors.a.position).to.deep.equal({ x: 1, y: 4 });
      expect(result.stages["stage-1"].actors.b.position).to.deep.equal({ x: 1, y: 5 });
    });
  });

  describe("rewinding", () => {
    // A rule on level 1 that moves its actor and switches to level 2, like
    // reaching the goal and winning.
    const rule = makeRule({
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
    });
    const characters = {
      "char-1": makeCharacter({
        id: "char-1",
        rules: [makeEventGroup({ id: "idle", event: "idle", rules: [rule] })],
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
    const world: World = {
      ...makeWorld({ stage: level1 }),
      stages: { "level-1": level1, "level-2": level2 },
    };

    it("puts back the level a rule switched away from", () => {
      const played = runSimulation(world, characters, 1);
      expect(played.globals.selectedStageId.value).to.equal("level-2");
      expect(played.stages["level-1"].actors.a1.position).to.deep.equal({ x: 2, y: 1 });

      const rewound = WorldOperator(played, characters).untick() as World;
      expect(rewound.globals.selectedStageId.value).to.equal("level-1");
      expect(rewound.stages["level-1"].actors).to.deep.equal(level1.actors);
      expect(rewound.stages["level-2"].actors).to.deep.equal(level2.actors);
    });

    it("rewinds to the start across a level switch", () => {
      const played = runSimulation(world, characters, 1);
      const rewound = rewindWorldToStart(played, characters);
      expect(rewound.history).to.have.length(0);
      expect(rewound.stages).to.deep.equal(world.stages);
    });

    it("rewinds to the start after a teleport to another level", () => {
      // Stepping onto the door sends the hero to (3, 3) on level 2.
      const teleport = makeRule({
        id: "use-door",
        mainActorId: "rule-hero",
        actors: {
          "rule-hero": makeActor({ id: "rule-hero", characterId: "hero" }),
          "rule-door": makeActor({
            id: "rule-door",
            characterId: "door",
            position: { x: 1, y: 0 },
          }),
        },
        extent: makeExtent({ xmax: 1 }),
        actions: [{ type: "teleport", actorId: "rule-hero", doorActorId: "rule-door" }],
      });
      const doorCharacters = {
        hero: makeCharacter({
          id: "hero",
          rules: [makeEventGroup({ id: "idle", event: "idle", rules: [teleport] })],
        }),
        door: makeCharacter({ id: "door", kind: "door" }),
      };
      const start = makeStage({
        id: "level-1",
        actors: {
          hero: makeActor({ id: "hero", characterId: "hero", position: { x: 1, y: 1 } }),
          door: makeActor({
            id: "door",
            characterId: "door",
            position: { x: 2, y: 1 },
            variableValues: {
              [DOOR_VARIABLE_IDS.destinationX]: "3",
              [DOOR_VARIABLE_IDS.destinationY]: "3",
              [DOOR_VARIABLE_IDS.destinationStage]: "level-2",
            },
          }),
        },
      });
      const doorWorld: World = {
        ...makeWorld({ stage: start }),
        stages: { "level-1": start, "level-2": level2 },
      };

      const played = runSimulation(doorWorld, doorCharacters, 1);
      expect(played.stages["level-1"].actors.hero).to.equal(undefined);
      expect(played.stages["level-2"].actors.hero.position).to.deep.equal({ x: 3, y: 3 });

      const rewound = rewindWorldToStart(played, doorCharacters);
      expect(rewound.stages).to.deep.equal(doorWorld.stages);
    });
  });

  describe("going through a door with a level change", () => {
    // Recorded on a door to level 2: teleport, then go to the door's level.
    // Every door is the same character, so the rule runs on any of them.
    const useDoor = makeRule({
      id: "use-door",
      mainActorId: "rule-hero",
      actors: {
        "rule-hero": makeActor({ id: "rule-hero", characterId: "hero" }),
        "rule-door": makeActor({ id: "rule-door", characterId: "door", position: { x: 1, y: 0 } }),
      },
      extent: makeExtent({ xmax: 1 }),
      actions: [
        { type: "teleport", actorId: "rule-hero", doorActorId: "rule-door" },
        {
          type: "global",
          global: "selectedStageId",
          operation: "set",
          value: { actorId: "rule-door", variableId: DOOR_VARIABLE_IDS.destinationStage },
        },
      ],
    });
    const characters = {
      hero: makeCharacter({
        id: "hero",
        rules: [makeEventGroup({ id: "idle", event: "idle", rules: [useDoor] })],
      }),
      door: makeCharacter({ id: "door", kind: "door" }),
    };

    function playThroughDoorTo(
      destStage: string,
      camera: {
        level1?: string;
        level2?: string;
        level2Actors?: World["stages"][""]["actors"];
      } = {},
    ) {
      const start = makeStage({
        id: "level-1",
        variableValues: { cameraFollow: camera.level1 ?? "" },
        actors: {
          hero: makeActor({ id: "hero", characterId: "hero", position: { x: 1, y: 1 } }),
          door: makeActor({
            id: "door",
            characterId: "door",
            position: { x: 2, y: 1 },
            variableValues: {
              [DOOR_VARIABLE_IDS.destinationX]: "4",
              [DOOR_VARIABLE_IDS.destinationY]: "4",
              [DOOR_VARIABLE_IDS.destinationStage]: destStage,
            },
          }),
        },
      });
      const world: World = {
        ...makeWorld({ stage: start }),
        stages: {
          "level-1": start,
          "level-2": makeStage({
            id: "level-2",
            actors: camera.level2Actors ?? {},
            variableValues: { cameraFollow: camera.level2 ?? "" },
          }),
          "level-3": makeStage({ id: "level-3", actors: {} }),
        },
      };
      return runSimulation(world, characters, 1);
    }

    it("takes the camera through the door with the actor it follows", () => {
      const played = playThroughDoorTo("level-2", { level1: "hero" });
      expect(played.stages["level-2"].variableValues.cameraFollow).to.equal("hero");

      // Going back undoes it.
      const rewound = rewindWorldToStart(played, characters);
      expect(rewound.stages["level-2"].variableValues.cameraFollow).to.equal("");
    });

    it("also replaces a Camera Follow that names an actor the level doesn't have", () => {
      const played = playThroughDoorTo("level-2", { level1: "hero", level2: "actor:gone" });
      expect(played.stages["level-2"].variableValues.cameraFollow).to.equal("hero");
    });

    it("switches the other level's camera to the arriving actor, even from one of its own", () => {
      const played = playThroughDoorTo("level-2", {
        level1: "hero",
        level2: "guard",
        level2Actors: {
          guard: makeActor({ id: "guard", characterId: "door", position: { x: 1, y: 1 } }),
        },
      });
      expect(played.stages["level-2"].variableValues.cameraFollow).to.equal("hero");

      // Going back puts the other level's camera back on its own actor.
      const rewound = rewindWorldToStart(played, characters);
      expect(rewound.stages["level-2"].variableValues.cameraFollow).to.equal("guard");
      const stepped = WorldOperator(played, characters).untick() as World;
      expect(stepped.stages["level-2"].variableValues.cameraFollow).to.equal("guard");
      expect(stepped.stages["level-1"].actors.hero).to.exist;
    });

    it("leaves the other level's camera alone for an actor the camera doesn't follow", () => {
      const played = playThroughDoorTo("level-2", { level1: "" });
      expect(played.stages["level-2"].variableValues.cameraFollow).to.equal("");
    });

    it("goes to the level of the door the hero went through", () => {
      const played = playThroughDoorTo("level-3");
      expect(played.globals.selectedStageId.value).to.equal("level-3");
      expect(played.stages["level-3"].actors.hero.position).to.deep.equal({ x: 4, y: 4 });
    });

    it("stays on this level for a door that doesn't leave it", () => {
      for (const dest of ["", "level-1"]) {
        const played = playThroughDoorTo(dest);
        expect(played.globals.selectedStageId.value).to.equal("level-1");
        expect(played.stages["level-1"].actors.hero.position).to.deep.equal({ x: 4, y: 4 });
      }
    });

    it("stays on this level for a door to a level that was deleted", () => {
      const played = playThroughDoorTo("level-gone");
      expect(played.globals.selectedStageId.value).to.equal("level-1");
      expect(played.stages["level-1"].actors.hero).to.exist;
    });
  });
});
