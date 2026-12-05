import { expect } from "chai";
import { Actor, Character, Rule, RuleTreeFlowItem, RuleTreeItem } from "../../types";
import {
  characterIdsFrontFirst,
  cloneCharacter,
  highlightedAppearanceId,
} from "./character-helpers";
import { sortActorIdsByTickOrder } from "./stage-helpers";

const extent = { xmin: 0, xmax: 1, ymin: 0, ymax: 0, ignored: {} };

const actor = (id: string, characterId: string, x = 0): Actor => ({
  id,
  characterId,
  variableValues: {},
  appearance: "app-1",
  position: { x, y: 0 },
});

const makeBall = (): Character => ({
  id: "ball",
  name: "Ball",
  spritesheet: {
    appearances: { "app-1": ["data:image/png;base64,AAAA"] },
    appearanceNames: { "app-1": "Ball" },
  },
  variables: { "var-speed": { id: "var-speed", name: "Speed", defaultValue: "1" } },
  rules: [
    {
      id: "flow",
      type: "group-flow",
      name: "Bounce",
      behavior: "first",
      check: {
        id: "flow-check",
        mainActorId: "a1",
        conditions: [],
        actors: { a1: actor("a1", "ball") },
        extent,
      },
      rules: [
        {
          id: "roll",
          type: "rule",
          name: "Roll past the peg",
          mainActorId: "a1",
          conditions: [
            {
              key: "c1",
              enabled: true,
              left: { actorId: "a1", variableId: "appearance" },
              comparator: "=",
              right: { constant: "app-1" },
            },
          ],
          actors: { a1: actor("a1", "ball"), a2: actor("a2", "peg", 1) },
          actions: [
            { type: "move", actorId: "a1", delta: { x: 1, y: 0 } },
            {
              type: "create",
              actorId: "a3",
              actor: actor("a3", "ball"),
              offset: { x: 0, y: 1 } as never,
            },
          ],
          extent,
        },
        { id: "note", type: "comment", text: "hi" },
      ],
    },
  ],
});

const allIds = (items: RuleTreeItem[]): string[] =>
  items.flatMap((item) => [
    item.id,
    ...(item.type === "group-flow" && item.check ? [item.check.id] : []),
    ...("rules" in item ? allIds(item.rules) : []),
  ]);

describe("cloneCharacter", () => {
  it("stores the new id on the copy and applies overrides", () => {
    const copy = cloneCharacter(makeBall(), "ball-2", { name: "Ball Copy" });
    expect(copy.id).to.equal("ball-2");
    expect(copy.name).to.equal("Ball Copy");
  });

  it("gives every rule, box and check in the copy a fresh id", () => {
    const original = makeBall();
    const copy = cloneCharacter(original, "ball-2");
    const originalIds = allIds(original.rules);
    const copyIds = allIds(copy.rules);
    expect(copyIds).to.have.length(originalIds.length);
    copyIds.forEach((id) => expect(originalIds).not.to.include(id));
    const flow = copy.rules[0] as RuleTreeFlowItem;
    expect(flow.check!.id).to.equal(`${flow.id}-check`);
  });

  it("points the copy's rules at the copy, leaving other characters alone", () => {
    const copy = cloneCharacter(makeBall(), "ball-2");
    const flow = copy.rules[0] as RuleTreeFlowItem;
    const rule = flow.rules[0] as Rule;
    expect(flow.check!.actors.a1.characterId).to.equal("ball-2");
    expect(rule.actors.a1.characterId).to.equal("ball-2");
    expect(rule.actors.a2.characterId).to.equal("peg");
    const create = rule.actions[1];
    expect(create.type === "create" && create.actor.characterId).to.equal("ball-2");
    // actor ids inside the rule and appearance ids are unchanged
    expect(rule.mainActorId).to.equal("a1");
    expect(rule.conditions[0].right).to.deep.equal({ constant: "app-1" });
  });

  it("does not share objects with the original", () => {
    const original = makeBall();
    const copy = cloneCharacter(original, "ball-2");
    copy.spritesheet.appearanceNames["app-1"] = "Changed";
    copy.variables["var-speed"].name = "Changed";
    ((copy.rules[0] as RuleTreeFlowItem).rules[0] as Rule).name = "Changed";
    expect(original.spritesheet.appearanceNames["app-1"]).to.equal("Ball");
    expect(original.variables["var-speed"].name).to.equal("Speed");
    const originalRule = (original.rules[0] as RuleTreeFlowItem).rules[0] as Rule;
    expect(originalRule.name).to.equal("Roll past the peg");
    expect(originalRule.actors.a1.characterId).to.equal("ball");
    expect(original.id).to.equal("ball");
  });
});

describe("highlightedAppearanceId", () => {
  const spritesheet = {
    appearances: { hole: ["a"], up: ["b"], dizzy: ["c"] },
    appearanceNames: { hole: "Hole", up: "Up", dizzy: "Dizzy" },
  };

  it("prefers the appearance clicked in the panel over the selected actor's", () => {
    expect(highlightedAppearanceId(spritesheet, "dizzy", "up")).to.equal("dizzy");
  });

  it("uses the appearance clicked in the panel when no actor is selected", () => {
    expect(highlightedAppearanceId(spritesheet, "up", null)).to.equal("up");
  });

  it("falls back to the selected actor's appearance", () => {
    expect(highlightedAppearanceId(spritesheet, null, "up")).to.equal("up");
  });

  it("skips ids the character doesn't have", () => {
    expect(highlightedAppearanceId(spritesheet, "deleted", "up")).to.equal("up");
    expect(highlightedAppearanceId(spritesheet, "deleted", "other")).to.equal(null);
    expect(highlightedAppearanceId(spritesheet, null, null)).to.equal(null);
  });
});

describe("characterIdsFrontFirst", () => {
  const characters = Object.fromEntries(
    ["road", "car", "duck"].map((id) => [id, { ...makeBall(), id, name: id }]),
  );

  it("lists the character drawn in front first (characterZOrder is bottom-most first)", () => {
    expect(characterIdsFrontFirst(characters, ["road", "car", "duck"])).to.deep.equal([
      "duck",
      "car",
      "road",
    ]);
  });

  it("starts with the character whose actors take their turn first", () => {
    const characterZOrder = ["duck", "road", "car"];
    const actors = {
      a1: actor("a1", "duck"),
      a2: actor("a2", "road"),
      a3: actor("a3", "car"),
    };
    const firstActorId = sortActorIdsByTickOrder(actors, characterZOrder)[0];
    expect(characterIdsFrontFirst(characters, characterZOrder)[0]).to.equal(
      actors[firstActorId as keyof typeof actors].characterId,
    );
  });

  it("skips deleted characters and puts characters missing from the order last", () => {
    expect(characterIdsFrontFirst(characters, ["gone", "car", "road"])).to.deep.equal([
      "road",
      "car",
      "duck",
    ]);
    expect(characterIdsFrontFirst(characters, [])).to.deep.equal(["road", "car", "duck"]);
  });
});
