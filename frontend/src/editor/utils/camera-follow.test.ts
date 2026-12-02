import { expect } from "chai";
import { cameraMoveFor, cameraScrollFor, CameraFollowState } from "./camera-follow";

const tickA = [{ id: 1 }];
const tickB = [{ id: 2 }];

const at = (overrides: Partial<CameraFollowState> = {}): CameraFollowState => ({
  actorId: "actor:climber",
  stageId: "root",
  x: 5,
  y: 5,
  tick: tickA,
  running: false,
  animating: false,
  ...overrides,
});

describe("cameraMoveFor", () => {
  it("jumps to the actor the first time, and when the actor or level changes", () => {
    expect(cameraMoveFor(null, at())).to.equal("jump");
    expect(cameraMoveFor(at(), at({ actorId: "actor:other" }))).to.equal("jump");
    expect(cameraMoveFor(at(), at({ stageId: "level-2" }))).to.equal("jump");
  });

  it("glides along while the game plays or steps", () => {
    expect(cameraMoveFor(at(), at({ y: 6, tick: tickB, running: true }))).to.equal("glide");
    expect(cameraMoveFor(at(), at({ y: 6, tick: tickB, animating: true }))).to.equal("glide");
    // Pressing Play brings the view back to the actor.
    expect(cameraMoveFor(at(), at({ running: true }))).to.equal("glide");
  });

  it("cuts straight to an actor that wraps around the stage", () => {
    expect(cameraMoveFor(at({ y: 30 }), at({ y: 1, tick: tickB, running: true }))).to.equal("jump");
  });

  it("follows a step back or rewind while stopped", () => {
    expect(cameraMoveFor(at({ y: 20 }), at({ y: 19, tick: tickB }))).to.equal("jump");
  });

  it("leaves the view alone while the author moves actors around", () => {
    expect(cameraMoveFor(at(), at({ x: 9, y: 2 }))).to.equal(null);
    // Stopping the game doesn't move it either.
    expect(cameraMoveFor(at({ running: true }), at())).to.equal(null);
  });
});

describe("cameraScrollFor", () => {
  it("puts the actor in the middle of the view", () => {
    expect(cameraScrollFor(600, 400, 1200)).to.equal(400);
  });

  it("stops at the stage edges instead of showing empty space", () => {
    expect(cameraScrollFor(20, 400, 1200)).to.equal(0);
    expect(cameraScrollFor(1180, 400, 1200)).to.equal(800);
  });

  it("doesn't scroll a stage that fits in the view", () => {
    expect(cameraScrollFor(300, 400, 360)).to.equal(0);
  });
});
