import { MutableRefObject, useEffect, useMemo } from "react";
import { Provider } from "react-redux";
import { Store } from "redux";
import u from "updeep";

import StageContainer from "./components/stage/container";
import initialState from "./reducers/initial-state";
import configureStore from "./store/configureStore";

import { EditorState, Game } from "../types";
import { applyDataMigrations } from "./data-migrations";
import { withStartStageSelected } from "./utils/selectors";
import "./styles/editor.scss";

interface RootPlayerProps {
  world: Game;
  editorStoreRef?: MutableRefObject<Store | null>;
  immersive?: boolean;
  /** Changing this starts the game over from the saved world. */
  session?: number;
  /** Shows a Restart button beside the play controls. */
  onRestart?: () => void;
}

export const RootPlayer = ({
  world: gameWorld,
  editorStoreRef,
  immersive,
  session = 0,
  onRestart,
}: RootPlayerProps) => {
  const editorStore = useMemo(() => {
    const migrated = applyDataMigrations(gameWorld);
    const { world, characters, characterZOrder, ui } = migrated.data;
    // Play at the speed the author left the game on in the editor: a game
    // tuned to Fast plays wrong at Normal.
    const speed = ui?.playback?.speed ?? initialState.ui.playback.speed;
    // Take the game's stages as they are: merged into the initial state's, a
    // game without the initial stage's id would gain an empty "Level 1".
    const merged = u(
      { world, characters, characterZOrder, ui: { playback: { speed } } },
      initialState,
    ) as EditorState;
    const state: EditorState = { ...merged, world: { ...merged.world, stages: world.stages } };
    const editorStore = configureStore(withStartStageSelected(state));
    window.editorStore = editorStore;
    return editorStore;
    // `session` isn't read here - it's a request to rebuild from the saved world.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameWorld, session]);

  // Expose the editor store to the parent via ref
  useEffect(() => {
    if (editorStoreRef) {
      editorStoreRef.current = editorStore;
    }
  }, [editorStore, editorStoreRef]);

  return (
    <Provider store={editorStore}>
      <div className={`stage-container ${immersive ? "stage-container--immersive" : ""}`}>
        <StageContainer readonly immersive={immersive} onRestart={onRestart} />
      </div>
    </Provider>
  );
};
