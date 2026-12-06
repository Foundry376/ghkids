import { expect } from "chai";
import { EditorState, Rule, RuleTreeEventItem } from "../../types";
import { finishRecording } from "../actions/recording-actions";
import { advanceGameState } from "../actions/stage-actions";
import { select, selectRule, selectStageId } from "../actions/ui-actions";
import { upsertGlobal } from "../actions/world-actions";
import * as Types from "../constants/action-types";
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

describe("selected rule after recording", () => {
  const idleRules = (state: EditorState) =>
    (state.characters.bot.rules[0] as RuleTreeEventItem).rules;

  it("selects the new rule so the Rules list can scroll it into view", () => {
    let state = rootReducer(makeState(), selectRule("go"));
    state = rootReducer(state, {
      type: Types.SETUP_RECORDING_FOR_ACTOR,
      characterId: "bot",
      actor: robot,
    });
    const done = finishRecording();
    state = rootReducer(state, done);
    expect(idleRules(state).map((r) => r.id)).to.deep.equal([done.newRuleId, "go"]);
    expect(state.ui.selectedRuleId).to.equal(done.newRuleId);
  });

  it("keeps the selection when an existing rule is re-recorded", () => {
    let state = rootReducer(makeState(), selectRule("go"));
    state = rootReducer(state, {
      type: Types.EDIT_RULE_RECORDING,
      characterId: "bot",
      rule: idleRules(state)[0] as Rule,
    });
    state = rootReducer(state, finishRecording());
    expect(idleRules(state).map((r) => r.id)).to.deep.equal(["go"]);
    expect(state.ui.selectedRuleId).to.equal("go");
  });

  it("keeps the selection when Done can't add a rule", () => {
    let state = rootReducer(makeState(), selectRule("go"));
    state = rootReducer(state, {
      type: Types.SETUP_RECORDING_FOR_ACTOR,
      characterId: "bot",
      actor: robot,
    });
    // The character being recorded is gone, so the characters reducer bails.
    state = { ...state, recording: { ...state.recording, characterId: "ghost" } };
    state = rootReducer(state, finishRecording());
    expect(idleRules(state).map((r) => r.id)).to.deep.equal(["go"]);
    expect(state.ui.selectedRuleId).to.equal("go");
  });
});
