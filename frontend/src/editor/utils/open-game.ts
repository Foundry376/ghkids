import u from "updeep";

import { EditorState, Game } from "../../types";
import InitialState from "../reducers/initial-state";
import { withSavedStageSelected } from "./selectors";

/**
 * The editor's state for a saved game as it opens. The built-in World
 * variables are put in place: Clicked Actor and Key Pressed describe a moment
 * of play, so they start empty, while Camera Follow and Current Level are the
 * author's and keep their saved values. The game's own World variables stay.
 */
export function editorStateForOpenedGame(
  game: Pick<Game, "data" | "name" | "id" | "published" | "description" | "credits">,
): EditorState {
  const { data, name, id, published, description, credits } = game;
  const baseState = data || InitialState;
  const savedGlobals = baseState.world?.globals;

  const fullState = u(
    {
      world: {
        globals: {
          ...InitialState.world.globals,
          ...(savedGlobals?.cameraFollow?.value
            ? {
                cameraFollow: {
                  ...InitialState.world.globals.cameraFollow,
                  value: savedGlobals.cameraFollow.value,
                },
              }
            : {}),
        },
        metadata: {
          name,
          id,
          published: published || false,
          description: description || null,
          credits: credits || null,
        },
      },
    },
    baseState,
  ) as EditorState;

  // Current Level was reset above, so put back the level the game was saved
  // on: the editor reopens where the author left off.
  const openedState = withSavedStageSelected(fullState, savedGlobals?.selectedStageId?.value);

  // A game saved while it was playing would start playing again as soon as
  // it opened, and every tick would mark it unsaved.
  return openedState.ui?.playback?.running
    ? (u({ ui: { playback: { running: false } } }, openedState) as EditorState)
    : openedState;
}
