import u from "updeep";

import { EditorState } from "../../types";
import { Actions } from "../actions";
import * as Types from "../constants/action-types";
import { TOOLS, WORLDS } from "../constants/constants";
import { getCurrentStageForWorld } from "../utils/selectors";
import { buildActorSelection, findRule } from "../utils/stage-helpers";
import initialState from "./initial-state";

/**
 * The inspector shows and edits the selected actors, so they have to be on the
 * level the stage is showing. When the level changes (the Level menu, a rule
 * that sets Current Level, undo...), deselect the actors that aren't on the new
 * level. An actor that went through a door to the new level stays selected.
 */
export function withSelectionOnCurrentLevel(state: EditorState): EditorState {
  const selection = state.ui.selectedActors;
  if (!selection || selection.worldId !== state.world.id) {
    return state;
  }
  const stage = getCurrentStageForWorld(state.world);
  if (!stage || stage.id === selection.stageId) {
    return state;
  }
  const actorIds = selection.actorIds.filter((id) => stage.actors[id]);
  const selectedActors = actorIds.length ? { ...selection, stageId: stage.id, actorIds } : null;
  return Object.assign({}, state, { ui: Object.assign({}, state.ui, { selectedActors }) });
}

/**
 * A new rule goes at the top of the Rules list, which may be scrolled down.
 * After Done, select the rule the recording added: the Rules list scrolls the
 * selected rule into view when it comes back, ready to rename. Runs on the
 * state after the reducers, so the selection only changes when the rule was
 * really added (not when re-recording an existing rule, or when nothing could
 * be recorded).
 */
export function withRecordedRuleSelected(state: EditorState, action: Actions): EditorState {
  if (action.type !== Types.FINISH_RECORDING) {
    return state;
  }
  const added = Object.values(state.characters).some(
    (character) => findRule(character, action.newRuleId)[0],
  );
  if (!added) {
    return state;
  }
  return Object.assign({}, state, {
    ui: Object.assign({}, state.ui, { selectedRuleId: action.newRuleId }),
  });
}

export default function uiReducer(
  state = initialState.ui,
  action: Actions,
  entireState: EditorState,
) {
  switch (action.type) {
    case Types.SETUP_RECORDING_FOR_ACTOR: {
      const { actor, characterId } = action;
      const stage = getCurrentStageForWorld(entireState.world);
      if (!stage) {
        return state;
      }
      return Object.assign({}, state, {
        selectedCharacterId: characterId,
        selectedActors: buildActorSelection(WORLDS.AFTER, stage.id!, [actor.id!]),
      });
    }
    case Types.CANCEL_RECORDING: {
      return Object.assign({}, state, {
        selectedToolId: TOOLS.POINTER,
        selectedActors: null,
      });
    }
    case Types.FINISH_RECORDING: {
      return Object.assign({}, state, {
        selectedToolId: TOOLS.POINTER,
        selectedActors: null,
      });
    }
    case Types.SELECT_TOOL_ID:
      return Object.assign({}, state, {
        selectedToolId: action.toolId,
        stampToolItem: null,
      });
    case Types.SELECT_TOOL_ITEM:
      return Object.assign({}, state, {
        stampToolItem: action.toolItem,
      });
    case Types.SELECT_DEFINITION_ID:
      return Object.assign({}, state, {
        selectedCharacterId: action.characterId,
        selectedActors: action.actors,
        selectedRuleId:
          action.characterId && action.characterId === state.selectedCharacterId
            ? state.selectedRuleId
            : null,
      });
    case Types.SELECT_RULE_ID:
      return Object.assign({}, state, {
        selectedRuleId: action.ruleId,
      });
    case Types.DELETE_ACTORS: {
      if (
        state.selectedActors &&
        state.selectedActors.worldId === action.worldId &&
        state.selectedActors.stageId === action.stageId
      ) {
        return Object.assign({}, state, { selectedActors: null });
      }
      return state;
    }
    case Types.DELETE_CHARACTER: {
      let selectedCharacterId = state.selectedCharacterId;
      let selectedActors = state.selectedActors;
      let selectedRuleId = state.selectedRuleId;

      if (selectedCharacterId === action.characterId) {
        selectedCharacterId = null;
        selectedActors = null;
        selectedRuleId = null;
      }

      // Also filter any selected actors that belong to the deleted character,
      // even if a different character is the "selected" one in the inspector.
      if (selectedActors) {
        const stage = entireState.world.stages[selectedActors.stageId];
        if (stage) {
          const filteredIds = selectedActors.actorIds.filter(
            (id) => stage.actors[id]?.characterId !== action.characterId,
          );
          if (filteredIds.length !== selectedActors.actorIds.length) {
            selectedActors = filteredIds.length > 0 ? { ...selectedActors, actorIds: filteredIds } : null;
          }
        }
      }

      if (
        selectedCharacterId !== state.selectedCharacterId ||
        selectedActors !== state.selectedActors ||
        selectedRuleId !== state.selectedRuleId
      ) {
        return Object.assign({}, state, { selectedCharacterId, selectedActors, selectedRuleId });
      }
      return state;
    }
    case Types.UPDATE_PLAYBACK_STATE:
      return u({ playback: action.values }, state);
    case Types.UPDATE_PAINTING_STATE:
      return Object.assign({}, state, {
        paint: {
          characterId: action.characterId,
          appearanceId: action.appearanceId,
        },
      });
    case Types.UPDATE_KEYPICKER_STATE:
      return Object.assign({}, state, {
        keypicker: action,
      });
    case Types.UPDATE_MODAL_STATE:
      return Object.assign({}, state, {
        modal: {
          openId: action.openId,
        },
      });
    case Types.UPDATE_TUTORIAL_STATE:
      return u({ tutorial: action.values }, state);
    default:
      return state;
  }
}
