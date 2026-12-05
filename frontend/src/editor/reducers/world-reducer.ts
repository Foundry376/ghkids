/* eslint no-param-reassign: 0 */
import u from "updeep";

import initialStateStage from "./initial-state-stage";
import stageCollectionReducer from "./stage-collection-reducer";

import { EditorState, World, WorldMinimal } from "../../types";
import { Actions } from "../actions";
import * as Types from "../constants/action-types";
import {
  BUILTIN_STAGE_VARIABLE_IDS,
  isBuiltinStageVariableId,
} from "../utils/builtin-stage-variables";
import { getCurrentStageForWorld } from "../utils/selectors";
import WorldOperator, { rewindWorldToStart } from "../utils/world-operator";

/**
 * Edits to the game itself. Each one starts a new "start of the game": the
 * history recorded by playing (and the snapshot of where the run started) is
 * dropped, so stepping back (and saving, which rewinds to the start) can't
 * undo the edit.
 */
const EDITS_THAT_CLEAR_HISTORY: string[] = [
  Types.UPSERT_ACTORS,
  Types.DELETE_ACTORS,
  Types.DELETE_CHARACTER,
  Types.ADJUST_FOR_APPEARANCE_ANCHOR_CHANGE,
  Types.UPSERT_GLOBAL,
  Types.DELETE_GLOBAL,
  Types.UPSERT_STAGE_VARIABLE,
  Types.DELETE_STAGE_VARIABLE,
  Types.SET_STAGE_VARIABLE_VALUE,
  Types.UPDATE_STAGE_SETTINGS,
  Types.CREATE_STAGE,
  Types.DELETE_STAGE_ID,
];

/**
 * Saving a drawing in the paint editor always reports the appearance's anchor,
 * but only a moved anchor shifts anything on the stage. An unmoved one isn't an
 * edit to the game, so it keeps the history and the start snapshot.
 */
function isUnmovedAnchor(action: Actions) {
  if (action.type !== Types.ADJUST_FOR_APPEARANCE_ANCHOR_CHANGE) {
    return false;
  }
  const { prevAnchor, nextAnchor } = action;
  return prevAnchor.x === nextAnchor.x && prevAnchor.y === nextAnchor.y;
}

export default function worldReducer(
  state: WorldMinimal,
  action: Actions,
  entireState: EditorState,
) {
  if ("worldId" in action && action.worldId && action.worldId !== state.id) {
    return state;
  }

  if (EDITS_THAT_CLEAR_HISTORY.includes(action.type) && !isUnmovedAnchor(action)) {
    // The edited layout is the new start, so the snapshot of where the last
    // run started goes too.
    const { startSnapshot: _previousStart, ...rest } = state as World;
    state = Object.assign({}, rest, { history: [] });
  }

  state = Object.assign({}, state, {
    stages: stageCollectionReducer(state.stages, action),
  });

  switch (action.type) {
    case Types.SELECT_STAGE_ID: {
      const switchLevel = { globals: { selectedStageId: { value: action.stageId } } };
      // Picking a level by hand isn't an edit, so the history and the start
      // snapshot stay. Going back to the start should stay on the level the
      // user picked, though, so the snapshot takes it too. A rule that
      // switches the level during a run doesn't come through here, so going
      // back to the start still undoes that.
      const { startSnapshot } = state as World;
      if (startSnapshot) {
        return u(
          { ...switchLevel, startSnapshot: u.constant(u(switchLevel, startSnapshot)) },
          state,
        );
      }
      return u(switchLevel, state);
    }
    case Types.UPDATE_WORLD_METADATA: {
      return u({ metadata: action.metadata }, state);
    }
    case Types.UPSERT_GLOBAL: {
      return u({ globals: { [action.globalId]: action.changes } }, state);
    }
    case Types.DELETE_GLOBAL: {
      return u({ globals: u.omit(action.globalId) }, state);
    }
    case Types.UPSERT_STAGE_VARIABLE: {
      const isCreating = !state.stageVariables[action.stageVariableId];
      const nextState = u(
        { stageVariables: { [action.stageVariableId]: action.changes } },
        state,
      ) as WorldMinimal;
      if (!isCreating) {
        return nextState;
      }
      // Maintain the invariant: every defined stage variable has a value on
      // every stage. Only user-created variables go through this path
      // (built-ins are added at world-init and migration time), so "0" is
      // the right seed.
      const stageUpdates: Record<string, { variableValues: { [id: string]: string } }> = {};
      for (const stageId of Object.keys(nextState.stages)) {
        stageUpdates[stageId] = { variableValues: { [action.stageVariableId]: "0" } };
      }
      return u({ stages: stageUpdates }, nextState);
    }
    case Types.DELETE_STAGE_VARIABLE: {
      // Built-in stage variables (wrapX, wrapY, ...) are part of the engine
      // contract and cannot be deleted.
      if (isBuiltinStageVariableId(action.stageVariableId)) {
        return state;
      }
      // Drop the definition and any per-stage overrides for the variable
      const stageUpdates: Record<string, { variableValues: unknown }> = {};
      for (const stageId of Object.keys(state.stages)) {
        stageUpdates[stageId] = { variableValues: u.omit(action.stageVariableId) };
      }
      return u(
        { stageVariables: u.omit(action.stageVariableId), stages: stageUpdates },
        state,
      );
    }
    case Types.SET_STAGE_VARIABLE_VALUE: {
      // Invariant: every defined stage variable has a value on every stage,
      // so an undefined value would break it. Treat it as a no-op; in
      // practice callers always pass a concrete string.
      if (action.value === undefined) return state;
      return u(
        { stages: { [action.stageId]: { variableValues: { [action.stageVariableId]: action.value } } } },
        state,
      );
    }
    case Types.CREATE_STAGE: {
      // stageCollectionReducer just spread initialStateStage onto the new
      // stage. Make the new stage inherit the currently-selected stage's
      // variableValues so Level 2 starts "like Level 1". The source stage is
      // guaranteed to have every defined variable populated (invariant), so
      // a straight copy upholds the invariant for the new stage too. Wrapping
      // is the exception: like a new game's first level, a new level starts
      // without it.
      const sourceStage = getCurrentStageForWorld(state);
      if (!sourceStage) return state;
      return u(
        {
          stages: {
            [action.stageId]: {
              variableValues: u.constant({
                ...sourceStage.variableValues,
                [BUILTIN_STAGE_VARIABLE_IDS.wrapX]: initialStateStage.variableValues.wrapX,
                [BUILTIN_STAGE_VARIABLE_IDS.wrapY]: initialStateStage.variableValues.wrapY,
              }),
            },
          },
        },
        state,
      );
    }
    case Types.INPUT_FOR_GAME_STATE: {
      // New keys and clicks are added to the ones still waiting for the next
      // tick, never swapped for them: a key tapped and let go just before
      // another is pressed still gets its tick. Only tick() takes input away.
      // The exception is a click made while the game is stopped, which
      // replaces any earlier one: clicking around to select actors shouldn't
      // pile up clicks for the next Step.
      const inputUpdates: { keys?: unknown; clicks?: unknown } = {};
      if (action.keys !== undefined) {
        inputUpdates.keys = action.keys;
      }
      if (action.clicks !== undefined) {
        inputUpdates.clicks = action.replaceClicks ? u.constant(action.clicks) : action.clicks;
      }
      return u({ input: inputUpdates }, state);
    }
    case Types.UPDATE_PLAYBACK_STATE: {
      // Keys pressed while the game was stopped were for editing it (Delete,
      // arrows, letters), not for playing, so the game starts with no input.
      // The first tick puts back any key that's still held down.
      const starting = action.values.running && !entireState.ui.playback.running;
      const { keys, clicks } = state.input;
      if (starting && (Object.keys(keys).length > 0 || Object.keys(clicks).length > 0)) {
        return u({ input: u.constant({ keys: {}, clicks: {} }) }, state);
      }
      return state;
    }
    case Types.ADVANCE_GAME_STATE: {
      const { characters, characterZOrder } = entireState;
      return WorldOperator(state, characters, characterZOrder).tick({
        clearInput: action.clearInput,
      });
    }
    case Types.STEP_BACK_GAME_STATE: {
      const { characters } = entireState;
      return WorldOperator(state, characters).untick();
    }
    case Types.REWIND_ALL_GAME_STATE: {
      const { characters } = entireState;
      return rewindWorldToStart(state as World, characters);
    }
    default:
      return state;
  }
}
