import { Stage } from "../../types";

/**
 * New games start on a plain blue stage rather than an illustrated one — you
 * pick a background later, once the game is about something.
 */
export const DEFAULT_STAGE_BACKGROUND = "#5b87b0";

// New levels don't wrap: an actor that walks off one edge stopping there is
// what kids expect. Wrapping is a choice they make in the Level settings.
const InitialStage: Stage = {
  id: "5233a60cfd685f755e000002",
  name: "Level 1",
  order: 0,
  actors: {},
  backgroundFade: false,
  variableValues: {
    width: "22",
    wrapX: "false",
    height: "13",
    wrapY: "false",
    tileSize: "40",
    background: DEFAULT_STAGE_BACKGROUND,
    cameraFollow: "",
  },
};

export default InitialStage;
