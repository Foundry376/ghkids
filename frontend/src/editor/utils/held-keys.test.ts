import { expect } from "chai";
import { createStore, Dispatch, Store } from "redux";

import { Characters, EditorState, RuleTreeEventItem, RuleTreeFlowItemFirst } from "../../types";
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
import {
  heldKeysAsInput,
  holdKeys,
  isKeyHeld,
  KeySource,
  releaseKeys,
  releaseSource,
} from "./held-keys";

const CHARACTER_ID = "char-1";
const ACTOR_ID = "actor-1";
const STAGE_ID = "stage-1";
const RIGHT = "ArrowRight";

/** A world with one actor that moves right whenever the right arrow key is down. */
function makeEditorState(): EditorState {
  const rule = makeRule({
    id: "move-right",
    mainActorId: "rule-actor",
    actors: { "rule-actor": makeActor({ id: "rule-actor", characterId: CHARACTER_ID }) },
    actions: [{ type: "move", actorId: "rule-actor", delta: { x: 1, y: 0 } }],
  });
  const characters: Characters = {
    [CHARACTER_ID]: makeCharacter({
      id: CHARACTER_ID,
      name: "Spaceship",
      rules: [makeEventGroup({ id: "key-group", event: "key", code: RIGHT, rules: [rule] })],
    }),
  };
  const stage = makeStage({
    id: STAGE_ID,
    actors: {
      [ACTOR_ID]: makeActor({ id: ACTOR_ID, characterId: CHARACTER_ID, position: { x: 2, y: 3 } }),
    },
  });
  return Object.assign({}, InitialState, {
    characters,
    characterZOrder: [CHARACTER_ID],
    world: makeWorld({ stage }),
  });
}

function makeEditorStateWithKeyTestPredicate(): EditorState {
  const state = makeEditorState();
  const character = state.characters[CHARACTER_ID];
  const movementRule = (character.rules[0] as RuleTreeEventItem).rules[0];
  const ruleActor = makeActor({ id: "rule-actor", characterId: CHARACTER_ID });
  const keyTest: RuleTreeFlowItemFirst = {
    type: "group-flow",
    id: "key-test",
    name: "Right arrow is pressed",
    behavior: "first",
    check: {
      id: "key-test-check",
      mainActorId: ruleActor.id,
      actors: { [ruleActor.id]: ruleActor },
      extent: { xmin: 0, xmax: 0, ymin: 0, ymax: 0, ignored: {} },
      conditions: [
        {
          key: "key-test-condition",
          enabled: true,
          left: { globalId: "keypress" },
          comparator: "=",
          right: { constant: RIGHT },
        },
      ],
    },
    rules: [movementRule],
  };

  return {
    ...state,
    characters: {
      ...state.characters,
      [CHARACTER_ID]: {
        ...character,
        rules: [makeEventGroup({ id: "idle-group", event: "idle", rules: [keyTest] })],
      },
    },
  };
}

function makeEditorStore(state: EditorState = makeEditorState()): Store<EditorState> {
  return createStore(rootReducer, state);
}

function xOf(store: Store<EditorState>) {
  return getActor(store.getState().world, ACTOR_ID)!.position.x;
}

// Stands in for the keyboard handler; tests that care about a second source
// (the on-screen touch keys) declare their own.
const KEYBOARD: KeySource = {};

/** What the key handler does on keydown: record the hold, then add it to the input. */
function pressKey(store: Store<EditorState>, key: string, source: KeySource = KEYBOARD) {
  holdKeys(source, [key]);
  store.dispatch(recordInputForGameState(WORLDS.ROOT, { keys: heldKeysAsInput() }));
}

/**
 * What the key handler does on keyup during playback: forget the hold, but
 * leave the frame's input alone so a tap that started this frame still counts.
 */
function releaseKey(key: string, source: KeySource = KEYBOARD) {
  releaseKeys(source, [key]);
}

/** One playback frame, the way stage-controls' timer runs it. */
function tick(store: Store<EditorState>, times = 1) {
  for (let i = 0; i < times; i++) {
    // Run the thunk by hand rather than pulling redux-thunk into the store.
    advancePlaybackGameState(WORLDS.ROOT)(store.dispatch as Dispatch<Actions>, store.getState);
  }
}

describe("held keys", () => {
  beforeEach(() => {
    releaseSource(KEYBOARD);
  });

  it("tracks which keys are down", () => {
    expect(isKeyHeld(RIGHT)).to.equal(false);
    expect(holdKeys(KEYBOARD, [RIGHT])).to.equal(true);
    expect(holdKeys(KEYBOARD, [RIGHT])).to.equal(false); // auto-repeat, nothing changed
    expect(isKeyHeld(RIGHT)).to.equal(true);
    expect(heldKeysAsInput()).to.deep.equal({ [RIGHT]: true });

    expect(releaseKeys(KEYBOARD, [RIGHT])).to.equal(true);
    expect(releaseKeys(KEYBOARD, [RIGHT])).to.equal(false);
    expect(heldKeysAsInput()).to.deep.equal({});
  });

  it("releases everything a source holds at once", () => {
    holdKeys(KEYBOARD, [RIGHT, "ArrowLeft"]);
    expect(releaseSource(KEYBOARD)).to.equal(true);
    expect(releaseSource(KEYBOARD)).to.equal(false);
    expect(heldKeysAsInput()).to.deep.equal({});
  });

  describe("with more than one source", () => {
    // The on-screen touch keys, or the handler of a second mounted stage.
    const TOUCH: KeySource = {};
    afterEach(() => {
      releaseSource(TOUCH);
    });

    it("keeps the key held until every source lets go", () => {
      holdKeys(KEYBOARD, [RIGHT]);
      holdKeys(TOUCH, [RIGHT]);

      // Letting go of the on-screen button must not cancel the physical key.
      releaseKeys(TOUCH, [RIGHT]);
      expect(isKeyHeld(RIGHT)).to.equal(true);
      expect(heldKeysAsInput()).to.deep.equal({ [RIGHT]: true });

      releaseKeys(KEYBOARD, [RIGHT]);
      expect(isKeyHeld(RIGHT)).to.equal(false);
    });

    it("only drops the unmounting source's holds", () => {
      holdKeys(KEYBOARD, [RIGHT]);
      holdKeys(TOUCH, [RIGHT, "ArrowUp"]);

      releaseSource(TOUCH);
      expect(heldKeysAsInput()).to.deep.equal({ [RIGHT]: true });
    });

    it("keeps motion going while a second source releases mid-hold", () => {
      const store = makeEditorStore();
      pressKey(store, RIGHT);
      pressKey(store, RIGHT, TOUCH);
      tick(store, 2);
      expect(xOf(store)).to.equal(4);

      releaseKey(RIGHT, TOUCH);
      tick(store, 2);
      expect(xOf(store)).to.equal(6);
    });
  });

  describe("during playback", () => {
    it("keeps firing the key's rules for as long as the key is held", () => {
      const store = makeEditorStore();
      pressKey(store, RIGHT);

      // The player holds the key down; the browser's auto-repeat keydowns are
      // ignored, so nothing but the ticks happen from here.
      const positions = [xOf(store)];
      for (let i = 0; i < 4; i++) {
        tick(store);
        positions.push(xOf(store));
      }
      expect(positions).to.deep.equal([2, 3, 4, 5, 6]);
    });

    it("keeps key-test predicates working while multiple keys are held", () => {
      const store = makeEditorStore(makeEditorStateWithKeyTestPredicate());
      tick(store);
      expect(xOf(store)).to.equal(2);

      holdKeys(KEYBOARD, [RIGHT, "ArrowUp"]);
      store.dispatch(recordInputForGameState(WORLDS.ROOT, { keys: heldKeysAsInput() }));

      tick(store, 3);

      expect(xOf(store)).to.equal(5);
      expect(store.getState().world.globals.keypress.value.split(",")).to.have.members([
        RIGHT,
        "ArrowUp",
      ]);
    });

    it("stops as soon as the key is released", () => {
      const store = makeEditorStore();
      pressKey(store, RIGHT);
      tick(store, 2);
      expect(xOf(store)).to.equal(4);

      releaseKey(RIGHT);
      tick(store, 3);
      expect(xOf(store)).to.equal(4);
    });

    it("fires once for a tap that ends before the next tick", () => {
      const store = makeEditorStore();
      pressKey(store, RIGHT);
      releaseKey(RIGHT); // keyup lands between two ticks

      tick(store, 3);
      expect(xOf(store)).to.equal(3);
    });

    it("still fires for a tap when another key is pressed before the tick", () => {
      const store = makeEditorStore();
      pressKey(store, RIGHT);
      releaseKey(RIGHT);
      pressKey(store, "ArrowUp");
      releaseKey("ArrowUp");

      tick(store);
      expect(xOf(store)).to.equal(3);
      expect(store.getState().world.globals.keypress.value.split(",")).to.have.members([
        RIGHT,
        "ArrowUp",
      ]);
    });

    it("moves while two keys are held at once", () => {
      const store = makeEditorStore();
      pressKey(store, RIGHT);
      pressKey(store, "ArrowUp");
      expect(heldKeysAsInput()).to.deep.equal({ [RIGHT]: true, ArrowUp: true });

      // Only the right-arrow rule exists, but both keys stay held across ticks.
      tick(store, 2);
      expect(xOf(store)).to.equal(4);
      expect(heldKeysAsInput()).to.deep.equal({ [RIGHT]: true, ArrowUp: true });

      releaseKey(RIGHT);
      tick(store, 2);
      expect(xOf(store)).to.equal(4);
      expect(heldKeysAsInput()).to.deep.equal({ ArrowUp: true });
    });
  });

  describe("when Play is pressed", () => {
    function play(store: Store<EditorState>) {
      store.dispatch(updatePlaybackState({ running: true, runningDirection: "forward" }));
    }

    it("forgets keys tapped while the game was stopped", () => {
      const store = makeEditorStore();
      pressKey(store, RIGHT); // e.g. nudging something while editing
      releaseKey(RIGHT);

      play(store);
      expect(store.getState().world.input).to.deep.equal({ keys: {}, clicks: {} });
      tick(store);
      expect(xOf(store)).to.equal(2);
    });

    it("still moves for a key held down as play starts", () => {
      const store = makeEditorStore();
      pressKey(store, RIGHT);

      play(store);
      tick(store);
      expect(xOf(store)).to.equal(3);
    });

    it("keeps a tap that arrives while already playing", () => {
      const store = makeEditorStore();
      play(store);
      pressKey(store, RIGHT);
      releaseKey(RIGHT);

      play(store); // e.g. changing the speed re-sends running: true
      tick(store);
      expect(xOf(store)).to.equal(3);
    });
  });
});
