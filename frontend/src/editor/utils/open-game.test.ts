import { expect } from "chai";
import u from "updeep";
import { EditorState, Stage } from "../../types";
import initialState from "../reducers/initial-state";
import InitialStage from "../reducers/initial-state-stage";
import { editorStateForOpenedGame } from "./open-game";

const level2: Stage = { ...InitialStage, id: "stage:level2", name: "Level 2", order: 1 };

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
        cameraFollow: { value: "actor:climber" },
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
  it("keeps the actor the camera follows", () => {
    expect(open(saved).world.globals.cameraFollow).to.deep.equal({
      id: "cameraFollow",
      name: "Camera Follow",
      value: "actor:climber",
      type: "actor",
    });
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

  it("gives a game saved before Camera Follow existed an empty one", () => {
    const old = u({ world: { globals: u.omit("cameraFollow") } }, saved) as unknown as EditorState;
    expect(old.world.globals.cameraFollow).to.equal(undefined);
    expect(open(old).world.globals.cameraFollow.value).to.equal("");
  });

  it("fills in the game's details", () => {
    expect(open(saved).world.metadata).to.include({ name: "Lava Climb", id: 12, published: false });
  });
});
