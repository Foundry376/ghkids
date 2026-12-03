import { expect } from "chai";
import { applyMiddleware, createStore } from "redux";
import { EditorState } from "../../types";
import {
  advanceGameState,
  changeActors,
  recordInputForGameState,
  rewindAllGameState,
  stepBackGameState,
} from "../actions/stage-actions";
import { selectStageId, updatePlaybackState, updateTutorialState } from "../actions/ui-actions";
import { setStageVariableValue } from "../actions/world-actions";
import { SELECT_TOOL_ID } from "../constants/action-types";
import { TOOLS, WORLDS } from "../constants/constants";
import rootReducer from "../reducers";
import initialState from "../reducers/initial-state";
import { movementOnIdleScenario } from "./__tests__/scenarios/basic-scenarios";
import { hasSavedContentChanged, savedContentMiddleware } from "./saved-content";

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

  describe("playing the game", () => {
    // A game with one actor that moves right on every tick.
    const { world, characters } = movementOnIdleScenario();
    const opened = { ...initialState, world, characters } as EditorState;
    const actorSelection = {
      worldId: WORLDS.ROOT,
      stageId: Object.keys(world.stages)[0],
      actorIds: ["actor-1"],
    };

    const dispatchAll = (state: EditorState, actions: Parameters<typeof rootReducer>[1][]) =>
      actions.reduce((s, action) => {
        const next = reduce(s, action);
        expect(hasSavedContentChanged(s, next, action.type), action.type).to.equal(false);
        return next;
      }, state);

    it("ignores starting, ticking, stopping, stepping back and rewinding", () => {
      const played = dispatchAll(opened, [
        updatePlaybackState({ running: true }),
        advanceGameState(WORLDS.ROOT, { clearInput: true }),
        advanceGameState(WORLDS.ROOT, { clearInput: true }),
        advanceGameState(WORLDS.ROOT, { clearInput: true }),
        updatePlaybackState({ running: false }),
        stepBackGameState(WORLDS.ROOT),
        rewindAllGameState(WORLDS.ROOT),
      ]);
      // The game really did move and come back.
      expect(played.world.history).to.have.length(0);
      expect(played.world.stages).to.deep.equal(opened.world.stages);
      // Without the action, a tick looks like any other change to a stage.
      const ticked = reduce(opened, advanceGameState(WORLDS.ROOT));
      expect(ticked.world.history).to.have.length(1);
      expect(hasSavedContentChanged(opened, ticked)).to.equal(true);
    });

    it("ignores starting the game with keys held down", () => {
      const holding = reduce(
        opened,
        recordInputForGameState(WORLDS.ROOT, { keys: { ArrowLeft: true } }),
      );
      dispatchAll(holding, [updatePlaybackState({ running: true })]);
    });

    it("notices an edit made while the game is stopped partway through", () => {
      const midGame = dispatchAll(opened, [
        advanceGameState(WORLDS.ROOT),
        advanceGameState(WORLDS.ROOT),
      ]);
      const edited = reduce(midGame, changeActors(actorSelection, { position: { x: 0, y: 0 } }));
      expect(hasSavedContentChanged(midGame, edited, "UPSERT_ACTORS")).to.equal(true);
    });

    it("notices a change to the game's speed", () => {
      const action = updatePlaybackState({ speed: 250 });
      const next = reduce(opened, action);
      expect(next.ui.playback.speed).to.equal(250);
      expect(hasSavedContentChanged(opened, next, action.type)).to.equal(true);
    });

    describe("savedContentMiddleware", () => {
      const storeFor = (state: EditorState) => {
        let changes = 0;
        const store = createStore(
          rootReducer,
          state,
          applyMiddleware(savedContentMiddleware(() => changes++)),
        );
        return { store, changes: () => changes };
      };

      it("doesn't report a game that was only played", () => {
        const { store, changes } = storeFor(opened);
        store.dispatch(updatePlaybackState({ running: true }));
        store.dispatch(advanceGameState(WORLDS.ROOT, { clearInput: true }));
        store.dispatch(advanceGameState(WORLDS.ROOT, { clearInput: true }));
        store.dispatch(updatePlaybackState({ running: false }));
        store.dispatch(rewindAllGameState(WORLDS.ROOT));
        expect(store.getState().world.stages).to.deep.equal(opened.world.stages);
        expect(changes()).to.equal(0);
      });

      it("reports an edit, whether or not the game is played afterwards", () => {
        const { store, changes } = storeFor(opened);
        store.dispatch(changeActors(actorSelection, { position: { x: 0, y: 0 } }));
        expect(changes()).to.equal(1);
        store.dispatch(advanceGameState(WORLDS.ROOT));
        store.dispatch(rewindAllGameState(WORLDS.ROOT));
        expect(changes()).to.equal(1);
      });
    });
  });
});
