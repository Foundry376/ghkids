import { Button, ButtonDropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";
import classNames from "classnames";
import React, { useCallback, useEffect, useState } from "react";
import { useDispatch } from "react-redux";

import { MODALS, STAGE_CELL_SIZE, TOOLS } from "../constants/constants";

import {
  changeCharacterAppearanceName,
  createCharacter,
  createCharacterAppearance,
  createDoorCharacter,
  deleteCharacter,
  deleteCharacterAppearance,
  upsertCharacter,
} from "../actions/characters-actions";

import { setupRecordingForCharacter } from "../actions/recording-actions";

import {
  paintCharacterAppearance,
  paintNewCharacter,
  select,
  selectToolId,
  selectToolItem,
  showModal,
} from "../actions/ui-actions";

import { Character } from "../../types";
import { useDraggableContainer } from "../../hooks/useDraggableContainer";
import { useEditorSelector } from "../../hooks/redux";
import {
  characterIdsFrontFirst,
  cloneCharacter,
  defaultAppearanceId,
  highlightedAppearanceId,
} from "../utils/character-helpers";
import { getSelectedActors } from "../utils/selectors";
import { spriteDragOffsetForTileGrab } from "../utils/stage-helpers";
import { makeId } from "../utils/utils";
import Sprite, { DEFAULT_APPEARANCE_INFO } from "./sprites/sprite";
import { TapToEditLabel } from "./tap-to-edit-label";

interface LibraryItemProps {
  character: Character;
  label: string;
  labelEditable?: boolean;
  onChangeLabel: (value: string) => void;
  selected?: boolean;
  outlined?: boolean;
  onClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
  onClickCapture?: () => void;
  onDoubleClick?: () => void;
  dragType?: string;
  appearance?: string;
}

const LibraryItem: React.FC<LibraryItemProps> = ({
  character,
  label,
  labelEditable,
  onChangeLabel,
  selected,
  outlined,
  onClick,
  onClickCapture,
  onDoubleClick,
  dragType,
  appearance,
}) => {
  const { containerProps } = useDraggableContainer();

  const onDragStart = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.dataTransfer.dropEffect = "copy";
      event.dataTransfer.effectAllowed = "copy";

      const el = event.target as HTMLElement;
      const imgEl = (el.tagName === "IMG" ? el : el.querySelector("img")) as HTMLImageElement;
      const box = imgEl.getBoundingClientRect();
      const { appearanceInfo } = character.spritesheet;
      const info =
        appearanceInfo?.[appearance || defaultAppearanceId(character.spritesheet)] ||
        DEFAULT_APPEARANCE_INFO;
      // Measured in the sprite's unzoomed pixels, not the shrunken tile's, so
      // the stage can put the grabbed square of the sprite under the cursor.
      const offset = spriteDragOffsetForTileGrab(
        { x: event.clientX - box.left, y: event.clientY - box.top },
        box,
        info,
      );

      const img = new Image();
      img.src = imgEl.src;
      const naturalScale = imgEl.naturalWidth / (info.width * STAGE_CELL_SIZE) || 1;
      event.dataTransfer.setDragImage(
        img,
        offset.dragLeft * naturalScale,
        offset.dragTop * naturalScale,
      );

      event.dataTransfer.setData("drag-offset", JSON.stringify(offset));
      if (dragType) {
        event.dataTransfer.setData(
          dragType,
          JSON.stringify({
            characterId: character.id,
            appearance: appearance,
          }),
        );
      }
    },
    [character, appearance, dragType],
  );

  const { spritesheet } = character;

  return (
    <div
      className={classNames({ item: true, selected: selected })}
      draggable={labelEditable && containerProps.draggable}
      onDragStart={onDragStart}
      onPointerDownCapture={containerProps.onPointerDownCapture}
      onClick={onClick}
      onClickCapture={onClickCapture}
      onDoubleClick={onDoubleClick}
    >
      <Sprite
        className={`${outlined ? "outlined" : ""}`}
        spritesheet={spritesheet}
        frame={0}
        appearance={appearance || defaultAppearanceId(spritesheet)}
        fit
      />
      <TapToEditLabel
        className="name"
        value={label}
        onChange={labelEditable ? onChangeLabel : undefined}
      />
    </div>
  );
};

const RECORDING_DELETE_CHARACTER = `Please exit the recording before deleting characters.`;
const CONFIRM_DELETE_CHARACTER = `Are you sure you want to delete this character? If this character appears in other rules, they'll be removed.`;

export const Library: React.FC = () => {
  const dispatch = useDispatch();
  const characters = useEditorSelector((s) => s.characters);
  const characterZOrder = useEditorSelector((s) => s.characterZOrder);
  const ui = useEditorSelector((s) => s.ui);
  const recordingActorId = useEditorSelector((s) => s.recording.actorId);
  // The appearance shown by the selected actor, when it's the selected character.
  const selectedActorAppearanceId = useEditorSelector((s) => {
    const actor = getSelectedActors(s)[0];
    return actor?.characterId === s.ui.selectedCharacterId ? actor.appearance : null;
  });

  // The appearance clicked in the Appearances panel. It's highlighted, and "+"
  // copies it, until a different character or actor is selected. Clicking the
  // already-selected actor again makes a new selection object with the same
  // actors, so the reset is keyed on which actors are selected.
  const [pickedAppearanceId, setPickedAppearanceId] = useState<string | null>(null);
  const { selectedActors } = ui;
  const selectedActorsKey = selectedActors
    ? `${selectedActors.worldId}:${selectedActors.stageId}:${selectedActors.actorIds.join(",")}`
    : "";
  useEffect(() => {
    setPickedAppearanceId(null);
  }, [ui.selectedCharacterId, selectedActorsKey]);

  const [characterDropdownOpen, setCharacterDropdownOpen] = useState(false);

  const onClickCharacter = useCallback(
    (event: React.MouseEvent<HTMLDivElement>, characterId: string) => {
      if (ui.selectedToolId === TOOLS.TRASH) {
        if (recordingActorId) {
          window.alert(RECORDING_DELETE_CHARACTER);
          return;
        }
        if (window.confirm(CONFIRM_DELETE_CHARACTER)) {
          dispatch(deleteCharacter(characterId));
        }
        if (!event.shiftKey) {
          dispatch(selectToolId(TOOLS.POINTER));
        }
      } else if (ui.selectedToolId === TOOLS.STAMP) {
        dispatch(selectToolItem({ characterId }));
      } else if (ui.selectedToolId === TOOLS.PAINT) {
        const character = characters[characterId];
        dispatch(paintCharacterAppearance(characterId, defaultAppearanceId(character.spritesheet)));
        dispatch(selectToolId(TOOLS.POINTER));
      } else if (ui.selectedToolId === TOOLS.RECORD) {
        dispatch(setupRecordingForCharacter({ characterId }));
        dispatch(selectToolId(TOOLS.POINTER));
      } else {
        dispatch(select(characterId, null));
      }
    },
    [ui.selectedToolId, recordingActorId, dispatch, characters],
  );

  const onClickAppearance = useCallback(
    (event: React.MouseEvent<HTMLDivElement>, characterId: string, appearanceId: string) => {
      if (ui.selectedToolId === TOOLS.TRASH) {
        dispatch(deleteCharacterAppearance(characterId, appearanceId));
        if (!event.shiftKey) {
          dispatch(selectToolId(TOOLS.POINTER));
        }
      } else if (ui.selectedToolId === TOOLS.STAMP) {
        dispatch(selectToolItem({ characterId, appearanceId }));
      } else if (ui.selectedToolId === TOOLS.PAINT) {
        dispatch(paintCharacterAppearance(characterId, appearanceId));
        dispatch(selectToolId(TOOLS.POINTER));
      }
    },
    [ui.selectedToolId, dispatch],
  );

  // Runs in the capture phase so clicking an appearance's name (which starts
  // renaming it and stops the click there) picks that appearance too.
  const onPickAppearance = useCallback(
    (appearanceId: string) => {
      if (ui.selectedToolId === TOOLS.POINTER) {
        setPickedAppearanceId(appearanceId);
      }
    },
    [ui.selectedToolId],
  );

  const onClickCharactersBackground = (event: React.MouseEvent<unknown>) => {
    // Clicks on a character bubble up to here; only the empty background makes a copy.
    if (event.target !== event.currentTarget) return;
    if (
      ui.selectedToolId === TOOLS.STAMP &&
      ui.stampToolItem &&
      "characterId" in ui.stampToolItem
    ) {
      const existing = characters[ui.stampToolItem.characterId];
      const newCharacterId = makeId("character");
      dispatch(
        upsertCharacter(
          newCharacterId,
          cloneCharacter(existing, newCharacterId, { name: `${existing.name} Copy` }),
        ),
      );
      if (!event.shiftKey) {
        dispatch(selectToolId(TOOLS.POINTER));
      }
    }
  };

  const onClickAppearancesBackground = (event: React.MouseEvent<unknown>) => {
    // Clicks on an appearance bubble up to here; only the empty background makes a copy.
    if (event.target !== event.currentTarget) return;
    if (
      ui.selectedToolId === TOOLS.STAMP &&
      ui.stampToolItem &&
      "appearanceId" in ui.stampToolItem
    ) {
      const character = ui.selectedCharacterId ? characters[ui.selectedCharacterId] : null;
      if (!character) return;

      const { appearances, appearanceInfo } = character.spritesheet;
      const sourceId = ui.stampToolItem.appearanceId;
      const newAppearanceId = makeId("appearance");
      dispatch(
        createCharacterAppearance(
          character.id,
          newAppearanceId,
          appearances[sourceId][0],
          appearanceInfo?.[sourceId],
        ),
      );
      if (!event.shiftKey) {
        dispatch(selectToolId(TOOLS.POINTER));
      }
    }
  };

  const renderCharactersPanel = () => {
    return (
      <div className="item-grid" onClick={onClickCharactersBackground}>
        {characterIdsFrontFirst(characters, characterZOrder).map((id) => (
          <LibraryItem
            key={id}
            dragType="sprite"
            character={characters[id]}
            label={characters[id].name}
            labelEditable={ui.selectedToolId === TOOLS.POINTER}
            onChangeLabel={(name) => dispatch(upsertCharacter(id, { name }))}
            onClick={(event) => onClickCharacter(event, id)}
            selected={id === ui.selectedCharacterId}
            outlined={id === ui.selectedCharacterId && !ui.selectedActors}
          />
        ))}
      </div>
    );
  };

  const renderAppearancesPanel = () => {
    const character = ui.selectedCharacterId ? characters[ui.selectedCharacterId] : null;

    if (!character) {
      return <div className="empty">Select an actor in your library to view it's appearances.</div>;
    }

    const highlightedId = highlightedAppearanceId(
      character.spritesheet,
      pickedAppearanceId,
      selectedActorAppearanceId,
    );

    return (
      <div className="item-grid" onClick={onClickAppearancesBackground}>
        {Object.keys(character.spritesheet.appearances).map((appearanceId) => (
          <LibraryItem
            key={appearanceId}
            character={character}
            appearance={appearanceId}
            dragType="appearance"
            label={character.spritesheet.appearanceNames[appearanceId]}
            selected={appearanceId === highlightedId}
            labelEditable={ui.selectedToolId === TOOLS.POINTER}
            onDoubleClick={() => dispatch(paintCharacterAppearance(character.id, appearanceId))}
            onClickCapture={() => onPickAppearance(appearanceId)}
            onClick={(event) => onClickAppearance(event, character.id, appearanceId)}
            onChangeLabel={(value) =>
              dispatch(changeCharacterAppearanceName(character.id, appearanceId, value))
            }
          />
        ))}
      </div>
    );
  };

  const onCreateCharacter = useCallback(() => {
    const newCharacterId = makeId("character");
    dispatch(createCharacter(newCharacterId));
    dispatch(paintNewCharacter(newCharacterId));
  }, [dispatch]);

  const onCreateDoor = useCallback(() => {
    const newCharacterId = makeId("character");
    dispatch(createDoorCharacter(newCharacterId));
  }, [dispatch]);

  const onExploreCharacters = useCallback(() => {
    dispatch(showModal(MODALS.EXPLORE_CHARACTERS));
  }, [dispatch]);

  const onSetCharacterOrder = useCallback(() => {
    dispatch(showModal(MODALS.CHARACTER_Z_ORDER));
  }, [dispatch]);

  const onCreateAppearance = useCallback(() => {
    const character = ui.selectedCharacterId ? characters[ui.selectedCharacterId] : null;
    if (!character) return;

    // Start from the highlighted appearance (the one clicked in the panel, or
    // the one the selected actor is showing), so the next frame of an animation
    // begins as a copy of the frame before it.
    const { spritesheet } = character;
    const sourceId =
      highlightedAppearanceId(spritesheet, pickedAppearanceId, selectedActorAppearanceId) ||
      defaultAppearanceId(spritesheet);
    const appearance = spritesheet.appearances[sourceId];

    const newAppearanceId = makeId("appearance");
    const newAppearanceData = appearance ? appearance[0] : null;
    dispatch(
      createCharacterAppearance(
        character.id,
        newAppearanceId,
        newAppearanceData,
        spritesheet.appearanceInfo?.[sourceId],
      ),
    );
    dispatch(paintCharacterAppearance(character.id, newAppearanceId));
    setPickedAppearanceId(newAppearanceId);
  }, [ui.selectedCharacterId, characters, pickedAppearanceId, selectedActorAppearanceId, dispatch]);

  const toggleCharacterDropdown = useCallback(() => {
    setCharacterDropdownOpen(!characterDropdownOpen);
  }, [characterDropdownOpen]);

  return (
    <div className={`library-container tool-supported`}>
      <div className="panel library" data-tutorial-id="characters">
        <div className="header">
          <h2>Library</h2>
          <ButtonDropdown size="sm" isOpen={characterDropdownOpen} toggle={toggleCharacterDropdown}>
            <DropdownToggle caret>More</DropdownToggle>
            <DropdownMenu right>
              <DropdownItem onClick={onExploreCharacters}>Explore Characters...</DropdownItem>
              <DropdownItem onClick={onCreateDoor}>Add Door</DropdownItem>
              <DropdownItem divider />
              <DropdownItem onClick={onSetCharacterOrder}>Set Character Order...</DropdownItem>
            </DropdownMenu>
          </ButtonDropdown>
          <Button size="sm" data-tutorial-id="characters-add-button" onClick={onCreateCharacter}>
            <i className="fa fa-plus" />
          </Button>
        </div>
        {renderCharactersPanel()}
      </div>
      <div className="panel appearances" data-tutorial-id="appearances">
        <div className="header">
          <h2>Appearances</h2>
          <Button
            size="sm"
            data-tutorial-id="appearances-add-button"
            disabled={!ui.selectedCharacterId || !characters[ui.selectedCharacterId]}
            onClick={onCreateAppearance}
          >
            <i className="fa fa-plus" />
          </Button>
        </div>
        {renderAppearancesPanel()}
      </div>
    </div>
  );
};
