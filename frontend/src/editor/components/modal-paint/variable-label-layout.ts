// On-stage variable labels are 11px monospace with 4px of padding and a 1px
// border on each side, so their width can be estimated from the text alone.
const LABEL_CHAR_WIDTH = 6.7;
const LABEL_CHROME_WIDTH = 10;

// Emoji and CJK characters take about two monospace columns.
const WIDE_CHAR =
  /\p{Extended_Pictographic}|\p{Script=Han}|\p{Script=Hangul}|\p{Script=Hiragana}|\p{Script=Katakana}/u;

export type VariableLabelAlign = "left" | "center" | "right";

/** Estimated on-stage width of a variable label, in unzoomed stage pixels. */
export function estimateVariableLabelWidth(text: string) {
  let columns = 0;
  for (const char of Array.from(text)) {
    columns += WIDE_CHAR.test(char) ? 2 : 1;
  }
  return columns * LABEL_CHAR_WIDTH + LABEL_CHROME_WIDTH;
}

/**
 * Where to put a label so it stays inside the stage: centered over the sprite
 * when it fits, otherwise against the stage edge it would run past. A label
 * wider than the whole stage starts at the left edge so its name stays visible.
 */
export function variableLabelAlign(
  labelWidth: number,
  spriteCenterX: number,
  stageWidth: number,
): VariableLabelAlign {
  if (labelWidth >= stageWidth || spriteCenterX - labelWidth / 2 < 0) {
    return "left";
  }
  if (spriteCenterX + labelWidth / 2 > stageWidth) {
    return "right";
  }
  return "center";
}
