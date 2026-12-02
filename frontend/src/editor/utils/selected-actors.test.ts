import { expect } from "chai";
import u from "updeep";
import { Actor, EditorState } from "../../types";
import { WORLDS } from "../constants/constants";
import initialState from "../reducers/initial-state";
import InitialStage from "../reducers/initial-state-stage";
import { getSelectedActors, getSelectedActorsWorld } from "./selectors";

const actor = (id: string, appearance: string): Actor => ({
  id,
  characterId: "dragon",
  variableValues: {},
  appearance,
  position: { x: 0, y: 0 },
});

const stage = (id: string, actors: Actor[]) => ({
  ...InitialStage,
  id,
  actors: Object.fromEntries(actors.map((a) => [a.id, a])),
});

const select = (worldId: WORLDS, stageId: string, actorIds: string[]) =>
  u.constant({ worldId, stageId, actorIds });

describe("getSelectedActors", () => {
  const state = u(
    {
      world: { stages: { level2: stage("level2", [actor("a", "fly"), actor("b", "idle")]) } },
      recording: {
        afterWorld: { stages: { rule: stage("rule", [actor("a", "fly-2")]) } },
      },
    },
    initialState,
  ) as EditorState;

  it("returns nothing when no actor is selected", () => {
    expect(getSelectedActors(state)).to.deep.equal([]);
    expect(getSelectedActorsWorld(state)).to.equal(state.world);
  });

  it("finds the selected actors on the level they were selected on", () => {
    const selected = u(
      { ui: { selectedActors: select(WORLDS.ROOT, "level2", ["b", "a"]) } },
      state,
    ) as EditorState;
    expect(getSelectedActors(selected).map((a) => a.id)).to.deep.equal(["b", "a"]);
  });

  it("finds an actor selected in a rule's after picture", () => {
    const selected = u(
      { ui: { selectedActors: select(WORLDS.AFTER, "rule", ["a"]) } },
      state,
    ) as EditorState;
    expect(getSelectedActorsWorld(selected).id).to.equal(WORLDS.AFTER);
    expect(getSelectedActors(selected)[0].appearance).to.equal("fly-2");
  });

  it("skips selected actors that are gone", () => {
    const selected = u(
      { ui: { selectedActors: select(WORLDS.ROOT, "level2", ["gone", "a"]) } },
      state,
    ) as EditorState;
    expect(getSelectedActors(selected).map((a) => a.id)).to.deep.equal(["a"]);
  });
});
