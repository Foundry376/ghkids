import { DeepPartial, Dispatch } from "redux";
import { Actions } from ".";
import { ActorSelection, EditorState } from "../../types";
import * as types from "../constants/action-types";
import { deleteCharacter } from "./characters-actions";

export function selectToolId(toolId: string) {
  return (dispatch: Dispatch<Actions>) => {
    dispatch(stopPlayback());
    dispatch({
      type: types.SELECT_TOOL_ID,
      toolId,
    });
  };
}
export function selectToolItem(toolItem: EditorState["ui"]["stampToolItem"]): ActionSelectToolItem {
  return {
    type: types.SELECT_TOOL_ITEM,
    toolItem,
  };
}

export function selectStageId(worldId: string, stageId: string): ActionSelectStageId {
  return {
    type: types.SELECT_STAGE_ID,
    worldId,
    stageId,
  };
}

export function select(
  characterId: string | null,
  actors: ActorSelection | null,
): ActionSelectDefinitionId {
  return {
    type: types.SELECT_DEFINITION_ID,
    characterId,
    actors,
  };
}

export function selectRule(ruleId: string | null): ActionSelectRuleId {
  return {
    type: types.SELECT_RULE_ID,
    ruleId,
  };
}

export function updatePlaybackState(
  values: DeepPartial<EditorState["ui"]["playback"]>,
): ActionUpdatePlaybackState {
  return {
    type: types.UPDATE_PLAYBACK_STATE,
    values,
  };
}

export function stopPlayback(): ActionUpdatePlaybackState {
  return {
    type: types.UPDATE_PLAYBACK_STATE,
    values: { running: false },
  };
}

export function showModal(id: string) {
  return (dispatch: Dispatch<Actions>) => {
    dispatch(stopPlayback());
    dispatch({
      type: types.UPDATE_MODAL_STATE,
      openId: id,
    });
  };
}

export function dismissModal(): ActionDismissModal {
  return {
    type: types.UPDATE_MODAL_STATE,
    openId: null,
  };
}

export function paintCharacterAppearance(characterId: string | null, appearanceId?: string | null) {
  return (dispatch: Dispatch<Actions>) => {
    dispatch(stopPlayback());
    dispatch({
      type: types.UPDATE_PAINTING_STATE,
      characterId,
      appearanceId,
    });
  };
}

/**
 * Opens the paint editor on a character that was just created, and selects it
 * so the Library, Appearances and Rules panels show the character being drawn
 * rather than the one that was selected before.
 */
export function paintNewCharacter(characterId: string) {
  return (dispatch: Dispatch<Actions>, getState: () => EditorState) => {
    const { selectedCharacterId, selectedActors } = getState().ui;
    dispatch(select(characterId, null));
    dispatch(stopPlayback());
    dispatch({
      type: types.UPDATE_PAINTING_STATE,
      characterId,
      appearanceId: "idle",
      newCharacter: { characterId: selectedCharacterId, actors: selectedActors },
    });
  };
}

/**
 * Closes the paint editor without saving. If it was opened on a brand-new
 * character that hasn't been saved yet, the character is removed again so
 * Cancel doesn't leave an "untitled" character in the Library, and the
 * selection goes back to what it was.
 */
export function cancelPainting() {
  return (dispatch: Dispatch<Actions>, getState: () => EditorState) => {
    const { characterId, newCharacter } = getState().ui.paint;
    dispatch(stopPlayback());
    dispatch({ type: types.UPDATE_PAINTING_STATE, characterId: null, appearanceId: null });
    if (newCharacter && characterId) {
      dispatch(deleteCharacter(characterId));
      const before = newCharacter.characterId;
      if (before && getState().characters[before]) {
        dispatch(select(before, newCharacter.actors));
      }
    }
  };
}

export function pickConditionValueFromKeyboard(
  open: boolean,
  initialKey: string | null,
  replaceConditionKey: string | null,
) {
  return (dispatch: Dispatch<Actions>) => {
    dispatch(stopPlayback());
    dispatch({
      type: types.UPDATE_KEYPICKER_STATE,
      open,
      initialKey,
      replaceConditionKey,
      purpose: "condition",
      characterId: null,
    });
  };
}

export function updateTutorialState(
  values: EditorState["ui"]["tutorial"],
): ActionUpdateTutorialState {
  return {
    type: types.UPDATE_TUTORIAL_STATE,
    values,
  };
}

export type ActionSelectToolId = {
  type: "SELECT_TOOL_ID";
  toolId: string;
};

export type ActionSelectToolItem = {
  type: "SELECT_TOOL_ITEM";
  toolItem: EditorState["ui"]["stampToolItem"];
};

export type ActionSelectStageId = {
  type: "SELECT_STAGE_ID";
  worldId: string;
  stageId: string;
};

export type ActionSelectDefinitionId = {
  type: "SELECT_DEFINITION_ID";
  characterId: string | null;
  actors: ActorSelection | null;
};

export type ActionSelectRuleId = {
  type: "SELECT_RULE_ID";
  ruleId: string | null;
};

export type ActionUpdatePlaybackState = {
  type: "UPDATE_PLAYBACK_STATE";
  values: DeepPartial<EditorState["ui"]["playback"]>;
};

export type ActionShowModal = {
  type: "UPDATE_MODAL_STATE";
  openId: string;
};

export type ActionDismissModal = {
  type: "UPDATE_MODAL_STATE";
  openId: null;
};

export type ActionUpdatePaintingState = {
  type: "UPDATE_PAINTING_STATE";
  characterId: string | null;
  appearanceId: string | null | undefined;
  newCharacter?: EditorState["ui"]["paint"]["newCharacter"];
};

export type ActionUpdateKeypickerState = {
  type: "UPDATE_KEYPICKER_STATE";
  open: boolean;
  initialKey: string | null;
  replaceConditionKey: string | null;
  purpose: "condition";
  characterId: string | null;
};

export type ActionUpdateTutorialState = {
  type: "UPDATE_TUTORIAL_STATE";
  values: EditorState["ui"]["tutorial"];
};

export type UIActions =
  | ActionSelectToolId
  | ActionSelectToolItem
  | ActionSelectStageId
  | ActionSelectDefinitionId
  | ActionSelectRuleId
  | ActionUpdatePlaybackState
  | ActionShowModal
  | ActionDismissModal
  | ActionUpdatePaintingState
  | ActionUpdateKeypickerState
  | ActionUpdateTutorialState;
