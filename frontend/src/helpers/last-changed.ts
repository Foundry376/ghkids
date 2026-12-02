import { Game } from "../types";

/**
 * When the author last changed the game: its last save, or a newer draft the
 * editor wrote since. Saving a draft doesn't move updatedAt (that's the last
 * save, which the editor compares drafts with), but it's still a change the
 * author made, so My Games lists the game by it.
 */
export function lastChangedAt(world: Pick<Game, "updatedAt" | "unsavedDataUpdatedAt">): string {
  const { updatedAt, unsavedDataUpdatedAt } = world;
  if (unsavedDataUpdatedAt && new Date(unsavedDataUpdatedAt) > new Date(updatedAt)) {
    return unsavedDataUpdatedAt;
  }
  return updatedAt;
}

/** Most recently changed first. */
export function byLastChanged(
  a: Pick<Game, "updatedAt" | "unsavedDataUpdatedAt">,
  b: Pick<Game, "updatedAt" | "unsavedDataUpdatedAt">,
) {
  return new Date(lastChangedAt(b)).getTime() - new Date(lastChangedAt(a)).getTime();
}
