import u from "updeep";
import {
  Actor,
  ActorTransform,
  Character,
  Characters,
  EvaluatedCondition,
  EvaluatedRuleDetails,
  EvaluatedRuleDetailsMap,
  EvaluatedSquare,
  FrameInput,
  Globals,
  HistoryItem,
  HistorySnapshot,
  Position,
  PositionRelativeToWorld,
  Rule,
  RuleCondition,
  RuleTreeEventItem,
  RuleTreeFlowItem,
  RuleTreeFlowItemAll,
  RuleTreeFlowItemCheck,
  RuleTreeFlowItemFirst,
  RuleTreeFlowItemRandom,
  RuleTreeFlowLoopItem,
  RuleTreeItem,
  Stage,
  StageVariable,
  World,
  WorldMinimal,
} from "../../types";
import {
  BUILTIN_STAGE_VARIABLE_IDS,
  getStageCameraFollow,
  getStageHeight,
  getStageVariableValue,
  getStageWidth,
  getStageWrapX,
  getStageWrapY,
} from "./builtin-stage-variables";
import { DOOR_VARIABLE_IDS } from "./door-constants";
import { FrameAccumulator } from "./frame-accumulator";
import { diff as historyDiffFn, unpatch as historyUnpatch } from "./history-diff";
import { canonicalKey } from "./keys";
import { getCurrentStageForWorld } from "./selectors";
import {
  actorFillsPoint,
  actorIntersectsExtent,
  applyTransformOperation,
  applyVariableOperation,
  comparatorMatches,
  getVariableValue,
  pointByAdding,
  resolveRuleValue,
  rollRandomInRange,
  RuleValueContext,
  shuffleArray,
  sortActorIdsByTickOrder,
} from "./stage-helpers";
import { deepClone, makeId } from "./utils";
import { coerceToBoundedInteger } from "./variable-coercion";
import {
  CONTAINER_TYPES,
  FLOW_BEHAVIORS,
  MAX_HISTORY_LENGTH,
  MAX_LOOP_ITERATIONS,
} from "./world-constants";

/**
 * What going back to the start puts back: the parts of the world a tick can
 * change (the same ones a history entry covers), on every level, since a run
 * can switch levels or teleport actors between them. These are references,
 * not copies - ticks replace these objects rather than changing them.
 */
function startSnapshotOf(world: WorldMinimal): HistorySnapshot {
  return {
    globals: world.globals,
    evaluatedRuleDetails: world.evaluatedRuleDetails,
    stages: Object.fromEntries(
      Object.entries(world.stages).map(([id, stage]) => [
        id,
        { actors: stage.actors, variableValues: stage.variableValues },
      ]),
    ),
  };
}

/** Whether the game has run since the last edit, so there's a start to go back to. */
export function canRewindToStart(world: World): boolean {
  return !!world.startSnapshot || (world.history?.length ?? 0) > 0;
}

/**
 * Returns the world to the state it was in before the game was run. Editing
 * the world clears the history (and the start snapshot), so this is the state
 * the world was in when the last edit was made.
 *
 * The history only keeps the newest MAX_HISTORY_LENGTH ticks, so this restores
 * the snapshot tick() took when the run began rather than unticking. Worlds
 * without one (made before the snapshot existed) are unticked as far as their
 * history goes. The result has no snapshot, so it's what gets saved.
 */
export function rewindWorldToStart(world: World, characters: Characters): World {
  const { startSnapshot: start, ...rest } = world;
  if (start) {
    const updates: Record<string, unknown> = {
      globals: u.constant(start.globals),
      evaluatedRuleDetails: u.constant(start.evaluatedRuleDetails),
      // Deleting a level is an edit, which drops the snapshot, so every level
      // in it should still exist. Skip any that doesn't rather than recreate it.
      stages: Object.fromEntries(
        Object.entries(start.stages)
          .filter(([id]) => world.stages[id])
          .map(([id, stage]) => [
            id,
            {
              actors: u.constant(stage.actors),
              variableValues: u.constant(stage.variableValues),
            },
          ]),
      ),
      evaluatedTickFrames: u.constant([]),
      evaluatedSounds: u.constant([]),
      history: u.constant([]),
    };
    return u(updates, rest) as World;
  }

  let current = world;

  while (current.history && current.history.length > 0) {
    let previous: World;
    try {
      previous = WorldOperator(current, characters).untick() as World;
    } catch (error) {
      console.error("Could not rewind the world any further.", error);
      break;
    }
    // Defend against an untick that can't consume the entry it was given -
    // the loop is driven by the history shrinking.
    if (!previous.history || previous.history.length >= current.history.length) {
      break;
    }
    current = previous;
  }

  return current;
}

/**
 * The result of evaluating one node of a character's rule tree.
 *
 * `applied` is "did anything in here fire this tick" — it drives the highlight
 * the editor draws on rules that ran, so a node that fired on an earlier pass
 * of the tick stays applied even when a later pass skips it. `stop` is the
 * flow-control verdict: "this node ran the actor's rule for the tick, so the
 * container around it should stop looking". They differ for "Do All & Continue"
 * groups, which can apply plenty and still hand control back to their parent.
 */
type TickOutcome = { applied: boolean; stop: boolean };

export default function WorldOperator(
  previousWorld: WorldMinimal,
  characters: Characters,
  // Layering of the characters on the stage, bottom-most first. tick() visits
  // actors in this order (top-most first) so execution order matches what the
  // user sees. Callers that only untick or reset for a rule can omit it.
  characterZOrder: string[] = [],
) {
  let stage: Stage;
  let stageVariableValues: Record<string, string>;
  let stageVariables: Record<string, StageVariable>;
  let globals: Globals;
  let actors: { [actorId: string]: Actor };
  let input: FrameInput;
  let evaluatedRuleDetails: EvaluatedRuleDetailsMap = {};
  let frameAccumulator: FrameAccumulator;
  let sounds: string[] = [];
  let crossStageActorsForDestStage: { [destStageId: string]: { [actorId: string]: Actor } } = {};
  // Levels whose Camera Follow a door changed this tick (see "teleport").
  let crossStageCameraFollow: { [destStageId: string]: string } = {};

  // A level's variable values once this tick's doors are done with it.
  const variableValuesAfterTeleports = (destStageId: string, destStage: Stage) =>
    destStageId in crossStageCameraFollow
      ? {
          ...destStage.variableValues,
          [BUILTIN_STAGE_VARIABLE_IDS.cameraFollow]: crossStageCameraFollow[destStageId],
        }
      : destStage.variableValues;

  // Built once per tick/resetForRule. Members are references to the mutable
  // closure state above, so in-place mutations during applyRule are visible
  // through ctx without rebuilding it.
  let ctx: RuleValueContext;

  /**
   * For a condition comparing Clicked Actor with an actor (= or !=), which
   * side Clicked Actor is on. Clicked Actor holds one actor, but a kid can
   * click several between two ticks, so these compare against all of them.
   */
  function clickSideOf(condition: RuleCondition): "left" | "right" | null {
    if (condition.comparator !== "=" && condition.comparator !== "!=") {
      return null;
    }
    const onLeft = "globalId" in condition.left && condition.left.globalId === "click";
    const onRight = "globalId" in condition.right && condition.right.globalId === "click";
    return onLeft === onRight ? null : onLeft ? "left" : "right";
  }

  function conditionMatches(condition: RuleCondition, left: string | null, right: string | null) {
    if (condition.comparator === "=" || condition.comparator === "!=") {
      // The global is comma-joined for display, but equality means membership
      // when several physical keys are held at once.
      const keypressOnLeft = "globalId" in condition.left && condition.left.globalId === "keypress";
      const keypressOnRight =
        "globalId" in condition.right && condition.right.globalId === "keypress";

      if (keypressOnLeft !== keypressOnRight) {
        const key = keypressOnLeft ? right : left;
        const pressed = key !== null && input.keys[canonicalKey(key)] === true;
        return condition.comparator === "=" ? pressed : !pressed;
      }

      // Equality means "was this actor clicked?", so every clicked actor's
      // "Clicked Actor = this" rule fires, not just the first one's.
      const clickSide = clickSideOf(condition);
      if (clickSide) {
        const actorId = clickSide === "left" ? right : left;
        const clicked = actorId !== null && input.clicks[actorId] === true;
        return condition.comparator === "=" ? clicked : !clicked;
      }
    }
    return comparatorMatches(condition.comparator, left, right);
  }

  function wrappedPosition({ x, y }: PositionRelativeToWorld) {
    // World coordinates are 1-indexed (bottom-left = (1, 1)). Wrap relative to
    // the [1, dim] range: shift to 0-based, mod, then shift back. All four
    // stage settings are read through the stage's variableValues map so a
    // rule action that mutates wrap/width/height takes effect mid-tick.
    const wrap = (n: number, d: number) => ((((n - 1) % d) + d) % d) + 1;
    const stageProps = { variableValues: stageVariableValues };
    const wrapX = getStageWrapX(stageProps);
    const wrapY = getStageWrapY(stageProps);
    const width = getStageWidth(stageProps);
    const height = getStageHeight(stageProps);
    const o = {
      x: wrapX ? wrap(x, width) : x,
      y: wrapY ? wrap(y, height) : y,
    };
    if (o.x < 1 || o.y < 1 || o.x > width || o.y > height) {
      return null;
    }
    return o;
  }

  type ActorLookupFn = (referencedActorId: string) => Actor[];

  function actorsMatch(
    stageActor: Actor,
    ruleActor: Actor,
    conditions: RuleCondition[],
    stageActorsForId: ActorLookupFn | "avoiding-recursion",
  ) {
    if (ruleActor.characterId !== stageActor.characterId) {
      return false;
    }

    const character = characters[stageActor.characterId];
    const rconditions = conditions.filter(
      (a) =>
        a.enabled &&
        (("actorId" in a.left && a.left.actorId === ruleActor.id) ||
          ("actorId" in a.right && a.right.actorId === ruleActor.id)),
    );

    for (const condition of rconditions) {
      const { left, right, comparator } = condition;
      if (("actorId" in left || "actorId" in right) && stageActorsForId === "avoiding-recursion") {
        continue;
      }

      const leftValue: [string | null, Actor | null][] =
        "actorId" in left
          ? (stageActorsForId as ActorLookupFn)(left.actorId).map((actor) => [
              getVariableValue(actor, character, left.variableId, comparator),
              actor,
            ])
          : [[resolveRuleValue(left, comparator, actors, ctx), null]];

      const rightValue: [string | null, Actor | null][] =
        "actorId" in right
          ? (stageActorsForId as ActorLookupFn)(right.actorId).map((actor) => [
              getVariableValue(actor, character, right.variableId, comparator),
              actor,
            ])
          : [[resolveRuleValue(right, comparator, actors, ctx), null]];

      let found = false;
      for (const leftOpt of leftValue) {
        for (const rightOpt of rightValue) {
          if (conditionMatches(condition, leftOpt[0], rightOpt[0])) {
            found = true;
          }
        }
      }
      if (!found) {
        return false;
      }
    }
    return true;
  }

  function actorsAtPosition(position: Position | null) {
    if (!position) {
      return null;
    }
    return Object.values(actors).filter(
      (a) => a.position.x === position.x && a.position.y === position.y,
    );
  }

  function ActorOperator(me: Actor) {
    function tickAllRules(): TickOutcome {
      const actor = actors[me.id];
      if (!actor) {
        return { applied: false, stop: false }; // actor was deleted by another rule
      }
      const struct = characters[actor.characterId];
      return tickRulesTree(struct);
    }

    type RuleTreeContainer =
      | RuleTreeFlowItemFirst
      | RuleTreeFlowItemRandom
      | RuleTreeFlowItemAll
      | RuleTreeFlowLoopItem
      | RuleTreeEventItem
      | Character;

    // A "Do All & Continue" group is transparent to the flow control around it:
    // it runs every child, and its parent moves on to the next sibling whether
    // or not anything inside fired. Anything else that fires stops its parent.
    function isContinueContainer(rule: RuleTreeItem) {
      return rule.type === CONTAINER_TYPES.FLOW && rule.behavior === FLOW_BEHAVIORS.ALL;
    }

    function tickRulesTree(struct: RuleTreeContainer): TickOutcome {
      let rules = [...struct.rules];
      if ("behavior" in struct && struct.behavior === FLOW_BEHAVIORS.RANDOM) {
        rules = shuffleArray(rules);
      }
      const isAll = "behavior" in struct && struct.behavior === FLOW_BEHAVIORS.ALL;

      // perf note: avoid creating empty evaluatedRuleDetails entries if no rules are evaluated
      let iterations = 1;
      if ("behavior" in struct && struct.behavior === FLOW_BEHAVIORS.LOOP) {
        iterations = loopIterationCount(struct);
      }

      let anyApplied = false;
      let anyStopped = false;
      for (let ii = 0; ii < iterations; ii++) {
        let iterationApplied = false;
        for (const rule of rules) {
          const { details, stop } = tickRule(rule);

          // Store details for this rule - always update to avoid stale data
          evaluatedRuleDetails[me.id] = evaluatedRuleDetails[me.id] || {};
          evaluatedRuleDetails[me.id][rule.id] = details;

          if (details.passed) {
            iterationApplied = true;
          }
          if (stop) {
            anyStopped = true;
            if (!isAll) {
              break;
            }
          }
        }
        if (!iterationApplied) {
          // Between iterations only this actor's own actions change the board,
          // so once an iteration applies nothing every later one is blocked
          // too. Stop rather than spinning out a large loopCount for nothing.
          break;
        }
        anyApplied = true;
      }

      // Store container-level details (simplified - just tracks if any child passed)
      if ("id" in struct) {
        evaluatedRuleDetails[me.id] = evaluatedRuleDetails[me.id] || {};
        evaluatedRuleDetails[me.id][struct.id] = {
          passed: anyApplied,
          conditions: [],
          squares: [],
          matchedActors: {},
        };
      }

      return { applied: anyApplied, stop: anyStopped };
    }

    function loopIterationCount(struct: RuleTreeFlowLoopItem): number {
      if ("constant" in struct.loopCount && struct.loopCount.constant) {
        return struct.loopCount.constant;
      }
      if ("variableId" in struct.loopCount && struct.loopCount.variableId) {
        const actor = actors[me.id];
        const character = characters[actor.characterId];
        const raw = getVariableValue(actor, character, struct.loopCount.variableId, "=");
        // A variable can hold anything a rule put in it, and this one decides
        // how long we spin: a word means "don't loop" rather than NaN (which
        // would quietly skip the body), and a huge number is capped so a
        // runaway count can't freeze the tab mid-tick.
        return coerceToBoundedInteger(raw, { min: 0, max: MAX_LOOP_ITERATIONS, fallback: 0 });
      }
      return 1;
    }

    function tickRule(rule: RuleTreeItem): { details: EvaluatedRuleDetails; stop: boolean } {
      const emptyDetails: EvaluatedRuleDetails = {
        passed: false,
        conditions: [],
        squares: [],
        matchedActors: {},
      };

      // Comments are annotations only — never evaluated.
      if (rule.type === "comment") {
        return { details: emptyDetails, stop: false };
      }

      // Skip disabled rules
      if (rule.enabled === false) {
        return { details: emptyDetails, stop: false };
      }

      if (rule.type === CONTAINER_TYPES.EVENT) {
        const eventPassed = checkEvent(rule);
        if (!eventPassed) {
          return { details: emptyDetails, stop: false };
        }
        const children = tickRulesTree(rule);
        return { details: { ...emptyDetails, passed: children.applied }, stop: children.stop };
      } else if (rule.type === CONTAINER_TYPES.FLOW) {
        if (rule.check) {
          const checkResult = checkRuleScenario(rule.check);
          if (!checkResult.passed) {
            return { details: checkResult.details, stop: false };
          }
        }
        const children = tickRulesTree(rule);
        // "Do All & Continue" never ends its parent's pass, however much fired
        // inside it. Every other container passes its children's verdict up, so
        // a group whose only firing child was a "continue" group leaves the
        // parent still looking for a rule to run.
        const stop = isContinueContainer(rule) ? false : children.stop;
        return { details: { ...emptyDetails, passed: children.applied }, stop };
      }

      // Actual rule evaluation
      const result = checkRuleScenario(rule);
      if (result.passed && result.stageActorForId) {
        // When several actors were clicked, the rule's actions see the one
        // its "Clicked Actor = ..." condition matched in Clicked Actor.
        const clickValue = globals.click.value;
        const matchedClick = result.clickedActorId;
        if (matchedClick && matchedClick !== clickValue) {
          globals.click.value = matchedClick;
        }
        applyRule(rule, { stageActorForId: result.stageActorForId, createActorIds: true });
        if (matchedClick && matchedClick !== clickValue) {
          globals.click.value = clickValue;
        }
      }
      return { details: result.details, stop: result.details.passed };
    }

    function checkEvent(trigger: RuleTreeEventItem) {
      if (trigger.event === "key") {
        return trigger.code == null ? false : input.keys[canonicalKey(trigger.code)];
      }
      if (trigger.event === "click") {
        return input.clicks[me.id];
      }
      if (trigger.event === "idle") {
        return true;
      }
      throw new Error(`Unknown trigger event: ${trigger.event}`);
    }

    type CheckRuleScenarioResult = {
      passed: boolean;
      stageActorForId: { [ruleActorId: string]: Actor } | null;
      /** The clicked actor a passing "Clicked Actor = ..." condition matched. */
      clickedActorId?: string | null;
      details: EvaluatedRuleDetails;
    };

    function checkRuleScenario(
      rule: Rule | NonNullable<RuleTreeFlowItem["check"]>,
    ): CheckRuleScenarioResult {
      const ruleActorsUsed = new Set<string>(); // x-y-ruleactorId
      // The rule is being checked for `me`, so its main actor is `me` - not
      // another actor of the same character sharing the square.
      const self = actors[me.id];
      const stageActorsForRuleActorIds: { [ruleActorId: string]: Actor } = self
        ? { [rule.mainActorId]: self }
        : {};
      const ruleActorIdsForStageActorIds: { [stageActorId: string]: string } = self
        ? { [self.id]: rule.mainActorId }
        : {};
      // Rule actors and stage actors pair up one to one: a pair can meet again
      // on another square the actor covers, but neither can pair with another.
      const isFreeFor = (ruleActor: Actor, stageActor: Actor) =>
        (!stageActorsForRuleActorIds[ruleActor.id] ||
          stageActorsForRuleActorIds[ruleActor.id] === stageActor) &&
        (!ruleActorIdsForStageActorIds[stageActor.id] ||
          ruleActorIdsForStageActorIds[stageActor.id] === ruleActor.id);

      // Initialize details tracking
      const squares: EvaluatedSquare[] = [];
      const conditions: EvaluatedCondition[] = [];
      let clickedActorId: string | null = null;
      let failedAt: EvaluatedRuleDetails["failedAt"] | undefined;

      const makeFailResult = (
        reason: EvaluatedRuleDetails["failedAt"],
      ): CheckRuleScenarioResult => ({
        passed: false,
        stageActorForId: null,
        details: {
          passed: false,
          failedAt: reason,
          squares,
          conditions,
          matchedActors: Object.fromEntries(
            Object.entries(stageActorsForRuleActorIds).map(([k, v]) => [k, v.id]),
          ),
        },
      });

      /** Ben Note: We now allow conditions to specify other actors on the RHS
       * of the equation. This, combined with the fact that you can `ignoreExtraActors`,
       * means there are edge cases (two actors of the same character with different
       * variable values on top of each other) where we need a proper "constraint solver".
       *
       * This is currently a single pass matching system that looks at each square in the rule
       * once. I think we'd need to look at each square, identify posibilities, and then
       * narrow the solution space by evaluating constraints.
       *
       * Since this is such an edge case, I'm implementing a simpler solution:
       *
       * When a condition references another actor at a position, we find stage actors
       * at that position that match (via stageActorsForReferencedActorId) and match
       * if ANY of them meet the condition. Given two conditions on an actor in the same tile,
       * the actor used to match condition 1 may not be the one used to match condition 2.
       *
       * To avoid circular dependencies (eg: Rule 1 says A match B and rule 2 says B match A),
       * we don't evaluate other referential conditions when looking for matches in
       * stageActorsForReferencedActorId. (See () => false passed on 207 below.)
       */
      const stageActorsForReferencedActorId = (otherActorId: string): Actor[] => {
        if (stageActorsForRuleActorIds[otherActorId]) {
          return [stageActorsForRuleActorIds[otherActorId]];
        }
        const oactor = rule.actors[otherActorId];
        if (!oactor) {
          return []; // this seems it should not happen
        }
        const stagePosition = wrappedPosition(pointByAdding(me.position, oactor.position));
        if (!stagePosition) {
          return [];
        }
        const ocandidates = actorsAtPosition(stagePosition);
        if (!ocandidates) {
          return [];
        }
        return ocandidates.filter((ostage) =>
          actorsMatch(ostage, oactor, rule.conditions, "avoiding-recursion"),
        );
      };

      for (let x = rule.extent.xmin; x <= rule.extent.xmax; x++) {
        for (let y = rule.extent.ymin; y <= rule.extent.ymax; y++) {
          const ignoreExtraActors = rule.extent.ignored[`${x},${y}`];

          // Square coordinates are 0-based relative to the extent origin so that
          // the overlay renderer can position them with extentXMin + sq.x/y.
          const sx = x - rule.extent.xmin;
          const sy = y - rule.extent.ymin;

          // Ben Note: `actorFillsPoint` is not "wrapping-aware". If adding the x,y offset
          // causes wrapping, we need to consider actors extending into the offscreen
          // (non-existent) tile and actors at the wrapped tile position.
          const unwrappedStagePos = pointByAdding(me.position, { x, y });
          const wrappedStagePos = wrappedPosition(unwrappedStagePos);
          if (wrappedStagePos === null) {
            squares.push({ x: sx, y: sy, passed: false, reason: "offscreen" });
            if (!failedAt) failedAt = "extent-square";
            continue; // Continue to collect all square results
          }
          const stageActorsAtPos = Object.values(actors).filter(
            (actor) =>
              actorFillsPoint(actor, characters, unwrappedStagePos) ||
              actorFillsPoint(actor, characters, wrappedStagePos),
          );
          const ruleActorsAtPos = Object.values(rule.actors).filter(
            (actor) =>
              actorFillsPoint(actor, characters, { x, y }) &&
              !ruleActorsUsed.has(`${actor.id}-${x}-${y}`),
          );
          if (stageActorsAtPos.length !== ruleActorsAtPos.length && !ignoreExtraActors) {
            squares.push({
              x: sx,
              y: sy,
              passed: false,
              reason: "actor-count-mismatch",
              expectedActorCount: ruleActorsAtPos.length,
              actualActorCount: stageActorsAtPos.length,
            });
            if (!failedAt) failedAt = "extent-square";
            continue; // Continue to collect all square results
          }

          // Match stage actors to rule actors using two-phase matching:
          //
          // Phase 1 (full match): Use actorsMatch which checks character AND conditions.
          // This is needed to disambiguate when multiple actors of the same character
          // exist in a rule (e.g., two zombies with different appearances). Conditions
          // help determine which stage actor corresponds to which rule actor.
          //
          // Phase 2 (character-only fallback): If no full match, try matching by
          // character only. This provides better UI feedback - squares show green when
          // the right character is present, even if conditions fail. Conditions are
          // then evaluated separately and shown with their own status indicators.
          // For actual rule execution, the full match is still required.
          let squarePassed = true;
          for (const s of stageActorsAtPos) {
            let match = ruleActorsAtPos.find(
              (r) =>
                isFreeFor(r, s) &&
                actorsMatch(s, r, rule.conditions, stageActorsForReferencedActorId),
            );

            if (!match) {
              match = ruleActorsAtPos.find(
                (r) =>
                  isFreeFor(r, s) &&
                  r.characterId === s.characterId &&
                  !ruleActorsUsed.has(`${r.id}-${wrappedStagePos.x}-${wrappedStagePos.y}`),
              );
            }

            if (match) {
              stageActorsForRuleActorIds[match.id] = s;
              ruleActorIdsForStageActorIds[s.id] = match.id;
              ruleActorsUsed.add(`${match.id}-${wrappedStagePos.x}-${wrappedStagePos.y}`);
            } else if (!ignoreExtraActors) {
              squarePassed = false;
            }
          }

          if (squarePassed) {
            squares.push({ x: sx, y: sy, passed: true, reason: "ok" });
          } else {
            squares.push({
              x: sx,
              y: sy,
              passed: false,
              reason: "actor-match-failed",
              expectedActorCount: ruleActorsAtPos.length,
              actualActorCount: stageActorsAtPos.length,
            });
            if (!failedAt) failedAt = "extent-square";
          }
        }
      }

      // Check if we found all the actors required for conditions + actions
      let hasMissingRequiredActor = false;
      for (const ruleActorId of getActionAndConditionActorIds(rule)) {
        if (!stageActorsForRuleActorIds[ruleActorId]) {
          hasMissingRequiredActor = true;
          if (!failedAt) failedAt = "missing-required-actor";
          break;
        }
      }

      // Check if any actions call for offsets that are not valid positions on the stage
      if (!failedAt && "actions" in rule && rule.actions) {
        for (const action of rule.actions) {
          if ("offset" in action && action.offset) {
            const stagePos = wrappedPosition(pointByAdding(me.position, action.offset));
            if (stagePos === null) {
              failedAt = "action-offset-invalid";
              break;
            }
          }
        }
      }

      // Evaluate all conditions for detailed feedback.
      // This allows us to show which specific conditions passed/failed.
      // We need matched actors to resolve condition values, so skip if we couldn't match actors.
      if (!hasMissingRequiredActor) {
        for (const condition of rule.conditions) {
          if (!condition.enabled) continue;

          const left = resolveRuleValue(
            condition.left,
            condition.comparator,
            stageActorsForRuleActorIds,
            ctx,
          );
          const right = resolveRuleValue(
            condition.right,
            condition.comparator,
            stageActorsForRuleActorIds,
            ctx,
          );
          const passed = conditionMatches(condition, left, right);
          // A passing "Clicked Actor = X" matched X, which may not be the
          // actor the global names when several were clicked: show X.
          const clickSide = condition.comparator === "=" && passed && clickSideOf(condition);
          if (clickSide) {
            clickedActorId = clickSide === "left" ? right : left;
          }
          conditions.push({
            conditionKey: condition.key,
            passed,
            leftValue: clickSide === "left" ? clickedActorId : left,
            rightValue: clickSide === "right" ? clickedActorId : right,
          });
          if (!passed && !failedAt) {
            failedAt = "condition-failed";
          }
        }
      }

      // Return failure if anything failed
      if (failedAt) {
        return makeFailResult(failedAt);
      }

      return {
        passed: true,
        stageActorForId: stageActorsForRuleActorIds,
        clickedActorId,
        details: {
          passed: true,
          squares,
          conditions,
          matchedActors: Object.fromEntries(
            Object.entries(stageActorsForRuleActorIds).map(([k, v]) => [k, v.id]),
          ),
        },
      };
    }

    function getActionAndConditionActorIds(rule: Rule | NonNullable<RuleTreeFlowItem["check"]>) {
      const requiredActorIds: string[] = [];

      if ("actions" in rule && rule.actions) {
        for (const action of rule.actions) {
          if ("actorId" in action && rule.actors[action.actorId]) {
            requiredActorIds.push(action.actorId);
          }
          if (action.type === "teleport" && rule.actors[action.doorActorId]) {
            requiredActorIds.push(action.doorActorId);
          }
        }
      }
      for (const { left, right } of rule.conditions) {
        for (const side of [left, right]) {
          if (!("actorId" in side)) {
            continue;
          }
          const actor = rule.actors[side.actorId];
          if (!actor || !actorIntersectsExtent(actor, characters, rule.extent)) {
            continue;
          }
          requiredActorIds.push(side.actorId);
        }
      }

      return requiredActorIds;
    }

    function applyRule(
      rule: Rule,
      opts: {
        // Mapping between the actors referenced in the rule and the actors present
        // on the stage in the correct scenario positions. Note: this is mutated.
        stageActorForId: { [ruleActorId: string]: Actor };

        // Pass true to give actors created by this rule unique IDs. Pass false to
        // give new actors the IDs that are referenced by the rule actions (to
        // show the rule editor after state.)
        createActorIds: boolean;
      },
    ) {
      const origin = deepClone(me.position);
      const { stageActorForId, createActorIds } = opts;

      rule.actions.forEach((action, actionIdx) => {
        if (action.type === "create") {
          const nextPos = wrappedPosition(pointByAdding(origin, action.offset));
          if (!nextPos) {
            throw new Error(`Action cannot create at this position`);
          }
          const nextActor = Object.assign(deepClone(action.actor), {
            id: createActorIds ? makeId("actor") : action.actorId,
            position: nextPos,
            variableValues: {},
          });
          // An actor born mid-tick missed this tick's roll; give it one now so
          // rules that check it this tick don't all see the default value.
          rollRandomVariablesForActor(nextActor);
          frameAccumulator?.push({ ...nextActor, actionIdx });
          actors[nextActor.id] = nextActor;

          // Note: Allow subsequent lookups to use the actor's real new ID on the stage
          // OR the actor's ID within the rule. The latter is important if the rule
          // creates the actor and then moves them, etc.
          stageActorForId[nextActor.id] = nextActor;
          stageActorForId[action.actorId] = nextActor;
        } else if (action.type === "global") {
          const global = globals[action.global];
          const value = resolveRuleValue(action.value, "=", stageActorForId, ctx) ?? "";
          if (!global) {
            // Camera Follow used to be a World variable. A rule from back then
            // that the data migration didn't reach points this level's camera.
            const cameraFollowId = BUILTIN_STAGE_VARIABLE_IDS.cameraFollow;
            if (action.global === cameraFollowId && stageVariables[cameraFollowId]) {
              stageVariableValues[cameraFollowId] = applyVariableOperation(
                getStageCameraFollow({ variableValues: stageVariableValues }),
                action.operation,
                value,
              );
            }
            // Otherwise the global was deleted - skip this action
            return;
          }
          // Current Level can only be a level that exists. A door's level of
          // "None" (stay here) or a deleted level leaves the game where it is.
          if ("type" in global && global.type === "stage" && !previousWorld.stages[value]) {
            return;
          }
          global.value = applyVariableOperation(global.value, action.operation, value);
        } else if (action.type === "stageVariable") {
          if (!stageVariables[action.stageVariable]) {
            // Stage variable was deleted - skip this action
            return;
          }
          const current = getStageVariableValue(action.stageVariable, stageVariableValues);
          const value = resolveRuleValue(action.value, "=", stageActorForId, ctx) ?? "";
          stageVariableValues[action.stageVariable] = applyVariableOperation(
            current,
            action.operation,
            value,
          );
        } else if (action.type === "sound") {
          sounds.push(action.url);
        } else if ("actorId" in action && action.actorId) {
          // find the actor on the stage that matches
          const stageActor = stageActorForId[action.actorId];
          if (!stageActor) {
            throw new Error(
              `Action ${JSON.stringify(action)} references an actor which is not in rule.actors (${
                action.actorId
              }. Have: ${JSON.stringify(stageActorForId)}`,
            );
          }
          if (action.type === "move") {
            const nextPos = wrappedPosition(
              "delta" in action
                ? pointByAdding(stageActor.position, action.delta!)
                : pointByAdding(origin, action.offset!),
            );
            if (!nextPos) {
              // Move would go offscreen on a non-wrapping stage - skip this action
              // This can happen with delta-based moves that can't be validated upfront
              return;
            }
            stageActor.position = nextPos;
            if (action.animationStyle !== "skip") {
              frameAccumulator?.push({
                ...stageActor,
                actionIdx,
                animationStyle: action.animationStyle,
              });
            }
          } else if (action.type === "teleport") {
            const door = stageActorForId[action.doorActorId];
            if (!door) {
              return;
            }
            const doorCharacter = characters[door.characterId];
            if (doorCharacter?.kind !== "door") {
              return;
            }
            const destXStr = getVariableValue(
              door,
              doorCharacter,
              DOOR_VARIABLE_IDS.destinationX,
              "=",
            );
            const destYStr = getVariableValue(
              door,
              doorCharacter,
              DOOR_VARIABLE_IDS.destinationY,
              "=",
            );
            const destStageRaw =
              getVariableValue(door, doorCharacter, DOOR_VARIABLE_IDS.destinationStage, "=") ?? "";

            const destX = Number(destXStr);
            const destY = Number(destYStr);
            if (!Number.isFinite(destX) || !Number.isFinite(destY)) {
              return;
            }
            const destStageId = destStageRaw || stage.id;

            if (destStageId === stage.id) {
              stageActor.position = { x: destX, y: destY };
              frameAccumulator?.push({ ...stageActor, actionIdx, animationStyle: "none" });
            } else {
              const destStage = previousWorld.stages[destStageId];
              if (!destStage) {
                return;
              }
              crossStageActorsForDestStage[destStageId] =
                crossStageActorsForDestStage[destStageId] ?? deepClone(destStage.actors);
              const teleported: Actor = {
                ...stageActor,
                position: { x: destX, y: destY },
              };
              crossStageActorsForDestStage[destStageId][stageActor.id] = teleported;
              // The camera follows its actor through doors: the other level's
              // camera follows it there, whatever that level followed before.
              if (getStageCameraFollow({ variableValues: stageVariableValues }) === stageActor.id) {
                crossStageCameraFollow[destStageId] = stageActor.id;
              }
              delete actors[stageActor.id];
              delete stageActorForId[action.actorId];
            }
          } else if (action.type === "delete") {
            delete actors[stageActor.id];
            if (action.animationStyle !== "skip") {
              frameAccumulator?.push({
                ...stageActor,
                actionIdx,
                deleted: true,
                animationStyle: action.animationStyle,
              });
            }
          } else if (action.type === "appearance") {
            stageActor.appearance = resolveRuleValue(action.value, "=", stageActorForId, ctx) ?? "";
            if (action.animationStyle !== "skip") {
              frameAccumulator?.push({
                ...stageActor,
                actionIdx,
                animationStyle: action.animationStyle,
              });
            }
          } else if (action.type === "transform") {
            const value = resolveRuleValue(
              action.value,
              "=",
              stageActorForId,
              ctx,
            ) as ActorTransform;
            const next = applyTransformOperation(
              stageActor.transform ?? "0",
              action.operation ?? "set",
              value,
            );
            stageActor.transform = next;
            if (action.animationStyle !== "skip") {
              frameAccumulator?.push({
                ...stageActor,
                actionIdx,
                animationStyle: action.animationStyle,
              });
            }
          } else if (action.type === "variable") {
            const current =
              getVariableValue(
                stageActor,
                characters[stageActor.characterId],
                action.variable,
                "=",
              ) ?? "0";
            const value = resolveRuleValue(action.value, "=", stageActorForId, ctx) ?? "";
            const next = applyVariableOperation(current, action.operation, value);

            if (action.variable === "x" || action.variable === "y") {
              const numValue = Number(next);
              if (!isNaN(numValue)) {
                const coord = action.variable as "x" | "y";
                const wrappedPos = wrappedPosition({
                  ...stageActor.position,
                  [coord]: numValue,
                });
                if (wrappedPos) {
                  stageActor.position = wrappedPos;
                }
              }
            } else {
              stageActor.variableValues[action.variable] = next;
            }
          } else {
            throw new Error(`Not sure how to apply action: ${action}`);
          }
        } else {
          throw new Error(`Not sure how to apply action: ${action}`);
        }
      });
    }

    return {
      applyRule,
      checkRuleScenario,
      tickAllRules,
    };
  }

  function resetForRule(
    rule: Rule | RuleTreeFlowItemCheck,
    { offset, applyActions }: { offset: Position; applyActions: boolean },
  ) {
    // read-only things
    const currentStage = getCurrentStageForWorld(previousWorld);
    if (!currentStage) {
      // No stages exist - return world unchanged
      return previousWorld;
    }
    stage = currentStage;

    // mutable things
    globals = deepClone(previousWorld.globals);
    stageVariables = deepClone(previousWorld.stageVariables);
    stageVariableValues = deepClone(currentStage.variableValues);
    ctx = { globals, characters, stageVariables, stage: { variableValues: stageVariableValues } };
    actors = {};
    for (const actor of Object.values(rule.actors)) {
      actors[actor.id] = Object.assign(deepClone(actor), {
        position: pointByAdding(actor.position, offset),
      });
    }

    for (const cond of Object.values(rule.conditions)) {
      if ("globalId" in cond.left && globals[cond.left.globalId]) {
        const value = resolveRuleValue(cond.right, cond.comparator, rule.actors, ctx);
        if (value) {
          globals[cond.left.globalId].value = value;
        }
      }
      if ("stageVariableId" in cond.left && stageVariables[cond.left.stageVariableId]) {
        const value = resolveRuleValue(cond.right, cond.comparator, rule.actors, ctx);
        if (value) {
          stageVariableValues[cond.left.stageVariableId] = value;
        }
      }
    }

    frameAccumulator = new FrameAccumulator(actors);
    crossStageActorsForDestStage = {};
    crossStageCameraFollow = {};

    // lay out the before state and apply any rules that apply to
    // the actors currently on the board
    if (applyActions && "actions" in rule && rule.actions) {
      const operator = ActorOperator(actors[rule.mainActorId]);
      operator.applyRule(rule, { createActorIds: false, stageActorForId: { ...actors } });
    }

    const stageUpdates: Record<string, { actors: unknown; variableValues?: unknown }> = {
      [stage.id]: {
        actors: u.constant(actors),
        variableValues: u.constant(stageVariableValues),
      },
    };
    for (const [destStageId, destActors] of Object.entries(crossStageActorsForDestStage)) {
      stageUpdates[destStageId] = { actors: u.constant(destActors) };
    }

    return u(
      {
        // The preview is a picture of this level, even when the rule's
        // conditions or actions set Current Level to another one.
        previewStageId: stage.id,
        globals: u.constant(globals),
        stages: stageUpdates,
        evaluatedTickFrames: frameAccumulator.getFrames(),
        evaluatedSounds: u.constant([]),
      },
      previousWorld,
    );
  }

  /**
   * Give every random variable its roll for this tick, before any rule runs.
   * World variables get one roll shared by everyone, level variables one roll
   * for the current level, and character variables one roll per actor - so
   * rules checking the same variable during a tick always see the same
   * number, and the game maker picks the unit of randomness by picking where
   * the variable lives.
   */
  function rollRandomVariables() {
    for (const global of Object.values(globals)) {
      if ("random" in global && global.random) {
        global.value = String(rollRandomInRange(global.random.min, global.random.max));
      }
    }
    for (const definition of Object.values(stageVariables)) {
      if ("random" in definition && definition.random) {
        stageVariableValues[definition.id] = String(
          rollRandomInRange(definition.random.min, definition.random.max),
        );
      }
    }
    for (const actor of Object.values(actors)) {
      rollRandomVariablesForActor(actor);
    }
  }

  function rollRandomVariablesForActor(actor: Actor) {
    const character = characters[actor.characterId];
    if (!character) return;
    for (const definition of Object.values(character.variables)) {
      if (definition.random) {
        actor.variableValues[definition.id] = String(
          rollRandomInRange(definition.random.min, definition.random.max),
        );
      }
    }
  }

  function tick(options: { clearInput?: boolean } = {}) {
    // read-only things
    const currentStage = getCurrentStageForWorld(previousWorld);
    if (!currentStage) {
      // No stages exist - return world unchanged
      return previousWorld;
    }
    stage = currentStage;
    input = previousWorld.input;

    // mutable things
    globals = deepClone(previousWorld.globals);
    globals.keypress = { ...globals.keypress, value: Object.keys(input.keys).join(",") };
    const clickedIds = Object.keys(input.clicks);
    globals.click = { ...globals.click, value: clickedIds[0] };
    stageVariables = deepClone(previousWorld.stageVariables);
    stageVariableValues = deepClone(stage.variableValues);
    ctx = { globals, characters, stageVariables, stage: { variableValues: stageVariableValues } };

    actors = deepClone(stage.actors);
    rollRandomVariables();
    frameAccumulator = new FrameAccumulator(stage.actors);
    sounds = [];
    evaluatedRuleDetails = {};
    crossStageActorsForDestStage = {};
    crossStageCameraFollow = {};

    // Evaluate each actor once, top-most character first (see
    // sortActorIdsByTickOrder), so an actor blocked by a neighbour that hasn't
    // moved yet stays put until the next tick. Which of two contending actors
    // gets the square is decided by the layering the user controls.
    for (const id of sortActorIdsByTickOrder(actors, characterZOrder)) {
      const actor = actors[id];
      if (!actor) {
        continue; // deleted by another actor's rule this tick
      }
      // Clicked Actor can only name one of several actors clicked since the
      // last tick. While a clicked actor's rules run it names that actor, so
      // a click rule that puts Clicked Actor somewhere stores the actor that
      // was clicked. Every other actor sees the first one clicked.
      if (clickedIds.length > 1) {
        globals.click.value = input.clicks[id] ? id : clickedIds[0];
      }
      ActorOperator(actor).tickAllRules();
    }
    if (clickedIds.length > 1) {
      globals.click.value = clickedIds[0];
    }

    const evaluatedSomeRule = Object.values(evaluatedRuleDetails).some((actorRuleDetails) =>
      Object.values(actorRuleDetails).some((details) => details.passed),
    );

    const beforeStages: HistorySnapshot["stages"] = {
      [stage.id]: { actors: stage.actors, variableValues: stage.variableValues },
    };
    const afterStages: HistorySnapshot["stages"] = {
      [stage.id]: { actors, variableValues: stageVariableValues },
    };
    for (const [destStageId, destActors] of Object.entries(crossStageActorsForDestStage)) {
      const destStage = previousWorld.stages[destStageId];
      if (!destStage) continue; // teleport only populates dests for stages that exist
      // Rules only mutate the current stage's variableValues; cross-stage
      // teleports move actors, and can hand over the camera along with one.
      beforeStages[destStageId] = {
        actors: destStage.actors,
        variableValues: destStage.variableValues,
      };
      afterStages[destStageId] = {
        actors: destActors,
        variableValues: variableValuesAfterTeleports(destStageId, destStage),
      };
    }

    // Input is left out on purpose: it's what the player is pressing now, not
    // part of the game's state, so stepping back must not bring old keys back.
    const beforeSnapshot: HistorySnapshot = {
      globals: previousWorld.globals,
      evaluatedRuleDetails: previousWorld.evaluatedRuleDetails,
      stages: beforeStages,
    };

    const afterSnapshot: HistorySnapshot = {
      globals,
      evaluatedRuleDetails,
      stages: afterStages,
    };

    // Compute a compact diff (delta) instead of storing a full snapshot.
    // The delta records only what changed between before and after, and can
    // be used with unpatch() to reconstruct the before state.
    const historyDelta = historyDiffFn(
      beforeSnapshot as unknown as Record<string, unknown>,
      afterSnapshot as unknown as Record<string, unknown>,
    );

    const recordsHistory = evaluatedSomeRule && !!historyDelta;

    const stageUpdates: Record<string, { actors: unknown; variableValues?: unknown }> = {
      [stage.id]: {
        actors: u.constant(actors),
        variableValues: u.constant(stageVariableValues),
      },
    };
    for (const [destStageId, destActors] of Object.entries(crossStageActorsForDestStage)) {
      stageUpdates[destStageId] = { actors: u.constant(destActors) };
      const destStage = previousWorld.stages[destStageId];
      if (destStage && destStageId in crossStageCameraFollow) {
        stageUpdates[destStageId].variableValues = u.constant(
          variableValuesAfterTeleports(destStageId, destStage),
        );
      }
    }

    const updates: Record<string, unknown> = {
      stages: stageUpdates,
      globals: u.constant(globals),
      evaluatedRuleDetails: u.constant(evaluatedRuleDetails),
      evaluatedTickFrames: frameAccumulator.getFrames(),
      evaluatedSounds: u.constant(Array.from(new Set(sounds))),
      // Keep the newest MAX_HISTORY_LENGTH entries. (A negative start counts
      // from the end, so slicing from `length - max` kept only the newest
      // `max - length` entries once the history was half full.)
      history: (values: HistoryItem[]) =>
        recordsHistory ? [...values.slice(-(MAX_HISTORY_LENGTH - 1)), historyDelta] : values,
    };

    // The run is starting: keep the world as it was before this tick, so
    // going back to the start works however many ticks the history drops.
    // Stepping all the way back empties the history but leaves the snapshot,
    // which still holds the run's true start.
    const { history: previousHistory, startSnapshot } = previousWorld as Partial<World>;
    if (recordsHistory && previousHistory?.length === 0 && !startSnapshot) {
      updates.startSnapshot = u.constant(startSnapshotOf(previousWorld));
    }

    if (options.clearInput) {
      updates.input = u.constant({ keys: {}, clicks: {} });
    }

    return u(updates, previousWorld);
  }

  function untick() {
    if (!("history" in previousWorld)) {
      throw new Error("This world does not have history state.");
    }
    const history = previousWorld.history as HistoryItem[];
    const delta = history[history.length - 1];
    if (!delta) {
      return previousWorld;
    }

    // Reconstruct the previous state by applying the reverse diff to the current state.
    // The delta names the stages the tick changed. That isn't necessarily the
    // stage showing now: a rule that switches the Current Level leaves the new
    // level on screen, and a teleport changes a second stage as well.
    const stageIds = Object.keys(delta.stages ?? {}).filter((id) => previousWorld.stages[id]);
    const currentSnapshot: HistorySnapshot = {
      globals: previousWorld.globals,
      evaluatedRuleDetails: previousWorld.evaluatedRuleDetails,
      stages: Object.fromEntries(
        stageIds.map((id) => [
          id,
          {
            actors: previousWorld.stages[id].actors,
            variableValues: previousWorld.stages[id].variableValues,
          },
        ]),
      ),
    };

    const previousSnapshot = historyUnpatch(
      currentSnapshot as unknown as Record<string, unknown>,
      delta,
    ) as unknown as HistorySnapshot;

    return u(
      {
        globals: u.constant(previousSnapshot.globals),
        stages: Object.fromEntries(
          stageIds.map((id) => [
            id,
            {
              actors: u.constant(previousSnapshot.stages[id].actors),
              variableValues: u.constant(previousSnapshot.stages[id].variableValues),
            },
          ]),
        ),
        evaluatedRuleDetails: u.constant(previousSnapshot.evaluatedRuleDetails),
        evaluatedTickFrames: [],
        evaluatedSounds: u.constant([]),
        history: history.slice(0, history.length - 1),
      },
      previousWorld,
    );
  }

  return {
    tick,
    untick,
    resetForRule,
  };
}
