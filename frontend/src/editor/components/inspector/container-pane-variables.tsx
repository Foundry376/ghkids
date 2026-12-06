import React, { useState } from "react";


import { useDispatch } from "react-redux";
import { Button, ButtonDropdown, DropdownItem, DropdownMenu, DropdownToggle, Modal, ModalBody, ModalFooter, ModalHeader, Nav, NavItem, NavLink } from "reactstrap";
import { DeepPartial } from "redux";
import { Actor, ActorTransform, Character, Global, RuleTreeItem, StageVariable, WorldMinimal } from "../../../types";
import { useEditorSelector } from "../../../hooks/redux";
import { deleteCharacterVariable, upsertCharacter } from "../../actions/characters-actions";
import { changeActors } from "../../actions/stage-actions";
import { selectToolId } from "../../actions/ui-actions";
import {
  deleteGlobal,
  deleteStageVariable,
  setStageVariableValue,
  upsertGlobal,
  upsertStageVariable,
} from "../../actions/world-actions";
import { TOOLS } from "../../constants/constants";
import { getCurrentStageForWorld } from "../../utils/selectors";
import { withUndoMergeKey } from "../../utils/undo-redo";
import { findRules, FindRulesResult, ruleUsesVariable } from "../../utils/stage-helpers";
import Sprite from "../sprites/sprite";
import AddVariableButton, { VariablesSubTab } from "./add-variable-button";
import { TransformEditorModal } from "./transform-editor";
import { TransformImages, TransformLabels } from "./transform-images";
import { VariableGridItem } from "./variable-grid-item";

/**
 * The before picture can't be edited, but its values can still be dragged into
 * the rule's conditions: conditions describe the before picture.
 */
const onDragReadonlyValue = (
  event: React.DragEvent,
  actorId: string,
  variableId: string,
  value: string | undefined,
) => {
  // Only allow dragging if we have a single consistent value
  if (value === undefined) {
    event.preventDefault();
    return;
  }
  event.dataTransfer.dropEffect = "copy";
  event.dataTransfer.effectAllowed = "copy";
  event.dataTransfer.setData("variable", JSON.stringify({ actorId, variableId, value }));
};

const ReadonlyPositionGridItem = ({
  actor,
  coordinate,
  value,
}: {
  actor: Actor;
  coordinate: "x" | "y";
  value: number | undefined;
}) => (
  <div
    className="variable-box variable-readonly"
    draggable={value !== undefined}
    onDragStart={(e) =>
      onDragReadonlyValue(e, actor.id, coordinate, value !== undefined ? String(value) : undefined)
    }
  >
    <div className="name">{coordinate === "x" ? "Horizontal" : "Vertical"}</div>
    <div className="value">{value !== undefined ? String(value) : "—"}</div>
  </div>
);

const ReadonlyAppearanceGridItem = ({
  actor,
  spritesheet,
  appearance,
}: {
  actor: Actor;
  spritesheet: Character["spritesheet"];
  appearance: string | undefined;
}) => (
  <div
    className="variable-box variable-readonly"
    draggable={appearance !== undefined}
    onDragStart={(e) => onDragReadonlyValue(e, actor.id, "appearance", appearance)}
  >
    <div className="name">Appearance</div>
    <div className="value" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
      {appearance !== undefined ? (
        <Sprite spritesheet={spritesheet} appearance={appearance} fit />
      ) : (
        "—"
      )}
    </div>
  </div>
);

type AppearanceGridItemProps = {
  spritesheet: Character["spritesheet"];
  actor: Actor;
  /** When undefined, shows placeholder (mixed values across multiple actors) */
  appearance: string | undefined;
  /** When undefined, shows placeholder (mixed values across multiple actors) */
  transform: ActorTransform | undefined;
  onChange: (appearanceId: string, transform: ActorTransform) => void;
};

const AppearanceGridItem = ({ actor, spritesheet, appearance, transform, onChange }: AppearanceGridItemProps) => {
  const [open, setOpen] = useState(false);
  const isMixedAppearance = appearance === undefined;
  const isMixedTransform = transform === undefined;

  const _onDragStart = (event: React.DragEvent) => {
    // Only allow dragging if we have consistent appearance values
    if (isMixedAppearance) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.dropEffect = "copy";
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(
      "variable",
      JSON.stringify({
        variableId: "appearance",
        actorId: actor.id,
        value: appearance,
      }),
    );
  };

  return (
    <div className={`variable-box variable-set-${!isMixedAppearance}`} draggable={!isMixedAppearance} onDragStart={_onDragStart}>
      <div className="name">Appearance</div>
      {isMixedAppearance ? (
        <Button size="sm" style={{ width: "100%", opacity: 0.5 }} disabled>
          —
        </Button>
      ) : (
        <AppearanceDropdown
          appearance={appearance}
          transform={transform}
          spritesheet={spritesheet}
          onChange={(newAppearance) => onChange(newAppearance, transform ?? "0")}
        />
      )}
      <div style={{ display: "flex", marginTop: 2 }}>
        <Button size="sm" style={{ width: 120 }} onClick={() => setOpen(true)} disabled={isMixedAppearance && isMixedTransform}>
          Turn
        </Button>
        {!isMixedAppearance && (
          <TransformEditorModal
            open={open}
            appearance={appearance}
            characterId={actor.characterId}
            value={transform ?? "0"}
            onChange={(value) => {
              setOpen(false);
              onChange(appearance, value);
            }}
          />
        )}
      </div>
    </div>
  );
};

type AppeanceDropdownProps = {
  spritesheet: Character["spritesheet"];
  appearance: string;
  transform?: ActorTransform;
  onChange: (appearanceId: string) => void;
};

export const AppearanceDropdown = ({
  spritesheet,
  appearance,
  onChange,
}: AppeanceDropdownProps) => {
  const [open, setOpen] = useState(false);

  return (
    <ButtonDropdown size="sm" isOpen={open} toggle={() => setOpen(!open)}>
      <DropdownToggle caret>
        <Sprite spritesheet={spritesheet} appearance={appearance} fit />
      </DropdownToggle>
      <DropdownMenu className="with-sprites" container="body">
        {Object.keys(spritesheet.appearances).map((id) => (
          <DropdownItem onClick={() => onChange(id)} key={id}>
            <Sprite spritesheet={spritesheet} appearance={id} fit />
            <span className="appearance-name">{spritesheet.appearanceNames[id]}</span>
          </DropdownItem>
        ))}
      </DropdownMenu>
    </ButtonDropdown>
  );
};

type TransformDropdownProps = {
  value: Actor["transform"];
  onChange: (value: Actor["transform"] | undefined) => void;
  characterId?: string;
  appearance?: string;
  displayAsLabel?: boolean;
};

export const TransformDropdown = ({
  value,
  characterId,
  appearance,
  onChange,
  displayAsLabel,
}: TransformDropdownProps) => {
  const [open, setOpen] = useState(false);
  const transform = value || "0";

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        style={{ width: "100%", height: displayAsLabel ? 30 : 46 }}
      >
        {displayAsLabel ? TransformLabels[transform] : TransformImages[transform]}
      </Button>
      <TransformEditorModal
        open={open}
        characterId={characterId}
        appearance={appearance}
        value={transform}
        onChange={(value) => {
          setOpen(false);
          onChange(value);
        }}
      />
    </>
  );
};

type PositionGridItemProps = {
  actor: Actor;
  coordinate: "x" | "y";
  /** When undefined, shows empty input (mixed values across multiple actors) */
  value: number | undefined;
  onChange: (value: number) => void;
};

const PositionGridItem = ({ actor, coordinate, value, onChange }: PositionGridItemProps) => {
  const isMixed = value === undefined;

  const _onDragStart = (event: React.DragEvent) => {
    // Only allow dragging if we have a single consistent value
    if (isMixed) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.dropEffect = "copy";
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(
      "variable",
      JSON.stringify({
        variableId: coordinate,
        actorId: actor.id,
        value: String(value),
      }),
    );
  };

  return (
    <div className={`variable-box variable-set-${!isMixed}`} draggable={!isMixed} onDragStart={_onDragStart}>
      <div className="name">{coordinate === "x" ? "Horizontal" : "Vertical"}</div>
      <input
        className="value"
        type="number"
        inputMode="numeric"
        value={isMixed ? "" : value}
        placeholder={isMixed ? "—" : undefined}
        onChange={(e) => {
          const num = Number(e.target.value);
          if (!isNaN(num)) onChange(num);
        }}
      />
    </div>
  );
};

type VariableInUseModalProps = {
  variableName: string;
  rulesUsingVariable: FindRulesResult;
  onConfirm: () => void;
  onCancel: () => void;
};

const VariableInUseModal = ({
  variableName,
  rulesUsingVariable,
  onConfirm,
  onCancel,
}: VariableInUseModalProps) => {
  const getRuleName = (rule: RuleTreeItem): string => {
    if ("name" in rule) return rule.name;
    return rule.id;
  };

  return (
    <Modal isOpen toggle={onCancel}>
      <ModalHeader toggle={onCancel}>Variable In Use</ModalHeader>
      <ModalBody>
        <p>
          The variable "{variableName}" is used in{" "}
          {rulesUsingVariable.length === 1
            ? "1 rule"
            : `${rulesUsingVariable.length} rules`}
          . Deleting it may cause unexpected behavior.
        </p>
        <p>Rules using this variable:</p>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {rulesUsingVariable.map(({ rule }) => (
            <li key={rule.id}>{getRuleName(rule)}</li>
          ))}
        </ul>
      </ModalBody>
      <ModalFooter>
        <Button color="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button color="danger" onClick={onConfirm}>
          Delete Anyway
        </Button>
      </ModalFooter>
    </Modal>
  );
};

type PendingDeleteState = {
  variableId: string;
  variableName: string;
  rulesUsingVariable: FindRulesResult;
} | null;

/**
 * Returns the common value across all actors for a given accessor, or undefined if values differ.
 */
function getCommonValue<T>(actors: Actor[], getValue: (actor: Actor) => T): T | undefined {
  if (actors.length === 0) return undefined;
  const firstValue = getValue(actors[0]!);
  const allSame = actors.every((a) => getValue(a) === firstValue);
  return allSame ? firstValue : undefined;
}

/**
 * Checks if a variable value is mixed across multiple actors.
 * Returns true if actors have different values for the variable.
 */
function isVariableValueMixed(actors: Actor[], variableId: string): boolean {
  if (actors.length <= 1) return false;
  const firstValue = actors[0]!.variableValues[variableId];
  return !actors.every((a) => a.variableValues[variableId] === firstValue);
}

export const ContainerPaneVariables = ({
  character,
  actor,
  actors = [],
  world,
  readonly = false,
}: {
  character: Character;
  actor: Actor | null;
  actors?: Actor[];
  world: WorldMinimal;
  readonly?: boolean;
}) => {
  const dispatch = useDispatch();
  const selectedToolId = useEditorSelector((state) => state.ui.selectedToolId);
  const selectedActors = useEditorSelector((state) => state.ui.selectedActors);
  const recording = useEditorSelector((state) => state.recording);
  const isRecording = !!recording.characterId;
  // During recording, Level and World value edits should land on the after
  // world so they become rule actions; otherwise they edit the live game
  // state directly.
  const levelTargetWorld = isRecording ? recording.afterWorld : world;
  const levelTargetStage = getCurrentStageForWorld(levelTargetWorld);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteState>(null);
  const [subTab, setSubTab] = useState<VariablesSubTab>("character");

  // Chararacter and actor variables

  const _onClickVar = (id: string, event: React.MouseEvent) => {
    if (selectedToolId === TOOLS.TRASH) {
      // Check if this variable is used in any rules
      const rulesUsingVariable = findRules(character, ruleUsesVariable(id));

      if (rulesUsingVariable.length > 0) {
        // Show confirmation dialog instead of deleting
        const variableName = character.variables[id]?.name || "Untitled";
        setPendingDelete({ variableId: id, variableName, rulesUsingVariable });
      } else {
        // No rules use this variable, safe to delete
        dispatch(deleteCharacterVariable(character.id, id));
      }

      if (!event.shiftKey) {
        dispatch(selectToolId(TOOLS.POINTER));
      }
    }
  };

  const _onConfirmDelete = () => {
    if (pendingDelete) {
      dispatch(deleteCharacterVariable(character.id, pendingDelete.variableId));
      setPendingDelete(null);
    }
  };

  const _onCancelDelete = () => {
    setPendingDelete(null);
  };

  const _onChangeVarDefinition = (
    id: string,
    changes: Partial<Character["variables"][0]>,
    undoMergeKey?: string,
  ) => {
    dispatch(
      withUndoMergeKey(
        upsertCharacter(character.id, {
          variables: {
            [id]: changes,
          },
        }),
        undoMergeKey,
      ),
    );
  };

  const _onChangeVarValue = (id: string, value: string | undefined, undoMergeKey?: string) => {
    if (!selectedActors) {
      _onChangeVarDefinition(id, { defaultValue: value }, undoMergeKey);
      return;
    }
    dispatch(
      withUndoMergeKey(
        changeActors(selectedActors, {
          variableValues: {
            [id]: value,
          },
        }),
        undoMergeKey,
      ),
    );
  };

  // Globals

  const _onChangeGlobalDefinition = (globalId: string, changes: DeepPartial<Global>) => {
    dispatch(upsertGlobal(world.id, globalId, changes));
  };

  const _onChangeGlobalValue = (
    globalId: string,
    value: string | undefined,
    undoMergeKey?: string,
  ) => {
    dispatch(
      withUndoMergeKey(upsertGlobal(levelTargetWorld.id, globalId, { value }), undoMergeKey),
    );
  };

  const _onClickGlobal = (globalId: string, event: React.MouseEvent) => {
    if (selectedToolId === TOOLS.TRASH) {
      dispatch(deleteGlobal(world.id, globalId));
      if (!event.shiftKey) {
        dispatch(selectToolId(TOOLS.POINTER));
      }
    }
  };

  // Stage variables — definitions are world-scoped but values are per-stage.
  // The right-panel section reads/writes the currently-selected stage's value.

  const _onRenameStageVariable = (stageVariableId: string, changes: Partial<StageVariable>) => {
    // Only `name` and a random variable's range are editable here; values
    // live on the stage, not the definition.
    if ("name" in changes) {
      dispatch(upsertStageVariable(world.id, stageVariableId, { name: changes.name }));
    }
    if ("random" in changes && changes.random) {
      dispatch(upsertStageVariable(world.id, stageVariableId, { random: changes.random }));
    }
  };

  const _onChangeStageVariableValue = (
    stageVariableId: string,
    value: string | undefined,
    undoMergeKey?: string,
  ) => {
    if (!levelTargetStage) return;
    dispatch(
      withUndoMergeKey(
        setStageVariableValue(levelTargetWorld.id, levelTargetStage.id, stageVariableId, value),
        undoMergeKey,
      ),
    );
  };

  const _onClickStageVariable = (stageVariableId: string, event: React.MouseEvent) => {
    if (selectedToolId === TOOLS.TRASH) {
      dispatch(deleteStageVariable(world.id, stageVariableId));
      if (!event.shiftKey) {
        dispatch(selectToolId(TOOLS.POINTER));
      }
    }
  };

  function _renderCharacterSection() {
    const actorValues = actor ? actor.variableValues : {};

    return (
      <div className="variables-grid">
        {actor && (
          <>
            {readonly ? (
              <ReadonlyAppearanceGridItem
                actor={actor}
                spritesheet={character.spritesheet}
                appearance={getCommonValue(actors, (a) => a.appearance)}
              />
            ) : (
              <AppearanceGridItem
                actor={actor}
                spritesheet={character.spritesheet}
                appearance={getCommonValue(actors, (a) => a.appearance)}
                transform={getCommonValue(actors, (a) => a.transform)}
                onChange={(appearance, transform) => {
                  dispatch(changeActors(selectedActors!, { appearance, transform }));
                }}
              />
            )}
            {readonly ? (
              <>
                <ReadonlyPositionGridItem
                  actor={actor}
                  coordinate="x"
                  value={getCommonValue(actors, (a) => a.position.x)}
                />
                <ReadonlyPositionGridItem
                  actor={actor}
                  coordinate="y"
                  value={getCommonValue(actors, (a) => a.position.y)}
                />
              </>
            ) : (
              <>
                <PositionGridItem
                  actor={actor}
                  coordinate="x"
                  value={getCommonValue(actors, (a) => a.position.x)}
                  onChange={(x) => {
                    dispatch(changeActors(selectedActors!, { position: { ...actor.position, x } }));
                  }}
                />
                <PositionGridItem
                  actor={actor}
                  coordinate="y"
                  value={getCommonValue(actors, (a) => a.position.y)}
                  onChange={(y) => {
                    dispatch(changeActors(selectedActors!, { position: { ...actor.position, y } }));
                  }}
                />
              </>
            )}
          </>
        )}
        {Object.values(character.variables).map((definition) => (
          <VariableGridItem
            disabled={selectedToolId !== TOOLS.POINTER}
            readonly={readonly}
            draggable={!!actor && selectedToolId === TOOLS.POINTER}
            actorId={actor ? actor.id : null}
            key={definition.id}
            definition={definition}
            value={actorValues[definition.id]}
            isMixed={isVariableValueMixed(actors, definition.id)}
            onClick={_onClickVar}
            onChangeDefinition={_onChangeVarDefinition}
            onChangeValue={_onChangeVarValue}
          />
        ))}
        {Object.values(character.variables).length === 0 && (
          <div className="empty">
            Add variables (like "age" or "health") that each {character.name} will have.
          </div>
        )}
      </div>
    );
  }

  function _renderWorldSection() {
    return (
      <div className="variables-grid">
        {Object.values(world.globals).map((definition) => (
          <VariableGridItem
            draggable={true}
            actorId={null}
            disabled={selectedToolId !== TOOLS.POINTER}
            readonly={readonly}
            key={definition.id}
            definition={definition}
            value={levelTargetWorld.globals[definition.id]?.value || ""}
            onClick={_onClickGlobal}
            onChangeDefinition={_onChangeGlobalDefinition}
            onChangeValue={_onChangeGlobalValue}
          />
        ))}
      </div>
    );
  }

  function _renderLevelSection() {
    const definitions = Object.values(world.stageVariables);
    const values = levelTargetStage ? levelTargetStage.variableValues : {};
    return (
      <div className="variables-grid">
        {definitions.map((definition) => (
          <VariableGridItem
            draggable={true}
            actorId={null}
            kind="stageVariable"
            disabled={selectedToolId !== TOOLS.POINTER}
            readonly={readonly}
            key={definition.id}
            definition={definition}
            value={values[definition.id] ?? ""}
            onClick={_onClickStageVariable}
            onChangeDefinition={_onRenameStageVariable}
            onChangeValue={_onChangeStageVariableValue}
          />
        ))}
        {definitions.length === 0 && (
          <div className="empty">
            Add a Level Variable (like "difficulty") that every Level has, with values set per Level.
          </div>
        )}
      </div>
    );
  }

  // The Character pill carries the selection context (which actor / how many)
  // that used to live in an in-panel header above the variable boxes.
  const characterLabel = character
    ? actors.length > 1
      ? `${character.name} (${actors.length} selected)`
      : actor
        ? `${character.name} at (${actor.position.x},${actor.position.y})`
        : `${character.name} (Defaults)`
    : "Character";

  return (
    <>
      <div className="inspector-subnav">
        <Nav pills className="inspector-subnav-pills">
          <NavItem>
            <NavLink
              active={subTab === "character"}
              onClick={() => setSubTab("character")}
              title={characterLabel}
            >
              {characterLabel}
            </NavLink>
          </NavItem>
          <NavItem>
            <NavLink active={subTab === "level"} onClick={() => setSubTab("level")}>
              Level
            </NavLink>
          </NavItem>
          <NavItem>
            <NavLink active={subTab === "world"} onClick={() => setSubTab("world")}>
              World
            </NavLink>
          </NavItem>
        </Nav>
        <AddVariableButton character={character} section={subTab} />
      </div>
      <div className={`scroll-container variables-pane`}>
        <div className="scroll-container-contents">
          {subTab === "character" &&
            (character ? (
              <div className="variables-section">{_renderCharacterSection()}</div>
            ) : (
              <div className="empty">Please select a character.</div>
            ))}
          {subTab === "level" && (
            <div className="variables-section">{_renderLevelSection()}</div>
          )}
          {subTab === "world" && (
            <div className="variables-section">{_renderWorldSection()}</div>
          )}
        </div>

        {pendingDelete && (
          <VariableInUseModal
            variableName={pendingDelete.variableName}
            rulesUsingVariable={pendingDelete.rulesUsingVariable}
            onConfirm={_onConfirmDelete}
            onCancel={_onCancelDelete}
          />
        )}
      </div>
    </>
  );
};
