/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect } from "chai";
import { Game } from "../types";
import { WORLDS } from "./constants/constants";
import { applyDataMigrations, applyValueChanges } from "./data-migrations";

describe("data-migrations", () => {
  describe("applyValueChanges", () => {
    it("should convert 'none' to '0'", () => {
      expect(applyValueChanges("none")).to.equal("0");
    });

    it("should remove 'deg' suffix from rotation values", () => {
      expect(applyValueChanges("90deg")).to.equal("90");
      expect(applyValueChanges("180deg")).to.equal("180");
      expect(applyValueChanges("270deg")).to.equal("270");
    });

    it("should convert 'flip-xy' to '180'", () => {
      expect(applyValueChanges("flip-xy")).to.equal("180");
    });

    it("should pass through valid transform values unchanged", () => {
      expect(applyValueChanges("0")).to.equal("0");
      expect(applyValueChanges("90")).to.equal("90");
      expect(applyValueChanges("180")).to.equal("180");
      expect(applyValueChanges("270")).to.equal("270");
      expect(applyValueChanges("flip-x")).to.equal("flip-x");
      expect(applyValueChanges("flip-y")).to.equal("flip-y");
      expect(applyValueChanges("d1")).to.equal("d1");
      expect(applyValueChanges("d2")).to.equal("d2");
    });

    it("should pass through non-transform values unchanged", () => {
      expect(applyValueChanges("hello")).to.equal("hello");
      expect(applyValueChanges(42)).to.equal(42);
      expect(applyValueChanges(null)).to.equal(null);
    });
  });

  describe("applyDataMigrations", () => {
    const makeMinimalGame = (data: Partial<Game["data"]>): Game => ({
      name: "Test Game",
      id: 1,
      userId: 1,
      playCount: 0,
      forkCount: 0,
      forkParent: null,
      user: { id: 1, username: "testuser" },
      thumbnail: "",
      createdAt: "2024-01-01",
      updatedAt: "2024-01-01",
      data: {
        version: 1,
        characters: {},
        world: {
          id: WORLDS.ROOT,
          stages: {},
          globals: {
            click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
            keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
            selectedStageId: {
              id: "selectedStageId",
              name: "Current Level",
              value: "",
              type: "stage",
            },
          },
          input: { keys: {}, clicks: {} },
          evaluatedRuleDetails: {},
          stageVariables: {},
          history: [],
          metadata: { name: "Test", id: 1 },
        },
        undoStack: [],
        redoStack: [],
        ...data,
      } as Game["data"],
      published: false,
      description: null,
    });

    describe("transform migrations", () => {
      it("should migrate actor transforms from 'none' to '0'", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: {
                id: "stage1",
                order: 0,
                name: "Stage 1",
                actors: {
                  actor1: {
                    id: "actor1",
                    characterId: "char1",
                    variableValues: {},
                    appearance: "app1",
                    position: { x: 0, y: 0 },
                    transform: "none" as any,
                  },
                },
                variableValues: {},
              },
            },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: {
                id: "selectedStageId",
                name: "Current Level",
                value: "",
                type: "stage",
              },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: {
              name: "Test",
              id: 1,
              published: false,
              description: null,
            },
          },
        });

        const migrated = applyDataMigrations(game);
        expect(migrated.data.world.stages["stage1"].actors["actor1"].transform).to.equal("0");
      });

      it("should migrate actor transforms from '90deg' to '90'", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: {
                id: "stage1",
                order: 0,
                name: "Stage 1",
                actors: {
                  actor1: {
                    id: "actor1",
                    characterId: "char1",
                    variableValues: {},
                    appearance: "app1",
                    position: { x: 0, y: 0 },
                    transform: "90deg" as any,
                  },
                },
                variableValues: {},
              },
            },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: {
                id: "selectedStageId",
                name: "Current Level",
                value: "",
                type: "stage",
              },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: {
              name: "Test",
              id: 1,
              published: false,
              description: null,
            },
          },
        });

        const migrated = applyDataMigrations(game);
        expect(migrated.data.world.stages["stage1"].actors["actor1"].transform).to.equal("90");
      });
    });

    describe("rule action migrations", () => {
      it("should migrate action.to to action.value", () => {
        const game = makeMinimalGame({
          characters: {
            char1: {
              id: "char1",
              name: "Character",
              rules: [
                {
                  id: "rule1",
                  type: "rule",
                  name: "Test Rule",
                  mainActorId: "actor1",
                  conditions: [],
                  actors: {
                    actor1: {
                      id: "actor1",
                      characterId: "char1",
                      variableValues: {},
                      appearance: "app1",
                      position: { x: 0, y: 0 },
                    },
                  },
                  actions: [
                    {
                      type: "appearance",
                      actorId: "actor1",
                      to: "app2", // Old format
                    } as any,
                  ],
                  extent: { xmin: 0, xmax: 0, ymin: 0, ymax: 0, ignored: {} },
                },
              ],
              spritesheet: {
                appearances: { app1: ["data:..."], app2: ["data:..."] },
                appearanceNames: { app1: "Idle", app2: "Walking" },
              },
              variables: {},
            },
          },
        });

        const migrated = applyDataMigrations(game);
        const rule = migrated.data.characters["char1"].rules[0] as any;
        expect(rule.actions[0].value).to.deep.equal({ constant: "app2" });
        expect(rule.actions[0].to).to.be.undefined;
      });

      it("should convert primitive action.value to RuleValue object", () => {
        const game = makeMinimalGame({
          characters: {
            char1: {
              id: "char1",
              name: "Character",
              rules: [
                {
                  id: "rule1",
                  type: "rule",
                  name: "Test Rule",
                  mainActorId: "actor1",
                  conditions: [],
                  actors: {
                    actor1: {
                      id: "actor1",
                      characterId: "char1",
                      variableValues: {},
                      appearance: "app1",
                      position: { x: 0, y: 0 },
                    },
                  },
                  actions: [
                    {
                      type: "appearance",
                      actorId: "actor1",
                      value: "app2", // Old primitive format
                    } as any,
                  ],
                  extent: { xmin: 0, xmax: 0, ymin: 0, ymax: 0, ignored: {} },
                },
              ],
              spritesheet: {
                appearances: { app1: ["data:..."], app2: ["data:..."] },
                appearanceNames: { app1: "Idle", app2: "Walking" },
              },
              variables: {},
            },
          },
        });

        const migrated = applyDataMigrations(game);
        const rule = migrated.data.characters["char1"].rules[0] as any;
        expect(rule.actions[0].value).to.deep.equal({ constant: "app2" });
      });

      it("should handle transform actions with null value", () => {
        const game = makeMinimalGame({
          characters: {
            char1: {
              id: "char1",
              name: "Character",
              rules: [
                {
                  id: "rule1",
                  type: "rule",
                  name: "Test Rule",
                  mainActorId: "actor1",
                  conditions: [],
                  actors: {
                    actor1: {
                      id: "actor1",
                      characterId: "char1",
                      variableValues: {},
                      appearance: "app1",
                      position: { x: 0, y: 0 },
                    },
                  },
                  actions: [
                    {
                      type: "transform",
                      actorId: "actor1",
                      operation: "set",
                      value: null,
                    } as any,
                  ],
                  extent: { xmin: 0, xmax: 0, ymin: 0, ymax: 0, ignored: {} },
                },
              ],
              spritesheet: {
                appearances: { app1: ["data:..."] },
                appearanceNames: { app1: "Idle" },
              },
              variables: {},
            },
          },
        });

        const migrated = applyDataMigrations(game);
        const rule = migrated.data.characters["char1"].rules[0] as any;
        expect(rule.actions[0].value).to.deep.equal({ constant: "0" });
      });
    });

    describe("condition migrations", () => {
      it("should migrate object-style conditions to array format", () => {
        const game = makeMinimalGame({
          characters: {
            char1: {
              id: "char1",
              name: "Character",
              rules: [
                {
                  id: "rule1",
                  type: "rule",
                  name: "Test Rule",
                  mainActorId: "actor1",
                  conditions: {
                    actor1: {
                      appearance: {
                        value: { constant: "app1" },
                      },
                    },
                  } as any,
                  actors: {
                    actor1: {
                      id: "actor1",
                      characterId: "char1",
                      variableValues: {},
                      appearance: "app1",
                      position: { x: 0, y: 0 },
                    },
                  },
                  actions: [],
                  extent: { xmin: 0, xmax: 0, ymin: 0, ymax: 0, ignored: {} },
                },
              ],
              spritesheet: {
                appearances: { app1: ["data:..."] },
                appearanceNames: { app1: "Idle" },
              },
              variables: {},
            },
          },
        });

        const migrated = applyDataMigrations(game);
        const rule = migrated.data.characters["char1"].rules[0] as any;
        expect(Array.isArray(rule.conditions)).to.be.true;
        expect(rule.conditions.length).to.be.greaterThan(0);
        expect(rule.conditions[0].left).to.exist;
        expect(rule.conditions[0].right).to.exist;
        expect(rule.conditions[0].comparator).to.equal("=");
      });

      it("should ensure conditions array is initialized if missing", () => {
        const game = makeMinimalGame({
          characters: {
            char1: {
              id: "char1",
              name: "Character",
              rules: [
                {
                  id: "rule1",
                  type: "rule",
                  name: "Test Rule",
                  mainActorId: "actor1",
                  // conditions missing entirely
                  actors: {
                    actor1: {
                      id: "actor1",
                      characterId: "char1",
                      variableValues: {},
                      appearance: "app1",
                      position: { x: 0, y: 0 },
                    },
                  },
                  actions: [],
                  extent: { xmin: 0, xmax: 0, ymin: 0, ymax: 0, ignored: {} },
                } as any,
              ],
              spritesheet: {
                appearances: { app1: ["data:..."] },
                appearanceNames: { app1: "Idle" },
              },
              variables: {},
            },
          },
        });

        const migrated = applyDataMigrations(game);
        const rule = migrated.data.characters["char1"].rules[0] as any;
        expect(Array.isArray(rule.conditions)).to.be.true;
      });
    });

    describe("key migrations", () => {
      it("canonicalizes legacy event codes and key-test constants", () => {
        const game = makeMinimalGame({
          characters: {
            char1: {
              id: "char1",
              name: "Character",
              rules: [
                {
                  id: "event1",
                  type: "group-event",
                  event: "key",
                  code: 39 as any,
                  rules: [
                    {
                      id: "flow1",
                      type: "group-flow",
                      name: "Key test",
                      behavior: "first",
                      check: {
                        id: "check1",
                        mainActorId: "actor1",
                        actors: {},
                        extent: { xmin: 0, xmax: 0, ymin: 0, ymax: 0, ignored: {} },
                        conditions: [
                          {
                            key: "condition1",
                            enabled: true,
                            left: { globalId: "keypress" },
                            comparator: "=",
                            right: { constant: "a" },
                          },
                          {
                            key: "condition2",
                            enabled: true,
                            left: { constant: 32 as any },
                            comparator: "=",
                            right: { globalId: "keypress" },
                          },
                        ],
                      },
                      rules: [],
                    },
                  ],
                },
              ],
              spritesheet: { appearances: {}, appearanceNames: {} },
              variables: {},
            },
          },
        });

        const migrated = applyDataMigrations(game);
        const event = migrated.data.characters.char1.rules[0] as any;
        expect(event.code).to.equal("ArrowRight");
        expect(event.rules[0].check.conditions[0].right.constant).to.equal("A");
        expect(event.rules[0].check.conditions[1].left.constant).to.equal("Space");
      });
    });

    describe("dice condition migration", () => {
      // These are old saves, which the current types rightly don't describe.
      const diceRule = (id: string, mainActorId: string): any => ({
        id,
        type: "rule",
        mainActorId,
        actors: {},
        actions: [],
        conditions: [
          {
            key: `cond-${id}`,
            enabled: true,
            left: { random: { min: 0, max: 99 } },
            comparator: "<=",
            right: { constant: "10" },
          },
        ],
      });

      it("should turn each dice condition into its own random variable", () => {
        const game = makeMinimalGame({
          characters: {
            ship: {
              id: "ship",
              name: "Ship",
              variables: {},
              rules: [
                {
                  id: "group",
                  type: "group-flow",
                  behavior: "first",
                  rules: [diceRule("right", "actor-a"), diceRule("left", "actor-b")],
                },
              ],
            } as any,
          },
        });

        const migrated = applyDataMigrations(game as unknown as Game) as any;
        const ship = migrated.data.characters.ship;
        const [right, left] = ship.rules[0].rules;

        expect(right.conditions[0].left.actorId).to.equal("actor-a");
        expect(left.conditions[0].left.actorId).to.equal("actor-b");
        // In a "first" group a shared roll would stop the second rule from ever
        // passing once the first had failed, so each keeps its own roll.
        expect(right.conditions[0].left.variableId).to.not.equal(left.conditions[0].left.variableId);
        expect(ship.variables[right.conditions[0].left.variableId]).to.deep.equal({
          id: right.conditions[0].left.variableId,
          name: "Random",
          defaultValue: "0",
          random: { min: 0, max: 99 },
        });
      });

      it("should migrate a dice condition on either side, and in a group's check", () => {
        const game = makeMinimalGame({
          characters: {
            ship: {
              id: "ship",
              name: "Ship",
              variables: {},
              rules: [
                {
                  id: "group",
                  type: "group-flow",
                  behavior: "all",
                  check: {
                    id: "check",
                    mainActorId: "actor-a",
                    actors: {},
                    conditions: [
                      {
                        key: "check-cond",
                        enabled: true,
                        left: { constant: "10" },
                        comparator: ">=",
                        right: { random: { min: 1, max: 6 } },
                      },
                    ],
                  },
                  rules: [],
                },
              ],
            } as any,
          },
        });

        const migrated = applyDataMigrations(game as unknown as Game) as any;
        const ship = migrated.data.characters.ship;
        const { right } = ship.rules[0].check.conditions[0];

        expect(right.actorId).to.equal("actor-a");
        expect(ship.variables[right.variableId].random).to.deep.equal({ min: 1, max: 6 });
      });

      it("should migrate an unsaved draft too", () => {
        const game = makeMinimalGame({}) as any;
        game.unsavedData = {
          ...game.data,
          characters: {
            ship: {
              id: "ship",
              name: "Ship",
              variables: {},
              rules: [diceRule("right", "actor-a")],
            },
          },
        };

        const migrated = applyDataMigrations(game as Game) as any;
        const ship = migrated.unsavedData.characters.ship;

        expect(ship.rules[0].conditions[0].left.actorId).to.equal("actor-a");
        expect(Object.keys(ship.variables)).to.have.length(1);
      });
    });

    describe("nested rule containers", () => {
      it("should migrate rules inside flow containers", () => {
        const game = makeMinimalGame({
          characters: {
            char1: {
              id: "char1",
              name: "Character",
              rules: [
                {
                  id: "flow1",
                  type: "group-flow",
                  name: "Flow Container",
                  behavior: "first",
                  rules: [
                    {
                      id: "rule1",
                      type: "rule",
                      name: "Nested Rule",
                      mainActorId: "actor1",
                      conditions: [],
                      actors: {
                        actor1: {
                          id: "actor1",
                          characterId: "char1",
                          variableValues: {},
                          appearance: "app1",
                          position: { x: 0, y: 0 },
                        },
                      },
                      actions: [
                        {
                          type: "appearance",
                          actorId: "actor1",
                          to: "app2", // Old format
                        } as any,
                      ],
                      extent: { xmin: 0, xmax: 0, ymin: 0, ymax: 0, ignored: {} },
                    },
                  ],
                },
              ],
              spritesheet: {
                appearances: { app1: ["data:..."], app2: ["data:..."] },
                appearanceNames: { app1: "Idle", app2: "Walking" },
              },
              variables: {},
            },
          },
        });

        const migrated = applyDataMigrations(game);
        const flowContainer = migrated.data.characters["char1"].rules[0] as any;
        const nestedRule = flowContainer.rules[0];
        expect(nestedRule.actions[0].value).to.deep.equal({ constant: "app2" });
        expect(nestedRule.actions[0].to).to.be.undefined;
      });
    });

    describe("Camera Follow moving from the World to each level", () => {
      // Saved before the move: two levels with a player each, the World's
      // Camera Follow on Level 1's player, and a "camera follows me" rule.
      const legacyGame = () => {
        const stage = (id: string, actorId: string) => ({
          id,
          name: id,
          order: 0,
          actors: { [actorId]: { id: actorId, characterId: "player", position: { x: 1, y: 1 } } },
          variableValues: {
            width: "10",
            height: "10",
            wrapX: "false",
            wrapY: "false",
            tileSize: "40",
            background: "#000",
            difficulty: "1",
          },
        });
        const game = makeMinimalGame({
          version: 2,
          characters: {
            player: {
              id: "player",
              name: "Player",
              variables: {},
              spritesheet: { appearances: {}, appearanceNames: {} },
              rules: [
                {
                  id: "follow-me",
                  name: "Follow me",
                  mainActorId: "actor:p1",
                  actors: {},
                  conditions: [
                    {
                      key: "c1",
                      enabled: true,
                      left: { globalId: "cameraFollow" },
                      comparator: "!=",
                      right: { constant: "actor:p1" },
                    },
                  ],
                  actions: [
                    {
                      type: "global",
                      global: "cameraFollow",
                      operation: "set",
                      value: { constant: "actor:p1" },
                    },
                  ],
                },
              ],
            },
          } as any,
          characterZOrder: ["player"],
          ui: { playback: { speed: 250, running: false } } as any,
        }) as any;
        game.data.world.stages = {
          level1: stage("level1", "actor:p1"),
          level2: stage("level2", "actor:p2"),
        };
        game.data.world.globals.cameraFollow = {
          id: "cameraFollow",
          name: "Camera Follow",
          value: "actor:p1",
          type: "actor",
        };
        game.data.world.stageVariables = {
          width: { id: "width", name: "Width", type: "number" },
          wrapX: { id: "wrapX", name: "Wrap Horizontally", type: "boolean" },
          height: { id: "height", name: "Height", type: "number" },
          wrapY: { id: "wrapY", name: "Wrap Vertically", type: "boolean" },
          tileSize: { id: "tileSize", name: "Tile Size", type: "number" },
          background: { id: "background", name: "Background", type: "background" },
          difficulty: { id: "difficulty", name: "Difficulty" },
        };
        game.data.world.history = [{ globals: { cameraFollow: { value: ["actor:p2", "actor:p1"] } } }];
        return game;
      };

      it("follows the saved actor on its own level, and nothing on the others", () => {
        const { world } = applyDataMigrations(legacyGame()).data as any;
        expect(world.stages.level1.variableValues.cameraFollow).to.equal("actor:p1");
        expect(world.stages.level2.variableValues.cameraFollow).to.equal("");
        expect(world.globals.cameraFollow).to.equal(undefined);
        expect(world.history).to.deep.equal([]);
      });

      it("adds Camera Follow to the Level variables, after the other built-ins", () => {
        const { world } = applyDataMigrations(legacyGame()).data as any;
        expect(world.stageVariables.cameraFollow).to.deep.equal({
          id: "cameraFollow",
          name: "Camera Follow",
          type: "actor",
        });
        expect(Object.keys(world.stageVariables).slice(-2)).to.deep.equal([
          "cameraFollow",
          "difficulty",
        ]);
      });

      it("points rules that set or check Camera Follow at the level's", () => {
        const { characters } = applyDataMigrations(legacyGame()).data as any;
        const rule = characters.player.rules[0];
        expect(rule.actions[0]).to.deep.equal({
          type: "stageVariable",
          stageVariable: "cameraFollow",
          operation: "set",
          value: { constant: "actor:p1" },
        });
        expect(rule.conditions[0].left).to.deep.equal({ stageVariableId: "cameraFollow" });
      });

      it("drops a followed actor that's on no level", () => {
        const game = legacyGame();
        game.data.world.globals.cameraFollow.value = "actor:gone";
        const { world } = applyDataMigrations(game).data as any;
        expect(world.stages.level1.variableValues.cameraFollow).to.equal("");
        expect(world.stages.level2.variableValues.cameraFollow).to.equal("");
      });

      it("keeps the game's saved settings, like its playback speed", () => {
        const migrated = applyDataMigrations(legacyGame()) as any;
        expect(migrated.data.ui.playback.speed).to.equal(250);
      });

      it("moves an unsaved draft's Camera Follow too", () => {
        const game = legacyGame();
        game.unsavedData = JSON.parse(JSON.stringify(game.data));
        game.unsavedData.world.globals.cameraFollow.value = "actor:p2";
        const { world } = (applyDataMigrations(game) as any).unsavedData;
        expect(world.stages.level2.variableValues.cameraFollow).to.equal("actor:p2");
        expect(world.stages.level1.variableValues.cameraFollow).to.equal("");
      });

      it("leaves a game that's already moved unchanged", () => {
        const once = applyDataMigrations(legacyGame());
        expect(applyDataMigrations(JSON.parse(JSON.stringify(once)))).to.deep.equal(once);
      });
    });

    describe("games that need no migration", () => {
      it("leaves rule boxes alone, so a saved game keeps its playback speed", () => {
        // A game the editor already migrated and saved, after the author added
        // a rule box (which the editor makes without conditions or actions).
        const saved = applyDataMigrations(makeMinimalGame({})) as any;
        saved.data.characters.char1 = {
          id: "char1",
          name: "Character",
          rules: [
            {
              id: "idle",
              type: "group-event",
              event: "idle",
              rules: [
                { id: "flow1", type: "group-flow", name: "Box", behavior: "random", rules: [] },
              ],
            },
          ],
          spritesheet: { appearances: {}, appearanceNames: {} },
          variables: {},
        };
        saved.data.ui = { playback: { speed: 250, running: false } };

        const migrated = applyDataMigrations(JSON.parse(JSON.stringify(saved))) as any;
        const events = migrated.data.characters.char1.rules[0];
        expect(events.actions).to.be.undefined;
        expect(events.rules[0].conditions).to.be.undefined;
        expect(migrated.data.ui.playback.speed).to.equal(250);
      });
    });

    describe("game structure preservation", () => {
      it("should preserve game metadata", () => {
        const game = makeMinimalGame({});
        const migrated = applyDataMigrations(game);

        expect(migrated.name).to.equal("Test Game");
        expect(migrated.id).to.equal(1);
        expect(migrated.userId).to.equal(1);
        expect(migrated.user.username).to.equal("testuser");
      });

      it("should not mutate original game object", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: {
                id: "stage1",
                order: 0,
                name: "Stage 1",
                actors: {
                  actor1: {
                    id: "actor1",
                    characterId: "char1",
                    variableValues: {},
                    appearance: "app1",
                    position: { x: 0, y: 0 },
                    transform: "none" as any,
                  },
                },
                variableValues: {},
              },
            },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: {
                id: "selectedStageId",
                name: "Current Level",
                value: "",
                type: "stage",
              },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: {
              name: "Test",
              id: 1,
              published: false,
              description: null,
            },
          },
        });

        const originalTransform = game.data.world.stages["stage1"].actors["actor1"].transform;
        applyDataMigrations(game);

        // Original should be unchanged
        expect(game.data.world.stages["stage1"].actors["actor1"].transform).to.equal(
          originalTransform,
        );
      });
    });

    describe("stage wrap migrations", () => {
      const makeStageWithLegacyWrap = (overrides: { wrapX?: boolean; wrapY?: boolean }) => ({
        id: "stage1",
        order: 0,
        name: "Stage 1",
        actors: {},
        ...overrides,
      });

      it("should backfill built-in wrapX/wrapY definitions on the world", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: { stage1: makeStageWithLegacyWrap({ wrapX: true, wrapY: false }) as any },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: { id: "selectedStageId", name: "Current Level", value: "", type: "stage" },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });

        const migrated = applyDataMigrations(game);
        expect(migrated.data.world.stageVariables.wrapX).to.deep.include({
          id: "wrapX",
          type: "boolean",
        });
        expect(migrated.data.world.stageVariables.wrapY).to.deep.include({
          id: "wrapY",
          type: "boolean",
        });
      });

      it("should fold legacy stage.wrapX/wrapY into stage.variableValues", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: { stage1: makeStageWithLegacyWrap({ wrapX: true, wrapY: false }) as any },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: { id: "selectedStageId", name: "Current Level", value: "", type: "stage" },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });

        const migrated = applyDataMigrations(game);
        const stage = migrated.data.world.stages["stage1"];
        expect(stage.variableValues.wrapX).to.equal("true");
        expect(stage.variableValues.wrapY).to.equal("false");
        expect((stage as any).wrapX).to.be.undefined;
        expect((stage as any).wrapY).to.be.undefined;
      });

      it("should also migrate stages on game.unsavedData", () => {
        const game = makeMinimalGame({}) as any;
        game.unsavedData = {
          version: 2,
          characters: {},
          characterZOrder: [],
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: {
                id: "stage1",
                order: 0,
                name: "Stage 1",
                actors: {},
                width: 8,
                height: 5,
                wrapX: false,
                wrapY: true,
              },
            },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: { id: "selectedStageId", name: "Current Level", value: "", type: "stage" },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        };

        const migrated = applyDataMigrations(game) as any;
        const stage = migrated.unsavedData.world.stages.stage1;
        expect(stage.variableValues.wrapX).to.equal("false");
        expect(stage.variableValues.wrapY).to.equal("true");
        expect(stage.variableValues.width).to.equal("8");
        expect(stage.variableValues.height).to.equal("5");
        expect(stage.width).to.be.undefined;
        expect(stage.height).to.be.undefined;
        expect(migrated.unsavedData.world.stageVariables.width).to.deep.include({
          id: "width",
          type: "number",
        });
      });
    });

    describe("stage size migrations", () => {
      it("should fold legacy stage.width/stage.height into stage.variableValues", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: {
                id: "stage1",
                order: 0,
                name: "Stage 1",
                actors: {},
                width: 17,
                height: 9,
              } as any,
            },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: { id: "selectedStageId", name: "Current Level", value: "", type: "stage" },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });

        const migrated = applyDataMigrations(game);
        const stage = migrated.data.world.stages["stage1"];
        expect(stage.variableValues.width).to.equal("17");
        expect(stage.variableValues.height).to.equal("9");
        expect((stage as any).width).to.be.undefined;
        expect((stage as any).height).to.be.undefined;
        expect(migrated.data.world.stageVariables.width).to.deep.include({
          id: "width",
          type: "number",
        });
        expect(migrated.data.world.stageVariables.height).to.deep.include({
          id: "height",
          type: "number",
        });
      });

      it("should fold legacy stage.scale (numeric multiplier) into tileSize px", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: {
                id: "stage1",
                order: 0,
                name: "Stage 1",
                actors: {},
                scale: 0.5,
              } as any,
            },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: { id: "selectedStageId", name: "Current Level", value: "", type: "stage" },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });
        const migrated = applyDataMigrations(game);
        const stage = migrated.data.world.stages["stage1"];
        expect(stage.variableValues.tileSize).to.equal("20");
        expect((stage as any).scale).to.be.undefined;
      });

      it("should fold legacy stage.background into variableValues and strip the field", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stageColor: {
                id: "stageColor",
                order: 0,
                name: "Color Stage",
                actors: {},
                background: "#7c3aed",
              } as any,
              stageImage: {
                id: "stageImage",
                order: 1,
                name: "Image Stage",
                actors: {},
                background: "url(https://example.com/foo.png)",
              } as any,
            },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: { id: "selectedStageId", name: "Current Level", value: "", type: "stage" },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });
        const migrated = applyDataMigrations(game);
        const stages = migrated.data.world.stages;
        expect(stages.stageColor.variableValues.background).to.equal("#7c3aed");
        expect(stages.stageImage.variableValues.background).to.equal("url(https://example.com/foo.png)");
        expect((stages.stageColor as any).background).to.be.undefined;
        expect((stages.stageImage as any).background).to.be.undefined;
        expect(migrated.data.world.stageVariables.background).to.deep.include({
          id: "background",
          type: "background",
        });
      });

      it("should fold legacy stage.scale='fit' into tileSize=40 + force zoom checkboxes on", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: {
                id: "stage1",
                order: 0,
                name: "Stage 1",
                actors: {},
                scale: "fit",
              } as any,
            },
            globals: {
              click: { id: "click", name: "Clicked Actor", value: "", type: "actor" },
              keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" },
              selectedStageId: { id: "selectedStageId", name: "Current Level", value: "", type: "stage" },
            },
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {},
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });
        const migrated = applyDataMigrations(game);
        const stage = migrated.data.world.stages["stage1"];
        expect(stage.variableValues.tileSize).to.equal("40");
        expect(stage.zoomToFill).to.equal(true);
        expect(stage.zoomToFit).to.equal(true);
        expect((stage as any).scale).to.be.undefined;
      });
    });

    describe("stage variable defaultValue migrations", () => {
      const stageWithoutVarValues = (id: string) => ({
        id,
        order: 0,
        name: id,
        actors: {},
      });

      const baseGlobals = {
        click: { id: "click", name: "Clicked Actor", value: "", type: "actor" as const },
        keypress: { id: "keypress", name: "Key Pressed", value: "", type: "key" as const },
        selectedStageId: {
          id: "selectedStageId" as const,
          name: "Current Level" as const,
          value: "",
          type: "stage" as const,
        },
      };

      it("should seed missing per-stage values from the definition's legacy defaultValue", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: stageWithoutVarValues("stage1") as any,
              stage2: stageWithoutVarValues("stage2") as any,
            },
            globals: baseGlobals,
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {
              difficulty: { id: "difficulty", name: "Difficulty", defaultValue: "7" } as any,
            },
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });

        const migrated = applyDataMigrations(game);
        expect(migrated.data.world.stages["stage1"].variableValues.difficulty).to.equal("7");
        expect(migrated.data.world.stages["stage2"].variableValues.difficulty).to.equal("7");
      });

      it("should not overwrite an existing per-stage value during seeding", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: {
              stage1: {
                ...stageWithoutVarValues("stage1"),
                variableValues: { difficulty: "easy" },
              } as any,
            },
            globals: baseGlobals,
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {
              difficulty: { id: "difficulty", name: "Difficulty", defaultValue: "7" } as any,
            },
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });

        const migrated = applyDataMigrations(game);
        expect(migrated.data.world.stages["stage1"].variableValues.difficulty).to.equal("easy");
      });

      it("should strip defaultValue from stage variable definitions", () => {
        const game = makeMinimalGame({
          world: {
            id: WORLDS.ROOT,
            stages: { stage1: stageWithoutVarValues("stage1") as any },
            globals: baseGlobals,
            input: { keys: {}, clicks: {} },
            evaluatedRuleDetails: {},
            stageVariables: {
              difficulty: { id: "difficulty", name: "Difficulty", defaultValue: "7" } as any,
            },
            history: [],
            metadata: { name: "Test", id: 1, published: false, description: null },
          },
        });

        const migrated = applyDataMigrations(game);
        expect((migrated.data.world.stageVariables.difficulty as any).defaultValue).to.be.undefined;
      });
    });

    describe("games that have never been saved", () => {
      it("should migrate the unsaved draft when there is no saved data", () => {
        // A new game on this computer that was edited but never saved, as
        // localStorage holds it: data is null and only the draft exists.
        const draft = makeMinimalGame({
          characters: {
            char1: {
              id: "char1",
              name: "box",
              rules: [
                {
                  id: "rule:1",
                  type: "group-flow",
                  behavior: "first",
                  name: "Untitled Rule Box",
                  rules: [],
                },
              ],
              spritesheet: { appearances: {}, appearanceNames: {} },
              variables: {},
            } as any,
          },
        }).data;
        const game = { id: "ls-1", data: null, unsavedData: draft } as any as Game;

        const migrated = applyDataMigrations(game) as any;
        expect(migrated.data).to.equal(null);
        expect(migrated.unsavedData.characters.char1.rules[0].name).to.equal("Untitled Rule Box");
      });
    });
  });
});
