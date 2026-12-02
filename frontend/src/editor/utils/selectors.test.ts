import { expect } from "chai";
import { EditorState, Stage } from "../../types";
import { CREATE_STAGE } from "../constants/action-types";
import { WORLDS } from "../constants/constants";
import rootReducer from "../reducers";
import initialState from "../reducers/initial-state";
import InitialStage from "../reducers/initial-state-stage";
import { getStagesList, getStagesListForWorld } from "./selectors";

const stage = (id: string, name: string, order = 0): Stage => ({
  ...InitialStage,
  id,
  name,
  order,
});

describe("getStagesListForWorld", () => {
  it("puts the original first level first when every level has the same order", () => {
    // The server stores stages in jsonb, which hands keys back shortest first.
    const stages = {
      "stage:3c6be3e7": stage("stage:3c6be3e7", "Level 2"),
      [InitialStage.id]: stage(InitialStage.id, "Level 1"),
    };
    expect(getStagesListForWorld({ stages }).map((s) => s.name)).to.deep.equal([
      "Level 1",
      "Level 2",
    ]);
  });

  it("lists the other tied levels by name, counting numbers as numbers", () => {
    const stages = {
      "stage:a": stage("stage:a", "Level 10"),
      "stage:b": stage("stage:b", "Level 2"),
      "stage:c": stage("stage:c", "Boss"),
      [InitialStage.id]: stage(InitialStage.id, "Start"),
    };
    expect(getStagesListForWorld({ stages }).map((s) => s.name)).to.deep.equal([
      "Start",
      "Boss",
      "Level 2",
      "Level 10",
    ]);
  });

  it("goes by order first", () => {
    const stages = {
      "stage:a": stage("stage:a", "Aardvark", 2),
      "stage:b": stage("stage:b", "Zebra", 1),
      [InitialStage.id]: stage(InitialStage.id, "Level 1", 3),
    };
    expect(getStagesListForWorld({ stages }).map((s) => s.name)).to.deep.equal([
      "Zebra",
      "Aardvark",
      "Level 1",
    ]);
  });
});

describe("CREATE_STAGE", () => {
  it("adds the new level after the existing ones", () => {
    let state: EditorState = initialState;
    for (const [id, name] of [
      ["stage:x", "Level 2"],
      ["stage:y", "Level 3"],
    ]) {
      state = rootReducer(state, {
        type: CREATE_STAGE,
        worldId: WORLDS.ROOT,
        stageId: id,
        stageName: name,
      });
    }
    expect(getStagesList(state).map((s) => [s.name, s.order])).to.deep.equal([
      ["Level 1", 0],
      ["Level 2", 1],
      ["Level 3", 2],
    ]);
  });
});
