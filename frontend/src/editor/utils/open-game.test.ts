import { expect } from "chai";
import u from "updeep";
import { EditorState, Stage } from "../../types";
import initialState from "../reducers/initial-state";
import InitialStage from "../reducers/initial-state-stage";
import { editorStateForOpenedGame } from "./open-game";

const level2: Stage = {
  ...InitialStage,
  id: "stage:level2",
  name: "Level 2",
  order: 1,
  variableValues: { ...InitialStage.variableValues, cameraFollow: "actor:climber" },
};

// A game as it was saved: following the climber, on Level 2, with a World
// variable of its own and the last click and key press still in it.
const saved = u(
  {
    world: {
      stages: { [level2.id]: level2 },
      globals: {
        click: { value: "actor:apple" },
        keypress: { value: "ArrowUp" },
        selectedStageId: { value: level2.id },
        "global:score": { id: "global:score", name: "Score", value: "4" },
      },
    },
  },
  initialState,
) as EditorState;

const open = (data: EditorState | undefined) =>
  editorStateForOpenedGame({
    data: data as EditorState,
    name: "Lava Climb",
    id: 12,
    published: false,
    description: null,
    credits: null,
  });

describe("editorStateForOpenedGame", () => {
  it("keeps the actor each level's camera follows", () => {
    expect(open(saved).world.stages[level2.id].variableValues.cameraFollow).to.equal(
      "actor:climber",
    );
  });

  it("clears the last click and key press", () => {
    const { globals } = open(saved).world;
    expect(globals.click.value).to.equal("");
    expect(globals.keypress.value).to.equal("");
  });

  it("keeps the level it was saved on and the game's own World variables", () => {
    const { globals } = open(saved).world;
    expect(globals.selectedStageId.value).to.equal(level2.id);
    expect(globals["global:score"].value).to.equal("4");
  });

  it("fills in the game's details", () => {
    expect(open(saved).world.metadata).to.include({ name: "Lava Climb", id: 12, published: false });
  });
});
