// Names the editor gives a drawing before anyone names it: "idle" for a new
// character's first appearance, "untitled" for one added later.
const DEFAULT_APPEARANCE_NAMES = ["", "idle", "untitled"];

/**
 * The appearance name to save when a new sprite is named. The sprite's name
 * replaces a default name like "idle", but never a name typed for the look.
 */
export function appearanceNameForNewSprite(
  appearanceName: string | undefined,
  spriteName: string,
): string {
  const typed = appearanceName ?? "";
  return DEFAULT_APPEARANCE_NAMES.includes(typed.trim().toLowerCase()) ? spriteName : typed;
}
