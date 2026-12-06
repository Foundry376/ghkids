import u from "updeep";

import { EditorState } from "../../types";
import { Actions } from "../actions";
import * as Types from "../constants/action-types";
import { TOOLS, WORLDS } from "../constants/constants";
import { getCurrentStageForWorld } from "../utils/selectors";
import { buildActorSelection } from "../utils/stage-helpers";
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
    case Types.CANCEL_RECORDING:
    case Types.FINISH_RECORDING: {
      // Clicking actors in the before/after pictures selects their characters,
      // so go back to the character the rule belongs to and select the rule,
      // so it can be named right away (the Rules list scrolls it into view).
      const { characterId, ruleId } = entireState.recording;
      const next = Object.assign({}, state, {
        selectedToolId: TOOLS.POINTER,
        selectedActors: null,
      });
      if (!characterId || !entireState.characters[characterId]) {
        return next;
      }
      // Editing a check records "<ruleId>-check"; the rule list shows the
      // rule that owns the check. Done on a new recording adds the rule under
      // the id the action carries. (If nothing could be recorded, that id
      // names no rule, which just leaves nothing highlighted.)
      let selectedRuleId: string | null = null;
      if (ruleId) {
        selectedRuleId = ruleId.replace(/-check$/, "");
      } else if (action.type === Types.FINISH_RECORDING) {
        selectedRuleId = action.newRuleId;
      }
      return Object.assign(next, { selectedCharacterId: characterId, selectedRuleId });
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
          newCharacter: action.newCharacter ?? null,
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
