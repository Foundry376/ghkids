import { expect } from "chai";
import u from "updeep";
import { EditorState, Stage } from "../../types";
import initialState from "../reducers/initial-state";
import InitialStage from "../reducers/initial-state-stage";
import { getStartStageId, withSavedStageSelected, withStartStageSelected } from "./selectors";

const stage = (id: string, name: string, order = 0): Stage => ({
  ...InitialStage,
  id,
  name,
  order,
});

describe("getStartStageId", () => {
  it("starts on the game's original Level 1 when every level has the same order", () => {
    // The server hands stages back shortest key first.
    const stages = {
      "stage:b1ec381f": stage("stage:b1ec381f", "Slime King's Throne"),
      [InitialStage.id]: stage(InitialStage.id, "Level 1"),
    };
    expect(getStartStageId({ stages })).to.equal(InitialStage.id);
  });

  it("starts on the level with the lowest order", () => {
    const stages = {
      [InitialStage.id]: stage(InitialStage.id, "Level 1", 1),
      "stage:a": stage("stage:a", "Title", 0),
    };
    expect(getStartStageId({ stages })).to.equal("stage:a");
  });

  it("starts on the level listed first when old levels share an order", () => {
    // Without the original Level 1, ties go by name, the same as the levels list.
    const stages = {
      "stage:a": stage("stage:a", "Level 10"),
      "stage:b": stage("stage:b", "Level 2"),
    };
    expect(getStartStageId({ stages })).to.equal("stage:b");
  });

  it("works for a game whose first level has another id", () => {
    const stages = { root: stage("root", "Level 1"), "stage:a": stage("stage:a", "Level 2", 1) };
    expect(getStartStageId({ stages })).to.equal("root");
  });
});

describe("withStartStageSelected", () => {
  it("opens a game saved while looking at Level 2 on Level 1", () => {
    const saved = u(
      {
        world: {
          stages: { "stage:b1ec381f": stage("stage:b1ec381f", "Level 2") },
          globals: { selectedStageId: { value: "stage:b1ec381f" } },
        },
      },
      initialState,
    ) as EditorState;

    const opened = withStartStageSelected(saved);
    expect(opened.world.globals.selectedStageId.value).to.equal(InitialStage.id);
    expect(opened.world.stages).to.equal(saved.world.stages);
  });

  it("leaves a game already on its first level alone", () => {
    expect(withStartStageSelected(initialState)).to.equal(initialState);
  });
});

describe("withSavedStageSelected", () => {
  const withLevel2 = u(
    { world: { stages: { "stage:b1ec381f": stage("stage:b1ec381f", "Level 2") } } },
    initialState,
  ) as EditorState;

  it("reopens the editor on the level the game was saved on", () => {
    const opened = withSavedStageSelected(withLevel2, "stage:b1ec381f");
    expect(opened.world.globals.selectedStageId.value).to.equal("stage:b1ec381f");
  });

  it("opens on the first level if the saved level is gone", () => {
    const opened = withSavedStageSelected(withLevel2, "stage:deleted");
    expect(opened.world.globals.selectedStageId.value).to.equal(InitialStage.id);
  });
});
