import React from "react";
import { Provider } from "react-redux";
import { Store } from "redux";
import u from "updeep";

import { EditorState, Game } from "../types";
import { default as initialData, default as InitialState } from "./reducers/initial-state";
import configureStore from "./store/configureStore";
import { hasSavedContentChanged } from "./utils/saved-content";
import { getCurrentStage, withSavedStageSelected } from "./utils/selectors";
import { getStageScreenshot } from "./utils/stage-helpers";
import { rewindWorldToStart } from "./utils/world-operator";

declare global {
  interface Window {
    editorStore?: Store<EditorState>;
  }
}

interface StoreProviderProps {
  world: Game;
  children: React.ReactNode;
  onWorldChanged: () => void;
}

interface StoreProviderState {
  editorStore: Store<EditorState>;
  loaded: boolean;
}

export type WorldSaveData = Pick<Game, "thumbnail"> &
  Partial<Pick<Game, "name" | "description" | "credits">> & {
    data: EditorState;
  };

export default class StoreProvider extends React.Component<
  StoreProviderProps,
  StoreProviderState
> {
  constructor(props: StoreProviderProps) {
    super(props);
    this.state = this.getStateForStore(props.world);
  }

  /**
   * The title, description and credits as last saved from this editor. A save
   * only sends them when they've changed here since then, so an editor left
   * open doesn't put back an old title or description the author has since
   * edited on the game's play page.
   */
  private savedInfo: { name: string; description: string | null; credits: string | null } = {
    name: "",
    description: null,
    credits: null,
  };

  UNSAFE_componentWillReceiveProps(nextProps: StoreProviderProps) {
    if (nextProps.world.id !== this.props.world.id) {
      this.setState(this.getStateForStore(nextProps.world));
    }
  }

  getStateForStore = (world: Game): StoreProviderState => {
    const { data, name, id, published, description, credits } = world;
    this.savedInfo = { name, description: description || null, credits: credits || null };

    const baseState = data || initialData;

    const fullState = u(
      {
        world: {
          globals: InitialState["world"]["globals"],
          metadata: {
            name,
            id,
            published: published || false,
            description: description || null,
            credits: credits || null,
          },
        },
      },
      baseState
    ) as EditorState;

    // The globals merge above resets Current Level, so put back the level the
    // game was saved on: the editor reopens where the author left off.
    const savedStageId = baseState.world?.globals?.selectedStageId?.value;
    const openedState = withSavedStageSelected(fullState, savedStageId);

    // A game saved while it was playing would start playing again as soon as
    // it opened, and every tick would mark it unsaved.
    const initialState = openedState.ui?.playback?.running
      ? (u({ ui: { playback: { running: false } } }, openedState) as EditorState)
      : openedState;

    const store = (window.editorStore = configureStore(initialState));
    let lastState = store.getState();
    store.subscribe(() => {
      const nextState = store.getState();
      const changed = hasSavedContentChanged(lastState, nextState);
      lastState = nextState;
      if (changed) {
        this.props.onWorldChanged();
      }
    });

    return {
      editorStore: store,
      loaded: true,
    };
  };

  getWorldSaveData = (): WorldSaveData => {
    const state = this.state.editorStore.getState();
    // Save the game as it was laid out before it was played, not wherever
    // playing it left things. Editing clears the history, so this is the
    // layout as of the last edit. The editor itself stays where it is. The
    // rewound world has no start snapshot, so that isn't saved either.
    const world = rewindWorldToStart(state.world, state.characters);
    const savedState = u(
      {
        undoStack: u.constant([]),
        redoStack: u.constant([]),
        // Drop the transient sub-frame timeline used to animate the last tick.
        // Persisting it makes reopening a saved world replay that tick's
        // animation from frame zero on load.
        // Keys still waiting for a tick are what the player was pressing, not
        // part of the game.
        world: u.constant({
          ...world,
          evaluatedTickFrames: [],
          evaluatedSounds: [],
          input: { keys: {}, clicks: {} },
        }),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
      state
    ) as EditorState;

    const currentStage = getCurrentStage(savedState);

    const { name, description = null, credits = null } = savedState.world.metadata;
    return {
      thumbnail: currentStage ? (getStageScreenshot(currentStage, { size: 400 }) ?? "") : "",
      ...(name !== this.savedInfo.name ? { name } : {}),
      ...(description !== this.savedInfo.description ? { description } : {}),
      ...(credits !== this.savedInfo.credits ? { credits } : {}),
      data: savedState,
    };
  };

  /** Call once a save made from getWorldSaveData() has gone through. */
  markSaved = (json: WorldSaveData) => {
    this.savedInfo = {
      name: json.name ?? this.savedInfo.name,
      description: json.description !== undefined ? json.description : this.savedInfo.description,
      credits: json.credits !== undefined ? (json.credits ?? null) : this.savedInfo.credits,
    };
  };

  render() {
    const { editorStore } = this.state;

    return <Provider store={editorStore}>{this.props.children}</Provider>;
  }
}
