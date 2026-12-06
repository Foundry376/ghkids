import { expect } from "chai";
import { createStore, Dispatch, Store } from "redux";

import { Characters, EditorState } from "../../types";
import { Actions } from "../actions";
import { advancePlaybackGameState, recordInputForGameState } from "../actions/stage-actions";
import { updatePlaybackState } from "../actions/ui-actions";
import { WORLDS } from "../constants/constants";
import rootReducer from "../reducers";
import InitialState from "../reducers/initial-state";
import {
  getActor,
  makeActor,
  makeCharacter,
  makeEventGroup,
  makeRule,
  makeStage,
  makeWorld,
} from "./__tests__/test-fixtures";

const CHARACTER_ID = "char-1";
const ACTOR_ID = "actor-1";
const OTHER_ID = "actor-2";

/** A world with two actors that each move right when clicked. */
function makeEditorStore(): Store<EditorState> {
  const rule = makeRule({
    id: "move-right",
    mainActorId: "rule-actor",
    actors: { "rule-actor": makeActor({ id: "rule-actor", characterId: CHARACTER_ID }) },
    actions: [{ type: "move", actorId: "rule-actor", delta: { x: 1, y: 0 } }],
  });
  const characters: Characters = {
    [CHARACTER_ID]: makeCharacter({
      id: CHARACTER_ID,
      name: "Button",
      rules: [makeEventGroup({ id: "click-group", event: "click", rules: [rule] })],
    }),
  };
  const stage = makeStage({
    id: "stage-1",
    actors: {
      [ACTOR_ID]: makeActor({ id: ACTOR_ID, characterId: CHARACTER_ID, position: { x: 2, y: 3 } }),
      [OTHER_ID]: makeActor({ id: OTHER_ID, characterId: CHARACTER_ID, position: { x: 2, y: 6 } }),
    },
  });
  return createStore(
    rootReducer,
    Object.assign({}, InitialState, {
      characters,
      characterZOrder: [CHARACTER_ID],
      world: makeWorld({ stage }),
    }),
  );
}

/** What the stage does when an actor is clicked with the pointer tool while stopped. */
function clickActor(store: Store<EditorState>, actorId = ACTOR_ID) {
  store.dispatch(
    recordInputForGameState(WORLDS.ROOT, { clicks: { [actorId]: true }, replaceClicks: true }),
  );
}

/** The Step Forward button (and one playback frame). */
function step(store: Store<EditorState>) {
  advancePlaybackGameState(WORLDS.ROOT)(store.dispatch as Dispatch<Actions>, store.getState);
}

function xOf(store: Store<EditorState>, actorId = ACTOR_ID) {
  return getActor(store.getState().world, actorId)!.position.x;
}

describe("clicking an actor while the game is stopped", () => {
  it("fires its click rule on the next Step Forward, once", () => {
    const store = makeEditorStore();
    clickActor(store);

    step(store);
    expect(xOf(store)).to.equal(3);
    expect(store.getState().world.input.clicks).to.deep.equal({});

    step(store);
    expect(xOf(store)).to.equal(3);
  });

  it("fires once even if the actor was clicked twice before the step", () => {
    const store = makeEditorStore();
    clickActor(store);
    clickActor(store);

    step(store);
    step(store);
    expect(xOf(store)).to.equal(3);
  });

  it("only fires for the last actor clicked, after clicking around to select", () => {
    const store = makeEditorStore();
    clickActor(store, ACTOR_ID);
    clickActor(store, OTHER_ID);
    expect(store.getState().world.input.clicks).to.deep.equal({ [OTHER_ID]: true });

    step(store);
    expect(xOf(store, ACTOR_ID)).to.equal(2);
    expect(xOf(store, OTHER_ID)).to.equal(3);
  });

  it("is forgotten when Play is pressed, like a key tapped while stopped", () => {
    const store = makeEditorStore();
    clickActor(store); // e.g. just selecting the actor

    store.dispatch(updatePlaybackState({ running: true, runningDirection: "forward" }));
    step(store);
    expect(xOf(store)).to.equal(2);
  });

  it("still adds up clicks made while the game is playing", () => {
    const store = makeEditorStore();
    store.dispatch(updatePlaybackState({ running: true, runningDirection: "forward" }));
    store.dispatch(recordInputForGameState(WORLDS.ROOT, { clicks: { [ACTOR_ID]: true } }));
    store.dispatch(recordInputForGameState(WORLDS.ROOT, { clicks: { [OTHER_ID]: true } }));
    expect(store.getState().world.input.clicks).to.deep.equal({
      [ACTOR_ID]: true,
      [OTHER_ID]: true,
    });

    step(store);
    expect(xOf(store, ACTOR_ID)).to.equal(3);
    expect(xOf(store, OTHER_ID)).to.equal(3);
  });
});
