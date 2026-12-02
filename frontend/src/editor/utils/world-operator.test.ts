import { expect } from "chai";
import { World } from "../../types";
import {
  makeActor,
  makeCharacter,
  makeEventGroup,
  makeRule,
  makeStage,
  makeWorld,
  runScenario,
  runSimulation,
} from "./__tests__/test-fixtures";
import { getCurrentStageForWorld } from "./selectors";
import WorldOperator from "./world-operator";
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
});
