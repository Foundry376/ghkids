/* eslint-disable @typescript-eslint/no-explicit-any */

import { Game } from "../types";
import {
  BUILTIN_STAGE_VARIABLE_IDS,
  BUILTIN_STAGE_VARIABLE_INITIAL_VALUES,
  BUILTIN_STAGE_VARIABLES,
} from "./utils/builtin-stage-variables";
import { migrateGameCoordinates } from "./utils/coordinate-migration";
import { canonicalKey } from "./utils/keys";
import { makeId } from "./utils/utils";

export function applyValueChanges(value: any) {
  if (value === "none") {
    return "0";
  }
  if (`${value}`.endsWith("deg")) {
    return `${value}`.replace("deg", "");
  }
  if (value === "flip-xy") {
    return "180";
  }
  return value;
}

function migrateKeyCondition(condition: any) {
  const keypressOnLeft = condition.left?.globalId === "keypress";
  const keypressOnRight = condition.right?.globalId === "keypress";
  const value = keypressOnLeft ? condition.right : keypressOnRight ? condition.left : null;
  if (value && "constant" in value && ["string", "number"].includes(typeof value.constant)) {
    value.constant = canonicalKey(value.constant);
  }
}

function migrateRuleKeys(rule: any) {
  if (rule.type === "group-event" && rule.event === "key" && rule.code != null) {
    rule.code = canonicalKey(rule.code);
  }
  for (const condition of rule.conditions || []) {
    migrateKeyCondition(condition);
  }
  for (const condition of rule.check?.conditions || []) {
    migrateKeyCondition(condition);
  }
}

/**
 * Nov 4 2026 - the dice condition, a { random: { min, max } } rule value, was
 * replaced by random variables. Each dice condition gets its own variable so it
 * keeps rolling independently: in a "first" group, a shared roll would mean a
 * second "random <= 10" could never pass on a tick where the first one failed.
 */
function migrateDiceConditions(characters: any) {
  for (const character of Object.values<any>(characters ?? {})) {
    const migrateConditions = (scenario: any) => {
      for (const condition of scenario?.conditions ?? []) {
        for (const side of ["left", "right"]) {
          const random = condition[side]?.random;
          if (!random) continue;
          const variableId = makeId("var");
          character.variables ||= {};
          character.variables[variableId] = {
            id: variableId,
            name: "Random",
            defaultValue: "0",
            random,
          };
          condition[side] = { actorId: scenario.mainActorId, variableId };
        }
      }
    };
    const migrateRules = (rules: any[] | undefined) => {
      for (const rule of rules ?? []) {
        migrateConditions(rule);
        migrateConditions(rule.check);
        migrateRules(rule.rules);
      }
    };
    migrateRules(character.rules);
  }
}

export function applyDataMigrations(game: Game): Game {
  // Camera Follow moving from the World to each level doesn't touch anything
  // the saved ui points at, so it runs before the "did anything change" check
  // below. Otherwise every game saved before the move would lose its saved ui
  // (like its playback speed) the next time it opened.
  const nonmigrated = JSON.stringify(migrateCameraFollowToLevels(JSON.parse(JSON.stringify(game))));
  const migrationErrors: Error[] = [];

  const result = JSON.parse(nonmigrated, (key, value) => {
    try {
      if (key === "transform") {
        return applyValueChanges(value);
      }

      // Note this runs on each layer of the rules tree, character.rules and rule-flow-item.rules
      if (key === "rules" && value instanceof Array) {
        for (const rule of value) {
          // Rule boxes (event and flow groups) have no conditions or actions.
          // Giving them empty ones would count as a change on every load, and a
          // changed game loses its saved ui (like its playback speed) below.
          const isRuleBox = rule.type === "group-event" || rule.type === "group-flow";
          // Jun 22 2025 Updates to Rule Actions. action.to becomes action.value and
          // action.value is now a RuleValue.
          if (!rule.actions && !isRuleBox) {
            rule.actions = [];
          }
          if (!rule.conditions && !isRuleBox) {
            rule.conditions = [];
          }
          for (const action of rule.actions ?? []) {
            if ("to" in action) {
              action.value = action.to;
              delete action.to;
            }
            if ("transform" in action && !action.value) {
              action.value = { constant: "0" };
            }
            if ("value" in action && action.value === null) {
              action.value = { constant: "0" };
            }
            if ("value" in action && typeof action.value !== "object") {
              action.value = { constant: `${applyValueChanges(action.value)}` };
            }
          }

          if (rule.conditions && !(rule.conditions instanceof Array)) {
            rule.conditions = Object.entries(rule.conditions).flatMap(
              ([actorIdOrGlobal, conditions]: [string, any]) => {
                return Object.entries(conditions).map(([conditionId, condition]: [string, any]) => {
                  // V0 => V1 - moving away from conditionIds that specify what property is being cosntrained
                  if (!("type" in condition)) {
                    condition.comparator ||= "=";
                    if (conditionId === "transform") {
                      condition.type = "transform";
                    } else if (conditionId === "appearance") {
                      condition.type = "appearance";
                    } else if (!condition.type) {
                      condition.type = "variable";
                      condition.variableId = conditionId;
                    }
                  }

                  // Jun 22 2025 - changing from "thing" + "value" to "left" + "right" and encoding both
                  // in the same style.
                  if (!("left" in condition)) {
                    if (actorIdOrGlobal === "globals") {
                      condition.left = { globalId: actorIdOrGlobal };
                      condition.right ||= condition.value;
                    }
                    if (condition.type === "transform") {
                      condition.left = { variableId: "transform", actorId: actorIdOrGlobal };
                      condition.right ||= {
                        constant: `${rule.actors[actorIdOrGlobal].transform ?? "0"}`.replace(
                          "deg",
                          "",
                        ),
                      };
                    }
                    if (condition.type === "appearance") {
                      condition.left = { variableId: "appearance", actorId: actorIdOrGlobal };
                      condition.right ||= { constant: rule.actors[actorIdOrGlobal].appearance };
                    }
                    if (condition.type === "variable") {
                      condition.left = {
                        variableId: condition.variableId,
                        actorId: actorIdOrGlobal,
                      };
                      condition.right ||= {
                        constant: `${rule.actors[actorIdOrGlobal].variableValues[condition.variableId] || "0"}`,
                      };
                    }
                    if (condition.enabled === undefined) {
                      condition.enabled = true;
                    }
                    if (!condition.right || !Object.keys(condition.right).length) {
                      throw new Error("Invalid condition right side");
                    }
                    if (!condition.left || !Object.keys(condition.left).length) {
                      throw new Error("Invalid condition left side");
                    }
                    condition.key = makeId("condition");
                    delete condition.value;
                    delete condition.type;
                    delete condition.variableId;
                  }
                  return condition;
                });
              },
            );
          }

          migrateRuleKeys(rule);
        }
      }
    } catch (err) {
      migrationErrors.push(err as Error);
      console.error(`[Migration Error]: ${(err as Error).stack}`, key, value);
    }
    return value;
  });
  // Synthesize characterZOrder from existing characters if missing
  if (result.data && result.data.characters && !result.data.characterZOrder) {
    result.data.characterZOrder = Object.keys(result.data.characters);
  }

  // Run stage-variable backfill on both the committed data and the unsaved
  // draft (if any) — both can be picked as the source world by editor-page.
  applyStageVariableMigrations(result.data?.world);
  applyStageVariableMigrations(result.unsavedData?.world);

  migrateDiceConditions(result.data?.characters);
  migrateDiceConditions(result.unsavedData?.characters);

  const migrated = JSON.stringify(result);

  // A game that has never been saved (a new game on this computer) has only
  // unsavedData, and data is null.
  if (migrated !== nonmigrated && result.data) {
    delete result.data.ui;
    delete result.data.recording;
    console.log(result);
  }

  if (migrationErrors.length > 0) {
    console.warn(
      `[Data Migration] ${migrationErrors.length} error(s) occurred during migration. ` +
        `Some game data may not have been migrated correctly.`,
    );
  }

  // V1 -> V2 coordinate-system migration: flip stored Y values so internal
  // coordinates use Y-up with origin (0, 0) at the bottom-left. Idempotent —
  // a world already at version >= 2 is returned unchanged. Reads stage.height
  // (legacy) to compute the Y flip, so it must run before we strip it below.
  const finalResult = migrateGameCoordinates(result);

  // With coordinate migration done, the legacy stage.width/stage.height fields
  // are no longer needed — width and height now live in stage.variableValues.
  stripLegacyStageDimensions(finalResult.data?.world);
  stripLegacyStageDimensions(finalResult.unsavedData?.world);
  return finalResult;
}

/**
 * Stage-variable backfill on a single world. Idempotent — a world that's
 * already been migrated is returned unchanged.
 */
function applyStageVariableMigrations(world: any) {
  if (!world) return;
  if (!world.stageVariables) {
    world.stageVariables = {};
  }
  // Ensure built-in stage variables (width, wrapX, ...) exist on the world.
  // Existing saves keep whatever order they were serialized in.
  for (const [id, def] of Object.entries(BUILTIN_STAGE_VARIABLES)) {
    if (!world.stageVariables[id]) {
      world.stageVariables[id] = { ...def };
    }
  }
  if (world.stages) {
    for (const stageId of Object.keys(world.stages)) {
      const s = world.stages[stageId];
      if (!s) continue;
      if (!s.variableValues) {
        s.variableValues = {};
      }
      // Fold legacy Stage fields into per-stage variableValues. Note: we
      // leave s.width/s.height in place until AFTER migrateGameCoordinates
      // runs (it needs the dimensions to flip Y-down → Y-up).
      if ("wrapX" in s && s.variableValues.wrapX === undefined) {
        s.variableValues.wrapX = s.wrapX ? "true" : "false";
      }
      if ("wrapY" in s && s.variableValues.wrapY === undefined) {
        s.variableValues.wrapY = s.wrapY ? "true" : "false";
      }
      if ("width" in s && s.variableValues.width === undefined) {
        s.variableValues.width = String(s.width);
      }
      if ("height" in s && s.variableValues.height === undefined) {
        s.variableValues.height = String(s.height);
      }
      // Fold legacy stage.scale (a multiplier of 40px, or "fit" sentinel for
      // both zoom-fill + zoom-fit at multiplier 1) into a pixel tile size.
      if ("scale" in s && s.variableValues.tileSize === undefined) {
        if (s.scale === "fit") {
          s.variableValues.tileSize = "40";
          if (s.zoomToFill === undefined) s.zoomToFill = true;
          if (s.zoomToFit === undefined) s.zoomToFit = true;
        } else {
          const mult = typeof s.scale === "number" && Number.isFinite(s.scale) ? s.scale : 1;
          s.variableValues.tileSize = String(Math.round(mult * 40));
        }
      }
      // Fold legacy stage.background (color or url(...) string) directly into
      // variableValues.background — nothing else in the pipeline needs it,
      // unlike stage.height which the coord migration depends on.
      if ("background" in s && s.variableValues.background === undefined) {
        s.variableValues.background = String(s.background);
      }
      delete s.wrapX;
      delete s.wrapY;
      delete s.scale;
      delete s.background;
    }
  }
  // Stage variables no longer carry a world-level default. The invariant is
  // that every defined stage variable has an explicit value on every stage.
  // For each variable, populate any stage missing it with the (legacy)
  // definition default if any, otherwise the variable's seed initial. Then
  // strip defaultValue from the definitions.
  for (const id of Object.keys(world.stageVariables)) {
    const def = world.stageVariables[id];
    const seed = def?.defaultValue ?? BUILTIN_STAGE_VARIABLE_INITIAL_VALUES[id] ?? "0";
    if (world.stages) {
      for (const stageId of Object.keys(world.stages)) {
        const s = world.stages[stageId];
        if (!s) continue;
        if (s.variableValues[id] === undefined) {
          s.variableValues[id] = seed;
        }
      }
    }
    if (def && "defaultValue" in def) {
      delete def.defaultValue;
    }
  }
}

function stripLegacyStageDimensions(world: any) {
  if (!world?.stages) return;
  for (const stageId of Object.keys(world.stages)) {
    const s = world.stages[stageId];
    if (!s) continue;
    delete s.width;
    delete s.height;
  }
}

const CAMERA_FOLLOW = BUILTIN_STAGE_VARIABLE_IDS.cameraFollow;

/**
 * Dec 2026: Camera Follow was one World variable shared by every level, so a
 * game that switched levels lost the camera unless a rule set it again. Now
 * it's a built-in Level variable. The level that has the followed actor keeps
 * following it, the others start empty, and rules that set or check the World
 * variable use the level's instead. Idempotent.
 */
export function migrateCameraFollowToLevels(game: any) {
  for (const data of [game?.data, game?.unsavedData]) {
    if (!data) continue;
    migrateCameraFollowInWorld(data.world);
    migrateCameraFollowInWorld(data.recording?.beforeWorld);
    migrateCameraFollowInWorld(data.recording?.afterWorld);
    retargetCameraFollowRules(data.characters);
    retargetCameraFollowRules(data.recording);
  }
  return game;
}

function migrateCameraFollowInWorld(world: any) {
  if (!world) return;
  const legacy = world.globals?.[CAMERA_FOLLOW];
  if (!world.stageVariables) {
    world.stageVariables = {};
  }
  if (!world.stageVariables[CAMERA_FOLLOW]) {
    // Right after the other built-ins, where a new game has it.
    const entries = Object.entries(world.stageVariables);
    const background = entries.findIndex(([id]) => id === BUILTIN_STAGE_VARIABLE_IDS.background);
    entries.splice(background === -1 ? entries.length : background + 1, 0, [
      CAMERA_FOLLOW,
      { ...BUILTIN_STAGE_VARIABLES[CAMERA_FOLLOW] },
    ]);
    world.stageVariables = Object.fromEntries(entries);
  }
  for (const stage of Object.values<any>(world.stages ?? {})) {
    if (!stage) continue;
    if (!stage.variableValues) {
      stage.variableValues = {};
    }
    if (stage.variableValues[CAMERA_FOLLOW] === undefined) {
      const followed = legacy?.value;
      stage.variableValues[CAMERA_FOLLOW] = followed && stage.actors?.[followed] ? followed : "";
    }
  }
  if (legacy) {
    delete world.globals[CAMERA_FOLLOW];
    // Saved history entries are diffs that include the World variable.
    world.history = [];
  }
}

/** Point rule actions and conditions at the level's Camera Follow. */
function retargetCameraFollowRules(node: any) {
  if (Array.isArray(node)) {
    node.forEach(retargetCameraFollowRules);
    return;
  }
  if (!node || typeof node !== "object") return;
  if (node.type === "global" && node.global === CAMERA_FOLLOW) {
    // An action: "Put <actor> into Camera Follow".
    node.type = "stageVariable";
    node.stageVariable = CAMERA_FOLLOW;
    delete node.global;
  }
  if (node.globalId === CAMERA_FOLLOW) {
    // One side of a condition.
    node.stageVariableId = CAMERA_FOLLOW;
    delete node.globalId;
  }
  Object.values(node).forEach(retargetCameraFollowRules);
}
