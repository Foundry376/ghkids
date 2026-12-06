import { expect } from "chai";
import { Dispatch } from "redux";
import { EditorState, Rule, RuleTreeEventItem } from "../../types";
import { Actions } from "../actions";
import { createCharacter } from "../actions/characters-actions";
import { cancelRecording, finishRecording } from "../actions/recording-actions";
import { advanceGameState } from "../actions/stage-actions";
import {
  cancelPainting,
  paintCharacterAppearance,
  paintNewCharacter,
  select,
  selectRule,
  selectStageId,
} from "../actions/ui-actions";
import { upsertGlobal } from "../actions/world-actions";
import * as Types from "../constants/action-types";
import { findRule } from "../utils/stage-helpers";
import { WORLDS } from "../constants/constants";
import {
  makeActor,
  makeCharacter,
  makeEventGroup,
  makeRule,
  makeStage,
  makeWorld,
} from "../utils/__tests__/test-fixtures";
import rootReducer from "./index";
import initialState from "./initial-state";

const robot = makeActor({ id: "robot", characterId: "bot", position: { x: 1, y: 1 } });
const rock = makeActor({ id: "rock", characterId: "rock", position: { x: 2, y: 1 } });
const level1 = makeStage({ id: "level1", actors: { robot, rock } });
const level2 = makeStage({ id: "level2", actors: {} });

// "Go to Level 2" when nothing else is happening.
const goToLevel2 = makeEventGroup({
  id: "idle",
  event: "idle",
  rules: [
    makeRule({
      id: "go",
      mainActorId: "robot",
      actors: { robot: makeActor({ id: "robot", characterId: "bot" }) },
      actions: [
        {
          type: "global",
          global: "selectedStageId",
          operation: "set",
          value: { constant: "level2" },
        },
      ],
    }),
  ],
});

function makeState(stage2 = level2): EditorState {
  const world = makeWorld({ stage: level1 });
  return {
    ...initialState,
    world: { ...world, stages: { level1, level2: stage2 } },
    characters: {
      bot: makeCharacter({ id: "bot", rules: [goToLevel2] }),
      rock: makeCharacter({ id: "rock" }),
    },
    characterZOrder: ["bot", "rock"],
  };
}

const selectOn = (stageId: string, actorIds: string[], worldId: string = WORLDS.ROOT) =>
  select("bot", { worldId, stageId, actorIds });

describe("selection when the level changes", () => {
  it("deselects actors left behind when you pick another level", () => {
    let state = rootReducer(makeState(), selectOn("level1", ["robot"]));
    state = rootReducer(state, selectStageId(WORLDS.ROOT, "level2"));
    expect(state.ui.selectedActors).to.equal(null);
    expect(state.ui.selectedCharacterId).to.equal("bot");
  });

  it("deselects actors left behind when Current Level is set in the Variables panel", () => {
    let state = rootReducer(makeState(), selectOn("level1", ["robot"]));
    state = rootReducer(state, upsertGlobal(WORLDS.ROOT, "selectedStageId", { value: "level2" }));
    expect(state.ui.selectedActors).to.equal(null);
  });

  it("deselects actors left behind when a rule sets Current Level", () => {
    let state = rootReducer(makeState(), selectOn("level1", ["rock"]));
    state = rootReducer(state, advanceGameState(WORLDS.ROOT));
    expect(state.world.globals.selectedStageId.value).to.equal("level2");
    expect(state.ui.selectedActors).to.equal(null);
  });

  it("keeps an actor selected when it went to the new level too", () => {
    // The robot went through a door: it has the same id on Level 2.
    const withRobot = { ...level2, actors: { robot: { ...robot, position: { x: 5, y: 5 } } } };
    let state = rootReducer(makeState(withRobot), selectOn("level1", ["rock", "robot"]));
    state = rootReducer(state, advanceGameState(WORLDS.ROOT));
    expect(state.ui.selectedActors).to.deep.equal({
      worldId: WORLDS.ROOT,
      stageId: "level2",
      actorIds: ["robot"],
    });
  });

  it("keeps the selection while the level stays the same", () => {
    let state = rootReducer(makeState(), selectOn("level1", ["robot"]));
    const selection = state.ui.selectedActors;
    state = rootReducer(state, selectStageId(WORLDS.ROOT, "level1"));
    expect(state.ui.selectedActors).to.equal(selection);
  });

  it("leaves selections in a rule's before and after pictures alone", () => {
    let state = rootReducer(makeState(), selectOn("level1", ["robot"], WORLDS.AFTER));
    state = rootReducer(state, selectStageId(WORLDS.ROOT, "level2"));
    expect(state.ui.selectedActors?.worldId).to.equal(WORLDS.AFTER);
  });
});

type Thunk = (dispatch: Dispatch<Actions>, getState: () => EditorState) => void;

/** Applies a plain action, or runs a thunk, against the reducers like the store does. */
function run(state: EditorState, action: Actions | Thunk): EditorState {
  let next = state;
  const dispatch: Dispatch<Actions> = (a) => {
    next = rootReducer(next, a);
    return a;
  };
  if (typeof action === "function") {
    action(dispatch, () => next);
  } else {
    dispatch(action);
  }
  return next;
}

describe("creating a character with Library +", () => {
  it("selects the new character, so the Appearances panel shows it", () => {
    let state = run(makeState(), select("rock", null));
    state = run(state, createCharacter("new"));
    state = run(state, paintNewCharacter("new"));
    expect(state.ui.selectedCharacterId).to.equal("new");
    expect(state.ui.paint.characterId).to.equal("new");
    expect(state.ui.paint.appearanceId).to.equal("idle");
  });

  it("removes the new character again on Cancel, and selects what was selected before", () => {
    let state = run(makeState(), selectOn("level1", ["robot"]));
    const selectionBefore = state.ui.selectedActors;
    state = run(state, createCharacter("new"));
    state = run(state, paintNewCharacter("new"));
    state = run(state, cancelPainting());
    expect(state.characters.new).to.equal(undefined);
    expect(state.ui.paint.characterId).to.equal(null);
    expect(state.ui.selectedCharacterId).to.equal("bot");
    expect(state.ui.selectedActors).to.deep.equal(selectionBefore);
  });

  it("leaves nothing selected after Cancel if nothing was selected before", () => {
    let state = run(makeState(), createCharacter("new"));
    state = run(state, paintNewCharacter("new"));
    state = run(state, cancelPainting());
    expect(state.ui.selectedCharacterId).to.equal(null);
  });

  it("keeps the character on Cancel once a drawing of it was saved", () => {
    let state = run(makeState(), createCharacter("new"));
    state = run(state, paintNewCharacter("new"));
    // Duplicate as New Appearance saves the drawing and opens the copy.
    state = run(state, paintCharacterAppearance("new", "copy"));
    state = run(state, cancelPainting());
    expect(state.characters.new).to.not.equal(undefined);
  });

  it("keeps an existing character on Cancel", () => {
    let state = run(makeState(), paintCharacterAppearance("rock", "idle"));
    state = run(state, cancelPainting());
    expect(state.characters.rock).to.not.equal(undefined);
  });
});

describe("selection after recording a rule", () => {
  // Record a rule for the robot, then click the rock in the after picture -
  // which shows the rock's rules while recording.
  function recordRobotRuleAndClickRock() {
    let state = rootReducer(makeState(), {
      type: Types.SETUP_RECORDING_FOR_ACTOR,
      characterId: "bot",
      actor: robot,
    });
    state = rootReducer(
      state,
      select("rock", { worldId: WORLDS.AFTER, stageId: "level1", actorIds: ["rock"] }),
    );
    expect(state.ui.selectedCharacterId).to.equal("rock");
    return state;
  }

  it("shows the rule's character with the new rule selected after Done", () => {
    const state = rootReducer(recordRobotRuleAndClickRock(), finishRecording());
    const idle = state.characters.bot.rules[0] as RuleTreeEventItem;
    const newRule = idle.rules[0] as Rule;
    expect(newRule.name).to.equal("Untitled Rule");
    expect(state.ui.selectedCharacterId).to.equal("bot");
    expect(state.ui.selectedRuleId).to.equal(newRule.id);
    expect(state.ui.selectedActors).to.equal(null);
  });

  it("shows the rule's character after Cancel", () => {
    const state = rootReducer(recordRobotRuleAndClickRock(), cancelRecording());
    expect(state.ui.selectedCharacterId).to.equal("bot");
    expect(state.ui.selectedRuleId).to.equal(null);
  });

  it("highlights no rule when Done can't add one", () => {
    let state = rootReducer(recordRobotRuleAndClickRock(), selectRule("go"));
    // Nothing can be recorded without the main actor in the before picture,
    // so the characters reducer bails.
    const { beforeWorld } = state.recording;
    const stage = { ...beforeWorld.stages.level1, actors: { rock } };
    state = {
      ...state,
      recording: { ...state.recording, beforeWorld: { ...beforeWorld, stages: { level1: stage } } },
    };
    const rulesBefore = state.characters.bot.rules;
    state = rootReducer(state, finishRecording());
    expect(state.characters.bot.rules).to.equal(rulesBefore);
    expect(state.ui.selectedCharacterId).to.equal("bot");
    expect(findRule(state.characters.bot, state.ui.selectedRuleId!)[0]).to.equal(null);
  });

  it("leaves the selection alone when the recorded character is gone", () => {
    let state = recordRobotRuleAndClickRock();
    state = { ...state, recording: { ...state.recording, characterId: "ghost" } };
    state = rootReducer(state, finishRecording());
    expect(state.ui.selectedCharacterId).to.equal("rock");
    expect(state.ui.selectedRuleId).to.equal(null);
  });

  it("keeps the edited rule selected after editing it", () => {
    const rule = goToLevel2.rules[0] as Rule;
    let state = rootReducer(makeState(), {
      type: Types.EDIT_RULE_RECORDING,
      characterId: "bot",
      rule,
    });
    state = rootReducer(
      state,
      select("rock", { worldId: WORLDS.AFTER, stageId: "level1", actorIds: ["rock"] }),
    );
    state = rootReducer(state, finishRecording());
    expect(state.ui.selectedCharacterId).to.equal("bot");
    expect(state.ui.selectedRuleId).to.equal("go");
  });
});
