import u from "updeep";
import * as Types from "../constants/action-types";
import initialState from "./initial-state";
import worldReducer from "./world-reducer";

import {
  Actor,
  Characters,
  EditorState,
  MathOperation,
  RecordingState,
  Rule,
  RuleAction,
  RuleCondition,
  RuleTreeFlowItemCheck,
  World,
  WorldMinimal,
} from "../../types";
import { Actions } from "../actions";
import {
  getAfterWorldForRecording,
  offsetForEditingRule,
} from "../components/stage/recording/utils";
import { WORLDS } from "../constants/constants";
import { defaultAppearanceId } from "../utils/character-helpers";
import { DOOR_VARIABLE_IDS } from "../utils/door-constants";
import {
  defaultOperationForValueChange,
  extentByShiftingExtent,
  operandForValueChange,
} from "../utils/recording-helpers";
import { getCurrentStageForWorld } from "../utils/selectors";
import { actorFilledPoints, getVariableValue } from "../utils/stage-helpers";
import WorldOperator from "../utils/world-operator";

function stateForEditingRule(
  rule: Rule | RuleTreeFlowItemCheck,
  entireState: EditorState,
) {
  const { world, characters } = entireState;

  const offset = offsetForEditingRule(rule.extent, world);
  const operator = WorldOperator(u({ id: WORLDS.BEFORE }, world) as World, characters);
  let beforeWorld = operator.resetForRule(rule, { offset, applyActions: false }) as WorldMinimal;
  // Rules saved before the picture followed its conditions can disagree
  // with them, so draw them the way the conditions say.
  for (const condition of rule.conditions) {
    if (condition.enabled) {
      beforeWorld = beforeWorldShowingCondition(beforeWorld, condition);
    }
  }
  return {
    ruleId: rule.id,
    characterId: rule.actors[rule.mainActorId].characterId,
    actorId: rule.mainActorId,
    conditions: u.constant(rule.conditions),
    actions: "actions" in rule ? u.constant(rule.actions) : u.constant(null),
    extent: u.constant(extentByShiftingExtent(rule.extent, offset)),
    beforeWorld: u.constant(beforeWorld),
  };
}

/**
 * An "appearance is X" condition says what the actor looks like in the before
 * picture, so draw the actor that way. Otherwise changing the condition leaves
 * the picture showing the old appearance (and the after picture, built from
 * it, does too).
 */
export function beforeWorldShowingCondition<T extends WorldMinimal>(
  beforeWorld: T,
  condition: RuleCondition,
): T {
  const { left, right, comparator } = condition;
  if (
    comparator !== "=" ||
    !("actorId" in left) ||
    left.variableId !== "appearance" ||
    !("constant" in right)
  ) {
    return beforeWorld;
  }
  const stage = getCurrentStageForWorld(beforeWorld);
  const actor = stage?.actors[left.actorId];
  if (!stage || !actor || actor.appearance === right.constant) {
    return beforeWorld;
  }
  return u(
    { stages: { [stage.id]: { actors: { [actor.id]: { appearance: right.constant } } } } },
    beforeWorld,
  ) as T;
}

function isActionForSameVarOrGlobal(r: RuleAction, n: RuleAction) {
  if (n.type === "global" && r.type === "global" && r.global === n.global) {
    return true;
  }
  if (
    n.type === "stageVariable" &&
    r.type === "stageVariable" &&
    r.stageVariable === n.stageVariable
  ) {
    return true;
  }
  if (
    n.type === "variable" &&
    r.type === "variable" &&
    r.variable === n.variable &&
    r.actorId === n.actorId
  ) {
    return true;
  }
  return false;
}

function recordingReducer(
  state = initialState.recording,
  action: Actions,
  entireState: EditorState,
) {
  const { world, characters } = entireState;

  const nextState = Object.assign({}, state, {
    beforeWorld: worldReducer(state.beforeWorld, action, entireState),
  });

  if (
    nextState.actions &&
    state.afterWorld &&
    "worldId" in action &&
    action.worldId &&
    action.worldId === state.afterWorld.id
  ) {
    // Look at what was modified in the after stage and create a rule action for it.
    // Normally, rule actions are appended to the list of actions in the rule, but
    // if you modify a var or global you've already modified in the rule, the new
    // action replaces it. There isn't any value in intra-rule changes.
    const recordingActions = buildActionsFromStageActions(state, action, characters);
    if (recordingActions) {
      nextState.actions = [
        ...nextState.actions.filter(
          (r) => !recordingActions.some((n) => isActionForSameVarOrGlobal(n, r)),
        ),
        ...recordingActions,
      ];
    }
  }

  switch (action.type) {
    case Types.SETUP_RECORDING_FOR_ACTOR: {
      const { actor } = action;
      const filled = actorFilledPoints(actor, characters);

      return u(
        {
          ruleId: null,
          characterId: actor.characterId,
          actorId: actor.id,
          actions: u.constant([]),
          conditions: u.constant([
            {
              left: { actorId: actor.id, variableId: "appearance" },
              right: { constant: actor.appearance },
              enabled: true,
              comparator: "=",
              key: "main-actor-appearance",
            },
          ] satisfies RuleCondition[]),
          beforeWorld: u.constant(u({ id: WORLDS.BEFORE }, world)),
          afterWorld: u.constant(u({ id: WORLDS.AFTER }, world)),
          extent: u.constant({
            xmin: Math.min(...filled.map((f) => f.x)),
            xmax: Math.max(...filled.map((f) => f.x)),
            ymin: Math.min(...filled.map((f) => f.y)),
            ymax: Math.max(...filled.map((f) => f.y)),
            ignored: {},
          }),
        },
        nextState,
      );
    }
    case Types.SETUP_RECORDING_FOR_CHARACTER: {
      const character = characters[action.characterId];

      const initialRule: Rule = {
        mainActorId: "dude",
        actions: [],
        type: "rule",
        id: "",
        name: "Untitled Rule",
        conditions: [],
        extent: { xmin: 0, ymin: 0, xmax: 0, ymax: 0, ignored: {} },
        actors: {
          dude: {
            id: "dude",
            variableValues: {},
            appearance: defaultAppearanceId(character.spritesheet),
            characterId: action.characterId,
            position: { x: 0, y: 0 },
          },
        },
      };
      return u(stateForEditingRule(initialRule, entireState), nextState);
    }
    case Types.EDIT_RULE_RECORDING: {
      return u(stateForEditingRule(action.rule, entireState), nextState);
    }
    case Types.SETUP_CHECK_RECORDING_FOR_ACTOR: {
      // Initial creation of a precondition check with a selected actor on the
      // world stage. Uses the full world as beforeWorld so the user can expand
      // the extent to see surrounding actors.
      const stage = getCurrentStageForWorld(world);
      const actor = stage?.actors[action.actorId];
      if (actor) {
        const filled = actorFilledPoints(actor, characters);
        return u(
          {
            ruleId: action.check.id,
            characterId: actor.characterId,
            actorId: actor.id,
            actions: u.constant(null),
            conditions: u.constant([
              {
                left: { actorId: actor.id, variableId: "appearance" },
                right: { constant: actor.appearance },
                enabled: true,
                comparator: "=",
                key: "main-actor-appearance",
              },
            ]),
            beforeWorld: u.constant(u({ id: WORLDS.BEFORE }, world)),
            extent: u.constant({
              xmin: Math.min(...filled.map((f) => f.x)),
              xmax: Math.max(...filled.map((f) => f.x)),
              ymin: Math.min(...filled.map((f) => f.y)),
              ymax: Math.max(...filled.map((f) => f.y)),
              ignored: {},
            }),
          },
          nextState,
        );
      }
      // Fallback: if actor not found, use the standard editing path
      return u(stateForEditingRule(action.check, entireState), nextState);
    }
    case Types.FINISH_RECORDING: {
      return Object.assign({}, initialState.recording);
    }
    case Types.CANCEL_RECORDING: {
      return Object.assign({}, initialState.recording);
    }
    case Types.UPSERT_RECORDING_CONDITION: {
      const { condition } = action;
      if (condition.enabled === false) {
        return u(
          { conditions: u.reject((i: RuleCondition) => i.key === condition.key) },
          nextState,
        );
      }
      return u(
        {
          conditions: u.constant(
            nextState.conditions.some((c) => c.key === condition.key)
              ? nextState.conditions.map((c) => (c.key === condition.key ? condition : c))
              : [...nextState.conditions, condition],
          ),
          beforeWorld: beforeWorldShowingCondition(nextState.beforeWorld, condition),
        },
        nextState,
      );
    }
    case Types.UPDATE_RECORDING_ACTIONS: {
      const { actions } = action;
      return u({ actions: u.constant(actions) }, nextState);
    }
    case Types.SET_RECORDING_EXTENT: {
      // find the primary actor, make sure the extent still includes it
      const extent = Object.assign({}, action.extent);
      for (const world of [nextState.beforeWorld]) {
        const stage = getCurrentStageForWorld(world);
        const mainActor = Object.values(stage!.actors || {}).find(
          (a) => a.id === nextState.actorId,
        );
        if (mainActor) {
          extent.xmin = Math.min(extent.xmin, mainActor.position.x);
          extent.ymin = Math.min(extent.ymin, mainActor.position.y);
          extent.xmax = Math.max(extent.xmax, mainActor.position.x);
          extent.ymax = Math.max(extent.ymax, mainActor.position.y);
        }
      }

      return u({ extent }, nextState);
    }
    case Types.TOGGLE_RECORDING_SQUARE_IGNORED: {
      const { x, y } = action.position;
      const { xmin, xmax, ymin, ymax } = nextState.extent;

      if (x < xmin || x > xmax || y < ymin || y > ymax) {
        return nextState;
      }
      const key = `${x},${y}`;
      const ignored = nextState.extent.ignored[key] ? u.omit(key) : { [key]: true };
      return u({ extent: { ignored } }, nextState);
    }
    case Types.DELETE_CHARACTER: {
      // Cancel recording if the character being recorded is the one deleted.
      if (nextState.characterId === action.characterId) {
        return Object.assign({}, initialState.recording);
      }
      return nextState;
    }
    default:
      return nextState;
  }
}

/**
 * How to record changing a variable from its value in the before picture to
 * `after`. Kids almost always mean "add 1" or "subtract 1" when they bump a
 * score or a counter by one, so record that instead of "Put" the new value,
 * which would leave the score stuck there. Comparing against the before
 * picture (not the last value typed) means that editing it again still says
 * what the rule does overall.
 */
function variableOperationForChange(
  before: string | null | undefined,
  after: string,
): { operation: MathOperation; value: { constant: string } } {
  const operation =
    before === null || before === undefined ? "set" : defaultOperationForValueChange(before, after);
  if (operation === "set") {
    return { operation, value: { constant: after } };
  }
  return { operation, value: { constant: `${operandForValueChange(before!, after, operation)}` } };
}

// A door's destination is a square on the stage, so moving it by one is still
// "Put", or the door's target would drift each time the rule runs.
const ABSOLUTE_ACTOR_VARIABLE_IDS: string[] = Object.values(DOOR_VARIABLE_IDS);

function buildActionsFromStageActions(
  { actorId, actions, beforeWorld, afterWorld }: RecordingState,
  action: Actions,
  characters: Characters,
): RuleAction[] | null {
  const beforeStage = getCurrentStageForWorld(beforeWorld)!;
  const mainActorBeforePosition = beforeStage.actors[actorId!].position;

  const doorActorAtPosition = (x: number, y: number): Actor | null => {
    for (const a of Object.values(beforeStage.actors)) {
      if (a.position.x !== x || a.position.y !== y) continue;
      if (characters[a.characterId]?.kind === "door") return a;
    }
    return null;
  };

  // A door to another level takes the actor off this one, and the game would
  // stay here without it. So also switch to the door's level, which kids can
  // delete if they're sending something other than the player through. Only
  // once per rule, and never over a level change the rule already makes.
  // The rule can run on any door of this kind, so switch to the level of the
  // door it goes through, not the one in the picture.
  let changesLevel = (actions ?? []).some(
    (a) => a.type === "global" && a.global === "selectedStageId",
  );
  const levelChangeForDoor = (door: Actor): RuleAction | null => {
    const character = characters[door.characterId];
    const destStageId =
      (character && getVariableValue(door, character, DOOR_VARIABLE_IDS.destinationStage, "=")) ||
      beforeStage.id;
    if (changesLevel || destStageId === beforeStage.id || !beforeWorld.stages[destStageId]) {
      return null;
    }
    changesLevel = true;
    return {
      type: "global",
      global: "selectedStageId",
      operation: "set",
      value: { actorId: door.id, variableId: DOOR_VARIABLE_IDS.destinationStage },
    };
  };

  switch (action.type) {
    case Types.UPSERT_ACTORS: {
      return action.upserts
        .flatMap(({ id: actorId, values }): RuleAction | RuleAction[] | null => {
          const existing = afterWorld && getCurrentStageForWorld(afterWorld)?.actors[actorId];
          if (!existing) {
            return {
              type: "create",
              actor: values as Actor,
              actorId: actorId,
              offset: {
                x: values.position!.x! - mainActorBeforePosition.x,
                y: values.position!.y! - mainActorBeforePosition.y,
              },
            };
          }
          if ("position" in values) {
            const pos = values.position!;
            if (pos.x === existing.position.x && pos.y === existing.position.y) {
              return null;
            }
            const moveAction: RuleAction = {
              type: "move",
              actorId: actorId,
              offset: {
                x: pos.x! - mainActorBeforePosition.x,
                y: pos.y! - mainActorBeforePosition.y,
              },
            };
            const door = doorActorAtPosition(pos.x!, pos.y!);
            if (door && door.id !== actorId) {
              const levelChange = levelChangeForDoor(door);
              return [
                moveAction,
                { type: "teleport", actorId, doorActorId: door.id },
                ...(levelChange ? [levelChange] : []),
              ];
            }
            return moveAction;
          }
          if ("variableValues" in values) {
            // Dragging a door's destination changes x and y together.
            const beforeActor = beforeStage.actors[actorId];
            const character = characters[existing.characterId];
            return Object.entries(values.variableValues || {}).flatMap(
              ([key, value]): RuleAction[] => {
                if (existing.variableValues[key] === value) {
                  return [];
                }
                const beforeValue =
                  beforeActor && character && !ABSOLUTE_ACTOR_VARIABLE_IDS.includes(key)
                    ? getVariableValue(beforeActor, character, key, "=")
                    : null;
                return [
                  {
                    type: "variable",
                    actorId: actorId,
                    variable: key,
                    ...variableOperationForChange(beforeValue, value ?? ""),
                  },
                ];
              },
            );
          }

          if ("transform" in values && (existing.transform ?? "0") !== (values.transform ?? "0")) {
            return {
              type: "transform",
              actorId: actorId,
              operation: "set",
              value: { constant: values.transform! },
            };
          }
          if ("appearance" in values && existing.appearance !== values.appearance) {
            return {
              type: "appearance",
              actorId: actorId,
              value: { constant: values.appearance! },
            };
          }
          return null;
        })
        .filter((a): a is RuleAction => !!a);
    }
    case Types.DELETE_ACTORS: {
      return action.actorIds.map((actorId) => ({
        type: "delete",
        actorId,
      }));
    }
    case Types.SET_STAGE_VARIABLE_VALUE: {
      // Editing a stage variable's value during recording becomes a
      // stageVariable rule action so the rule reproduces the change.
      const value = action.value ?? "";
      const id = action.stageVariableId;
      if (afterWorld?.stages[action.stageId]?.variableValues[id] === value) {
        return null;
      }
      const beforeValues = (beforeWorld.stages[action.stageId] ?? beforeStage).variableValues;
      return [
        {
          type: "stageVariable",
          stageVariable: id,
          ...variableOperationForChange(beforeValues[id], value),
        },
      ];
    }
    case Types.UPSERT_GLOBAL: {
      // Same for a world variable's value. Other changes (a rename, a random
      // range) edit the definition, not the game, so they aren't actions.
      if (!("value" in action.changes)) {
        return null;
      }
      const value = action.changes.value ?? "";
      if (afterWorld?.globals[action.globalId]?.value === value) {
        return null;
      }
      // Built-in globals (Current Level, Key Pressed...) hold ids, not numbers.
      const beforeGlobal = beforeWorld.globals[action.globalId];
      const beforeValue = beforeGlobal && !("type" in beforeGlobal) ? beforeGlobal.value : null;
      return [
        {
          type: "global",
          global: action.globalId,
          ...variableOperationForChange(beforeValue, value),
        },
      ];
    }
    default:
      return null;
  }
}

export default function recordingReducerWithDerivedState(
  state = initialState.recording,
  action: Actions,
  entireState: EditorState,
) {
  const nextState = recordingReducer(state, action, entireState) as RecordingState;

  if (
    !nextState.afterWorld ||
    nextState.beforeWorld !== state.beforeWorld ||
    nextState.actions !== state.actions
  ) {
    nextState.afterWorld = getAfterWorldForRecording(
      nextState.beforeWorld,
      entireState.characters,
      nextState,
    ) as WorldMinimal & { id: WORLDS.AFTER };
  }

  return nextState;
}
