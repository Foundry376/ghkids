import { expect } from "chai";
import { EditorState } from "../../types";
import { recordInputForGameState } from "../actions/stage-actions";
import { selectStageId, updateTutorialState } from "../actions/ui-actions";
import { setStageVariableValue } from "../actions/world-actions";
import { SELECT_TOOL_ID } from "../constants/action-types";
import { TOOLS, WORLDS } from "../constants/constants";
import rootReducer from "../reducers";
import initialState from "../reducers/initial-state";
import { hasSavedContentChanged } from "./saved-content";

describe("hasSavedContentChanged", () => {
  const stageId = Object.keys(initialState.world.stages)[0];

  const reduce = (state: EditorState, action: Parameters<typeof rootReducer>[1]) =>
    rootReducer(state, action);

  it("ignores actions that only change what the editor shows", () => {
    const next = reduce(initialState, { type: SELECT_TOOL_ID, toolId: TOOLS.STAMP });
    expect(next.ui.selectedToolId).to.equal(TOOLS.STAMP);
    // The world reducer still hands back a new world object.
    expect(next.world).to.not.equal(initialState.world);
    expect(hasSavedContentChanged(initialState, next)).to.equal(false);
  });

  it("ignores keys held down while the game is stopped", () => {
    const next = reduce(
      initialState,
      recordInputForGameState(WORLDS.ROOT, { keys: { ArrowLeft: true } }),
    );
    expect(next.world.input.keys).to.deep.equal({ ArrowLeft: true });
    expect(hasSavedContentChanged(initialState, next)).to.equal(false);
  });

  it("notices a change to a stage", () => {
    const next = reduce(initialState, setStageVariableValue(WORLDS.ROOT, stageId, "height", "9"));
    expect(hasSavedContentChanged(initialState, next)).to.equal(true);
  });

  it("notices a change to the world's globals", () => {
    const next = reduce(initialState, selectStageId(WORLDS.ROOT, "stage:other"));
    expect(hasSavedContentChanged(initialState, next)).to.equal(true);
  });

  it("notices progress through a lesson's steps", () => {
    const next = reduce(initialState, updateTutorialState({ stepIndex: 1 }));
    expect(next.ui.tutorial.stepIndex).to.equal(1);
    expect(hasSavedContentChanged(initialState, next)).to.equal(true);
  });

  it("ignores a lesson being opened from its link, until a step is taken", () => {
    // What the tutorial container does when /editor/<id>?lesson=<slug> opens.
    const opened = reduce(
      initialState,
      updateTutorialState({ stepSet: "record-a-rule", stepIndex: 0 }),
    );
    expect(opened.ui.tutorial.stepSet).to.equal("record-a-rule");
    expect(hasSavedContentChanged(initialState, opened)).to.equal(false);

    const stepped = reduce(opened, updateTutorialState({ stepIndex: 1 }));
    expect(stepped.ui.tutorial).to.deep.equal({ stepSet: "record-a-rule", stepIndex: 1 });
    expect(hasSavedContentChanged(opened, stepped)).to.equal(true);
  });

  it("notices a lesson being finished or switched", () => {
    const inLesson = reduce(
      initialState,
      updateTutorialState({ stepSet: "record-a-rule", stepIndex: 3 }),
    );
    const finished = reduce(inLesson, updateTutorialState({ stepSet: undefined, stepIndex: 3 }));
    expect(hasSavedContentChanged(inLesson, finished)).to.equal(true);
  });

  it("notices a change to the characters", () => {
    const next = { ...initialState, characters: { ...initialState.characters } };
    expect(hasSavedContentChanged(initialState, next)).to.equal(true);
  });
});
