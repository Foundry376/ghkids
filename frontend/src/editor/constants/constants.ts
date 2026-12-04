export const STAGE_CELL_SIZE = 40;

/** The longest game description the publish and Player View boxes accept. */
export const DESCRIPTION_MAX_LENGTH = 300;

export enum WORLDS {
  ROOT = "root",
  BEFORE = "before",
  AFTER = "after",
}

export enum MODALS {
  STAGES = "STAGES",
  STAGE_SETTINGS = "STAGE_SETTINGS",
  EXPLORE_CHARACTERS = "EXPLORE_CHARACTERS",
  CHARACTER_Z_ORDER = "CHARACTER_Z_ORDER",
  VIDEOS = "VIDEOS",
  PUBLISH = "PUBLISH",
}

export const SPEED_OPTIONS = {
  Slow: 1000,
  Normal: 500,
  Fast: 250,
  Super: 125,
};

export enum TOOLS {
  POINTER = "pointer",
  STAMP = "stamp",
  TRASH = "trash",
  RECORD = "record",
  PAINT = "paint",
  CREATE_CHARACTER = "create-character",

  // Local to the rules sidebar — clicking a rule toggles its enabled status
  DISABLE_RULE = "disable-rule",
  // Local to the rules sidebar — annotate a rule or drop a free-standing note
  COMMENT = "comment",

  // Used in the recording flow
  IGNORE_SQUARE = "ignore-square",
  ADD_CLICK_CONDITION = "add-click-condition",
}
