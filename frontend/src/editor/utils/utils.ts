export const isTextInput = (el: EventTarget | null) =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && el.type === "text") ||
  (el instanceof HTMLElement && el.isContentEditable);

export function deepClone<T>(obj: T): T {
  if (!obj) {
    return obj;
  }
  return JSON.parse(JSON.stringify(obj));
}

let lastIdTime = 0;

/**
 * Ids start with their creation time, so sorting them puts things in the order
 * they were made. That matters for keyed collections like a character's
 * variables: the server stores worlds as Postgres jsonb, which sorts object keys
 * (by length, then text), so after a reload they come back in id order.
 */
export function makeId(
  type:
    | "rule"
    | "condition"
    | "var"
    | "global"
    | "stagevar"
    | "stage"
    | "actor"
    | "character"
    | "appearance"
    | "comment",
) {
  lastIdTime = Math.max(Date.now(), lastIdTime + 1);
  const time = lastIdTime.toString(36).padStart(9, "0");
  return `${type}:${time}${crypto.randomUUID().slice(0, 4)}`;
}
