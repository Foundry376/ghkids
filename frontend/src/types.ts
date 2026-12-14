import { TOOLS, WORLDS } from "./editor/constants/constants";
import { Frame } from "./editor/utils/frame-accumulator";

export type ImageData = string;

export type ActorSelection = { worldId: string; stageId: string; actorIds: string[] };

export type Position = {
  x: number;
  y: number;
};

export type PositionRelativeToWorld = {
  x: number;
  y: number;
};

export type PositionRelativeToRuleExtent = {
  x: number;
  y: number;
};

export type PositionRelativeToMainActor = {
  x: number;
  y: number;
};

export type FrameInput = { keys: { [key: string]: true }; clicks: { [actorId: string]: true } };

export type MathOperation = "add" | "set" | "subtract";

export type VariableComparator =
  | "="
  | "!="
  | ">="
  | "<="
  | ">"
  | "<"
  | "contains"
  | "starts-with"
  | "ends-with";

export type RuleAction = (
  | {
      type: "appearance";
      actorId: string;
      value: RuleValue;
    }
  | {
      type: "variable";
      actorId: string;
      variable: string; // ID
      operation: MathOperation;
      value: RuleValue;
    }
  | {
      type: "global";
      global: string; // ID
      operation: MathOperation;
      value: RuleValue;
    }
  | {
      type: "stageVariable";
      stageVariable: string; // ID
      operation: MathOperation;
      value: RuleValue;
    }
  | {
      type: "delete";
      actorId: string;
    }
  | {
      type: "create";
      actor: Actor;
      actorId: string;
      offset: PositionRelativeToMainActor;
    }
  | {
      type: "move";
      actorId: string;
      delta?: { x: number; y: number };
      offset?: PositionRelativeToMainActor;
    }
  | {
      type: "teleport";
      actorId: string;
      doorActorId: string;
    }
  | {
      type: "transform";
      actorId: string;
      operation: MathOperation;
      value: RuleValue;
    }
  | {
      type: "sound";
      url: string;
      name: string;
    }
) & { animationStyle?: RuleActionAnimationStyle };

export type RuleActionAnimationStyle = "linear" | "none" | "skip";

export type ActorTransform = "0" | "90" | "180" | "270" | "flip-x" | "flip-y" | "d1" | "d2";

export type RuleExtent = {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  ignored: Record<string, boolean>; // [`${x},${y}`];
};

export type RuleTreeEventItem = {
  type: "group-event";
  rules: RuleTreeItem[];
  event: "idle" | "key" | "click";
  code?: string; // canonical key name used by key events
  id: string;
  enabled?: boolean;
  comment?: string;
};

export type RuleTreeFlowItemCheck = {
  id: string;
  mainActorId: string;
  conditions: RuleCondition[];
  actors: { [actorIdInRule: string]: Actor };
  extent: RuleExtent;
};

export type RuleTreeFlowItemBase = {
  type: "group-flow";
  name: string;
  rules: RuleTreeItem[];
  id: string;
  enabled?: boolean;
  comment?: string;

  check?: RuleTreeFlowItemCheck;
};

export type RuleTreeFlowItemFirst = RuleTreeFlowItemBase & {
  behavior: "first";
};

export type RuleTreeFlowItemAll = RuleTreeFlowItemBase & {
  behavior: "all";
};

export type RuleTreeFlowItemRandom = RuleTreeFlowItemBase & {
  behavior: "random";
};

export type RuleTreeFlowLoopItem = RuleTreeFlowItemBase & {
  behavior: "loop";
  loopCount: { constant: number } | { variableId: string };
};

export type RuleTreeFlowItem =
  | RuleTreeFlowItemFirst
  | RuleTreeFlowItemRandom
  | RuleTreeFlowItemAll
  | RuleTreeFlowLoopItem;

/**
 * A free-standing comment that lives in a character's rule tree (between rules
 * or inside a container) purely as an annotation. It is never evaluated by the
 * simulation engine.
 */
export type RuleTreeComment = {
  type: "comment";
  id: string;
  text: string;
};

export type RuleTreeItem = RuleTreeEventItem | RuleTreeFlowItem | Rule | RuleTreeComment;

export type RuleCondition = {
  key: string;
  enabled: boolean;
  left: RuleValue;
  comparator: VariableComparator;
  right: RuleValue;
};

export type RuleValue =
  | { constant: string }
  | { actorId: string; variableId: string | "appearance" | "transform" | "x" | "y" }
  | { globalId: string }
  | { stageVariableId: string };

/**
 * Within a rule, the main actor is always at "0,0" and the extent
 * expresses how many squares are within the rule to each side.
 * [-1, -1, 1, 1] would be one square in each direction.
 *
 * Other actors positions are also relative to the main actor.
 *
 * Note: Actions also express positions relative to the main actor,
 * but because the main actor can move they are all relative to the
 * position of the main actor /at the start/ of rule evaluation.
 */
export type Rule = {
  type: "rule";
  mainActorId: string;
  conditions: RuleCondition[];
  actors: { [actorIdInRule: string]: Actor };
  actions: RuleAction[];
  extent: RuleExtent;
  id: string;
  name: string;
  enabled?: boolean;
  comment?: string;
};

export type Actor = {
  id: string;
  characterId: string;
  variableValues: Record<string, string>;
  appearance: string;
  position: PositionRelativeToWorld;
  transform?: ActorTransform;

  // Available in the context of the world operator
  frameCount?: number; // used to sync subdivided animation frames to CSS durations
  animationStyle?: RuleActionAnimationStyle;
};

export type Stage = {
  id: string;
  order: number;
  name: string;
  actors: { [actorId: string]: Actor };
  backgroundFade?: boolean;
  zoomToFill?: boolean;
  zoomToFit?: boolean;
  tutorial_name?: string;
  tutorial_step?: number;
  world?: string;
  variableValues: Record<string, string>;
};

/**
 * Marks a variable as a "random variable": at the start of every tick the
 * engine replaces its value with a whole number from min to max (inclusive).
 * Every rule checked during that tick sees the same roll, so "< 10" in one
 * rule and ">= 10" in another always agree.
 */
export type RandomRange = { min: number; max: number };

export type StageVariable =
  | {
      id: string;
      name: string;
      random?: RandomRange;
    }
  | {
      id: "wrapX" | "wrapY";
      name: string;
      type: "boolean";
    }
  | {
      id: "width" | "height" | "tileSize";
      name: string;
      type: "number";
    }
  | {
      id: "background";
      name: string;
      type: "background";
    }
  | {
      /** The actor the camera keeps in view on this level (a stage actor id, or ""). */
      id: "cameraFollow";
      name: string;
      type: "actor";
    };

export type AppearanceInfo = {
  anchor: { x: number; y: number };
  filled: { [xy: string]: boolean };
  width: number;
  height: number;
  variableOverlay?: {
    showVariables: boolean;
    visibleVariables: { [variableId: string]: boolean };
    spriteLabels?: { [variableId: string]: SpriteLabel };
  };
};

/** A variable's value drawn inside the sprite, as if painted on. */
export type SpriteLabel = {
  /** In image pixels (40 per square), from the top-left of the saved image. */
  rect: { x: number; y: number; width: number; height: number };
  color: string;
  bold?: boolean;
};
export type Characters = { [id: string]: Character };

export type Character = {
  id: string;
  name: string;
  kind?: "door";
  rules: RuleTreeItem[];
  spritesheet: {
    appearances: { [appearanceId: string]: ImageData[] };
    appearanceNames: { [appearanceId: string]: string };
    appearanceInfo?: {
      [appearanceId: string]: AppearanceInfo;
    };
  };
  variables: Record<
    string,
    {
      id: string;
      name: string;
      defaultValue: string;
      type?: "stage";
      random?: RandomRange;
    }
  >;
};

/** Detailed evaluation result for a single condition */
export type EvaluatedCondition = {
  conditionKey: string;
  passed: boolean;
  leftValue?: string | null;
  rightValue?: string | null;
};

/** Detailed evaluation result for a single extent square */
export type EvaluatedSquare = {
  x: number;
  y: number;
  passed: boolean;
  reason?:
    | "offscreen" // Position is offscreen on non-wrapping stage
    | "actor-count-mismatch" // Different number of actors than expected
    | "actor-match-failed" // Actor exists but doesn't match rule actor
    | "ok"; // Square passed
  expectedActorCount?: number;
  actualActorCount?: number;
};

/** Detailed evaluation result for a rule */
export type EvaluatedRuleDetails = {
  passed: boolean;

  // Which stage of checking caused failure (for quick diagnosis)
  failedAt?:
    | "extent-square" // A square in the extent didn't match
    | "missing-required-actor" // A required actor wasn't found
    | "action-offset-invalid" // An action would go offscreen
    | "condition-failed"; // A condition check failed

  // Detailed breakdown
  conditions: EvaluatedCondition[];
  squares: EvaluatedSquare[];

  // Which actors were successfully matched (ruleActorId -> stageActorId)
  matchedActors: { [ruleActorId: string]: string };
};

/** Granular evaluation data per actor per rule */
export type EvaluatedRuleDetailsMap = {
  [actorId: string]: {
    [ruleId: string]: EvaluatedRuleDetails;
  };
};

export type Global =
  | {
      id: string;
      name: string;
      value: string;
      random?: RandomRange;
    }
  | {
      id: "selectedStageId";
      name: "Current Level";
      value: string;
      type: "stage";
    }
  | {
      id: "click";
      name: "Clicked Actor";
      value: string;
      type: "actor";
    }
  | {
      id: "keypress";
      name: "Key Pressed";
      value: string;
      type: "key";
    };

export type Globals = {
  click: Global;
  keypress: Global;
  selectedStageId: Global;
  [globalId: string]: Global;
};

export type HistorySnapshot = {
  globals: Globals;
  evaluatedRuleDetails: EvaluatedRuleDetailsMap;
  stages: { [stageId: string]: Pick<Stage, "actors" | "variableValues"> };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type HistoryItem = Record<string, any>; // jsondiffpatch delta

export type WorldMinimal = {
  id: WORLDS;
  stages: { [stageId: string]: Stage };
  globals: Globals;
  stageVariables: Record<string, StageVariable>;
  input: FrameInput;
  evaluatedRuleDetails: EvaluatedRuleDetailsMap;
  evaluatedTickFrames?: Frame[];
  /** URLs of the sounds played by rules during the last tick. */
  evaluatedSounds?: string[];
  /**
   * Only on a rule's before/after picture: the level the rule is laid out on.
   * Shown instead of Current Level, which the rule may change.
   */
  previewStageId?: string;
};

export type World = WorldMinimal & {
  history: HistoryItem[];
  /**
   * The world as it was when the game started running (just before the tick
   * that made the first history entry), so going back to the start still
   * works once `history` has dropped its oldest ticks. Edits drop it along
   * with the history. Never saved.
   */
  startSnapshot?: HistorySnapshot;
  metadata: {
    name: string;
    id: number;
    published: boolean;
    description: string | null;
    /** Who made the game, e.g. "Ben and Marcus". Shown above the publisher. */
    credits?: string | null;
  };
};

export type UIState = {
  selectedToolId: TOOLS;
  selectedCharacterId: string | null;
  selectedActors: ActorSelection | null;
  selectedRuleId: string | null;
  stampToolItem:
    | ActorSelection
    | { characterId: string }
    | { characterId: string; appearanceId: string }
    | { ruleId: string }
    | null;
  tutorial: {
    /** Lesson slug, or "fork" for the tour shown after copying a game. */
    stepSet?: string;
    stepIndex: number;
  };
  playback: {
    speed: number;
    running: boolean;
    runningDirection: "forward" | "rewind";
  };
  keypicker: {
    open: boolean | null;
    replaceConditionKey: string | null;
    initialKey: string | null;
    purpose?: "condition";
    characterId?: string | null;
  };
  paint: {
    characterId: string | null;
    appearanceId: string | null;
    /**
     * Set while painting a character that was just created and hasn't been
     * saved yet: what was selected before, which Cancel goes back to.
     */
    newCharacter?: { characterId: string | null; actors: ActorSelection | null } | null;
  };
  modal: {
    openId: string | null;
  };
};

export type EditorState = {
  version: 1 | 2;
  characters: Characters;
  characterZOrder: string[];
  world: World;
  undoStack: [];
  redoStack: [];
  ui: UIState;
  recording: RecordingState;
};

export type Game = {
  name: string;
  id: number;
  userId: number;
  playCount: number;
  forkCount: number;
  forkParent: Game | null;
  user: {
    id: number;
    username: string;
  };
  thumbnail: string;
  createdAt: string;
  /** When the game was last saved. Drafts don't change it. */
  updatedAt: string;
  /** When the editor last wrote a draft, if there is one. */
  unsavedDataUpdatedAt?: string | null;
  published: boolean;
  /** When the version players get was published. */
  publishedAt?: string | null;
  /** Which version a single-game fetch returned: what players get, or the author's latest save. */
  version?: "published" | "latest";
  description: string | null;
  /** Who made the game, e.g. "Ben and Marcus". Missing on games made before credits existed. */
  credits?: string | null;
  /** Whether other players may copy the game. Its author always can. */
  allowCopies?: boolean;
  data: Partial<EditorState> & Omit<EditorState, "ui" | "recording">;
};

export type RecordingState = {
  characterId: string | null;
  actorId: string | null;
  ruleId: string | null;
  actions: RuleAction[] | null; // null for flow checks
  conditions: RuleCondition[];
  extent: RuleExtent;
  beforeWorld: WorldMinimal & { id: WORLDS.BEFORE };
  afterWorld: WorldMinimal & { id: WORLDS.AFTER };
};
