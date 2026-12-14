import express from "express";
import { IsNull, Not } from "typeorm";
import { sendForkEmail } from "src/connectors/email";
import { AppDataSource } from "src/db/data-source";
import { DEFAULT_NOTIFICATION_SETTINGS, User } from "src/db/entity/user";
import { World } from "src/db/entity/world";
import { WorldVersion } from "src/db/entity/world-version";
import { optionalUserFromAuth, userFromAuth } from "src/middleware";

const router = express.Router();

function isOwner(world: World, user: User | undefined | null) {
  return !!user && String(world.userId) === String(user.id);
}

/**
 * A game nobody has published is private to the person who made it: the
 * privacy policy and terms promise that. The tutorial is the one exception -
 * everyone starts from it, published or not.
 */
function canView(world: World, user: User | undefined | null) {
  return (
    world.isPublished() ||
    isOwner(world, user) ||
    String(world.id) === String(process.env.TUTORIAL_WORLD_ID)
  );
}

/**
 * Whether the viewer gets the published version rather than the author's
 * working copy: everyone but the author does, once there is one. The author
 * does too when they ask for `version=published`, as the play page does.
 */
function seesPublished(world: World, user: User | undefined | null, version?: unknown) {
  return world.isPublished() && (version === "published" || !isOwner(world, user));
}

/** What lists of games load: the published version's title and picture, but not its game. */
const LIST_RELATIONS = ["user", "forkParent", "forkParent.publishedVersion", "publishedVersion"];

/**
 * A world as the viewer may see it. A published remix of a game that isn't
 * published (or stopped being) mustn't show that game's name, thumbnail,
 * description or author, so its "remixed from" is left off.
 */
function serializeFor(
  world: World,
  user: User | undefined | null,
  asPublished = seesPublished(world, user),
) {
  const json = world.serialize(asPublished);
  if (world.forkParent && !canView(world.forkParent, user)) {
    json.forkParent = null;
  }
  return json;
}

/** The published version with its game, which lists of games leave out. */
function publishedVersionWithData(world: World) {
  return AppDataSource.getRepository(WorldVersion)
    .createQueryBuilder("version")
    .addSelect("version.data")
    .where("version.id = :id", { id: world.publishedVersionId })
    .getOneOrFail();
}

const EXPLORE_PAGE_SIZE = 24;
const EXPLORE_MAX_PAGE_SIZE = 60;

/**
 * How many days of age ten times the plays makes up for on the Public Games
 * page. Ranking by plays alone kept the oldest games on top: they'd had the
 * longest to collect plays, and being on top got them more. Instead a game's
 * score is log10(plays + 1) minus its age in days over this, so a game played
 * 10x as much as another sits level with it when it's this many days older,
 * and 100x when it's twice as old. A hit stays near the top for months, but
 * newer games played about as much always overtake it eventually.
 */
const EXPLORE_DAYS_PER_TENFOLD_PLAYS = 60;

/**
 * Age counts from when the game was first published: not when it was created,
 * which would sink a game its author worked on for a while before sharing,
 * and not its latest publish, which would let republishing bump a game back up.
 * Versions are kept, so the earliest one is the first publish.
 *
 * Except for games published before versions existed: AddWorldVersions gave
 * each one a version dated its last save, since authors edited published games
 * in place, so a years-old game saved just before then would look new. Those
 * versions are the only ones dated before that migration went out (every real
 * publish came after), and for them the game's creation is the best guess.
 * It went out with the production deploy of b95da22, which started at this
 * time; migrations run when the app starts.
 */
const VERSIONS_RELEASED_AT = "2026-11-18T16:36:12Z";
const FIRST_PUBLISHED_AT = `(CASE
  WHEN "firstVersion"."firstPublishedAt" < '${VERSIONS_RELEASED_AT}'::timestamptz
  THEN world."createdAt"
  ELSE "firstVersion"."firstPublishedAt"
END)`;
const EXPLORE_SCORE = `(
  LOG(world."playCount"::float8 + 1)
  - EXTRACT(EPOCH FROM (NOW() - ${FIRST_PUBLISHED_AT}))
    / ${86400 * EXPLORE_DAYS_PER_TENFOLD_PLAYS}
)`;

/**
 * Published games, best first: most played, discounted by age (see
 * EXPLORE_DAYS_PER_TENFOLD_PLAYS). Pages through with `offset` and `limit`
 * (the Public Games page asks for more as you go), and `q` narrows it to
 * games whose title or author's username contains it.
 */
router.get("/worlds/explore", optionalUserFromAuth, async (req, res) => {
  const limit = Math.min(
    Math.max(Math.floor(Number(req.query.limit)) || EXPLORE_PAGE_SIZE, 1),
    EXPLORE_MAX_PAGE_SIZE,
  );
  const offset = Math.max(Math.floor(Number(req.query.offset)) || 0, 0);
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

  const query = AppDataSource.getRepository(World)
    .createQueryBuilder("world")
    .leftJoinAndSelect("world.user", "user")
    .leftJoinAndSelect("world.forkParent", "forkParent")
    .leftJoinAndSelect("forkParent.publishedVersion", "forkParentVersion")
    .innerJoinAndSelect("world.publishedVersion", "version")
    .innerJoin(
      (sub) =>
        sub
          .select('v."worldId"', "worldId")
          .addSelect('MIN(v."createdAt")', "firstPublishedAt")
          .from(WorldVersion, "v")
          .groupBy('v."worldId"'),
      "firstVersion",
      '"firstVersion"."worldId" = world.id',
    );
  if (q) {
    // Match the text literally: % and _ in a search mean themselves.
    const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    query.andWhere("(version.name ILIKE :pattern OR user.username ILIKE :pattern)", { pattern });
  }
  // Every join is to one row per world, so plain OFFSET/LIMIT pages correctly
  // (skip/take would wrap the query to cope with joins that multiply rows, and
  // that wrapper can't order by an expression).
  const worlds = await query
    .addSelect(EXPLORE_SCORE, "score")
    .orderBy("score", "DESC")
    .addOrderBy("world.id", "DESC")
    .offset(offset)
    .limit(limit)
    .getMany();
  // Authors see their own games here as everyone else does: as published.
  res.json(worlds.map((w) => serializeFor(w, req.user, true)));
});

/**
 * Count a play or a remix. The increment happens in the database, so two at
 * once can't lose a count.
 */
async function incrementCount(id: number, column: "playCount" | "forkCount") {
  await AppDataSource.getRepository(World)
    .createQueryBuilder()
    .update()
    .set({ [column]: () => `"${column}" + 1` })
    .where("id = :id", { id })
    .execute();
}

router.get("/worlds/:objectId", optionalUserFromAuth, async (req, res) => {
  let objectId = req.params.objectId;
  if (objectId === "tutorial") {
    objectId = process.env.TUTORIAL_WORLD_ID!;
  }
  const world = await AppDataSource.getRepository(World).findOne({
    where: { id: Number(objectId) },
    relations: LIST_RELATIONS,
  });
  // An unpublished game someone else made looks exactly like a missing one,
  // so ids can't be used to find out which games exist.
  if (!world || !canView(world, req.user)) {
    res.status(404).json({ message: "Sorry, this world could not be found." });
    return;
  }

  await incrementCount(world.id, "playCount");
  world.playCount = Number(world.playCount) + 1;

  // The owner gets both data and unsavedData - the editor decides which to use.
  // Anyone else gets the published version: the author's saves and unsaved
  // draft stay private until they publish them. `version` says which one this is.
  const published = seesPublished(world, req.user, req.query.version);
  res.json(
    Object.assign({}, serializeFor(world, req.user, published), {
      data: published ? (await publishedVersionWithData(world)).data : world.data,
      unsavedData: isOwner(world, req.user) && !published ? (world.unsavedData ?? null) : null,
      version: published ? "published" : "latest",
    }),
  );
});

// Auth Required:

router.get(
  "/worlds",
  // "My games" is meaningless without a working login, unlike a public profile.
  (req, res, next) =>
    req.query.user === "me" ? userFromAuth(req, res, next) : optionalUserFromAuth(req, res, next),
  async (req, res) => {
    let user: User | null = null;
    if (req.query.user === "me") {
      if (req.user) {
        user = req.user;
      } else {
        return res.status(404).json({ message: "Sorry, you must sign in." });
      }
    } else {
      user = await AppDataSource.getRepository(User).findOneBy({
        username: req.query.user as string,
      });
    }

    if (!user) {
      return res.status(401).json({ message: "This user does not exist." });
    }

    // Someone else's list - their profile page - holds only what they've published.
    const owner = !!req.user && String(req.user.id) === String(user.id);
    const worlds = await AppDataSource.getRepository(World).find({
      relations: LIST_RELATIONS,
      where: owner ? { userId: user.id } : { userId: user.id, publishedVersionId: Not(IsNull()) },
    });
    // My Games shows the author's latest saves; a profile shows what's published, even to its owner.
    res.json(worlds.map((w) => serializeFor(w, req.user, req.query.user !== "me")));
  },
);

router.post("/worlds", userFromAuth, async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required." });
  }
  const { fork } = req.query;
  let { from } = req.query;

  let sourceWorld: World | null = null;
  let newWorld: World | null = null;
  if (from) {
    if (from === "tutorial") {
      from = process.env.TUTORIAL_WORLD_ID;
    }
    sourceWorld = await AppDataSource.getRepository(World).findOne({
      where: { id: Number(from) },
      relations: ["user"],
    });
    // Copying an unpublished game someone else made would hand out a private game.
    if (!sourceWorld || !canView(sourceWorld, req.user)) {
      return res.status(404).json({ message: "Sorry, this world could not be found." });
    }
    if (!sourceWorld.allowCopies && !isOwner(sourceWorld, req.user)) {
      return res.status(403).json({ message: "The author of this game doesn't allow copies." });
    }
  }
  if (sourceWorld) {
    // Someone else's published game is copied as it's published, not as its
    // author last saved it - and so is the author's own with `version=published`.
    const source: Pick<World, "name" | "data" | "thumbnail"> = seesPublished(
      sourceWorld,
      req.user,
      req.query.version,
    )
      ? await publishedVersionWithData(sourceWorld)
      : sourceWorld;
    if (fork) {
      await incrementCount(sourceWorld.id, "forkCount");
      sourceWorld.forkCount = Number(sourceWorld.forkCount) + 1;

      // Send fork notification email to owner
      const owner = sourceWorld.user;
      const notificationSettings = owner?.notificationSettings ?? DEFAULT_NOTIFICATION_SETTINGS;
      if (owner?.email && notificationSettings.forks) {
        await sendForkEmail(owner, {
          forkerUsername: req.user.username,
          worldName: source.name,
          worldId: sourceWorld.id,
        });
      }
    }
    newWorld = AppDataSource.getRepository(World).create({
      userId: req.user.id,
      name: `Copy of ${source.name}`,
      data: source.data,
      thumbnail: source.thumbnail,
      forkParentId: fork ? sourceWorld.id : null,
      updatedAt: new Date(),
    });
  } else {
    newWorld = AppDataSource.getRepository(World).create({
      userId: req.user.id,
      name: "Untitled",
      data: null,
      thumbnail: "#",
      updatedAt: new Date(),
    });
  }
  await AppDataSource.getRepository(World).save(newWorld);
  res.json(newWorld.serialize());
});

/**
 * A description or credits line in the request replaces the saved one -
 * including null, which is how clearing it arrives. One that's left out keeps
 * what's saved: the editor only sends them when they've been changed there.
 */
function textFieldFrom(
  body: Record<string, unknown>,
  current: Pick<World, "description" | "credits">,
  field: "description" | "credits",
): string | null {
  return field in body ? ((body[field] as string | null) ?? null) : current[field];
}

/** Freeze the game as it's saved now and make it what players get. */
async function publishVersion(world: World) {
  const version = await AppDataSource.getRepository(WorldVersion).save({
    worldId: world.id,
    data: world.data!,
    name: world.name,
    description: world.description,
    credits: world.credits,
    thumbnail: world.thumbnail,
  });
  world.publishedVersionId = version.id;
  world.publishedVersion = version;
  world.published = true;
}

/** The columns a draft or a discard can change. */
const DRAFT_COLUMNS = [
  "name",
  "unsavedData",
  "unsavedDataUpdatedAt",
  "description",
  "credits",
  "published",
  "publishedVersionId",
] as const;

router.put("/worlds/:objectId", userFromAuth, async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "This user does not exist." });
  }

  const { objectId } = req.params;
  const action = req.query.action as string | undefined; // 'save', 'saveDraft', or 'discard'
  const world = await AppDataSource.getRepository(World).findOneBy({
    userId: req.user.id,
    id: Number(objectId),
  });
  if (!world) {
    res.status(404).json({ message: "No world with that ID exists for that user." });
    return;
  }
  const loaded = { ...world };

  // Handle different save actions
  if (action === "save") {
    // Save: copy unsavedData to data, clear unsavedData and timestamp
    world.data = req.body.data || (world.unsavedData as Record<string, unknown>);
    world.unsavedData = null;
    world.unsavedDataUpdatedAt = null;
    // Also update name and thumbnail if provided
    world.name = req.body.name || world.name;
    world.thumbnail = req.body.thumbnail || world.thumbnail;
    world.description = textFieldFrom(req.body, world, "description");
    world.credits = textFieldFrom(req.body, world, "credits");
    world.updatedAt = new Date();
  } else if (action === "discard") {
    // Discard: clear unsavedData and timestamp. If the world was never
    // committed (data is still null), remove it entirely so we don't leave a
    // blank "Untitled" row on the user's dashboard.
    world.unsavedData = null;
    world.unsavedDataUpdatedAt = null;
    if (world.data === null) {
      await AppDataSource.getRepository(World).remove(world);
      return res.json({ success: true, deleted: true });
    }
  } else {
    // Default: saveDraft - save to unsavedData and update timestamp.
    // Note: we deliberately do NOT update world.thumbnail here. The thumbnail
    // represents the last committed (saved) state of the world, so it should
    // only change on an explicit "save". Updating it during draft autosaves
    // would make the world card reflect unsaved changes even after the user
    // exits without saving or reverts to the saved version.
    world.name = req.body.name || world.name;
    if (req.body.data) {
      world.unsavedData = req.body.data;
      world.unsavedDataUpdatedAt = new Date();
    }
    world.description = textFieldFrom(req.body, world, "description");
    world.credits = textFieldFrom(req.body, world, "credits");
    // updatedAt stays the last save's time: the editor offers this draft
    // because it's newer than that.
  }

  // Editors loaded before published versions existed publish and unpublish by
  // sending `published` with a save, and expect saving a published game to
  // update it. Keep that working for them until they reload; this editor
  // never sends `published`.
  if (req.body.published === false && world.isPublished()) {
    world.publishedVersionId = null;
    world.published = false;
  } else if (req.body.published === true && action === "save" && world.data) {
    await publishVersion(world);
  }

  if (action === "save") {
    await AppDataSource.getRepository(World).save(world);
  } else {
    // Write just the columns this request changed. save() would write back
    // every column that differs from the row as it is now, so a save that
    // landed after we loaded the world would lose its data and updatedAt.
    const changed = DRAFT_COLUMNS.filter((column) => world[column] !== loaded[column]);
    if (changed.length) {
      await AppDataSource.getRepository(World).update(
        world.id,
        Object.fromEntries(changed.map((column) => [column, world[column]])),
      );
    }
  }

  res.json(
    Object.assign({}, world.serialize(), {
      data: world.data,
      unsavedData: world.unsavedData ?? null,
    }),
  );
});

/**
 * Publish the game as it's saved now, or update the published game to it.
 * Players keep this copy until the author publishes again.
 */
router.post("/worlds/:objectId/publish", userFromAuth, async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required." });
  }
  const world = await AppDataSource.getRepository(World).findOneBy({
    userId: req.user.id,
    id: Number(req.params.objectId),
  });
  if (!world) {
    return res.status(404).json({ message: "No world with that ID exists for that user." });
  }
  if (!world.data) {
    return res.status(400).json({ message: "Save your game before publishing it." });
  }
  world.name = req.body.name || world.name;
  world.description = textFieldFrom(req.body, world, "description");
  world.credits = textFieldFrom(req.body, world, "credits");
  if (typeof req.body.allowCopies === "boolean") {
    world.allowCopies = req.body.allowCopies;
  }

  await publishVersion(world);
  await AppDataSource.getRepository(World).save(world);
  res.json(world.serialize());
});

/**
 * Change the published game's title, description and credits, and whether
 * other players may copy it - what the author does from its play page. A
 * field the author has since changed in their working copy (a rename they
 * haven't published yet) keeps that change; one that still matches what's
 * published changes along with it, so the next publish doesn't undo the fix.
 * Changing whether players may copy it doesn't publish the game again.
 */
router.put("/worlds/:objectId/publish", userFromAuth, async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required." });
  }
  const world = await AppDataSource.getRepository(World).findOne({
    where: { userId: req.user.id, id: Number(req.params.objectId) },
    relations: ["publishedVersion"],
  });
  if (!world) {
    return res.status(404).json({ message: "No world with that ID exists for that user." });
  }
  const version = world.publishedVersion;
  if (!version) {
    return res.status(400).json({ message: "This game isn't published." });
  }
  const before = { name: version.name, description: version.description, credits: version.credits };
  version.name = req.body.name || version.name;
  version.description = textFieldFrom(req.body, version, "description");
  version.credits = textFieldFrom(req.body, version, "credits");
  await AppDataSource.getRepository(WorldVersion).update(version.id, {
    name: version.name,
    description: version.description,
    credits: version.credits,
  });
  if (world.name === before.name) world.name = version.name;
  if (world.description === before.description) world.description = version.description;
  if (world.credits === before.credits) world.credits = version.credits;
  if (typeof req.body.allowCopies === "boolean") {
    world.allowCopies = req.body.allowCopies;
  }
  await AppDataSource.getRepository(World).save(world);
  res.json(world.serialize(true));
});

/** Take the game off the Public Games page. Its published versions are kept. */
router.delete("/worlds/:objectId/publish", userFromAuth, async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required." });
  }
  const world = await AppDataSource.getRepository(World).findOneBy({
    userId: req.user.id,
    id: Number(req.params.objectId),
  });
  if (!world) {
    return res.status(404).json({ message: "No world with that ID exists for that user." });
  }
  world.publishedVersionId = null;
  world.published = false;
  await AppDataSource.getRepository(World).save(world);
  res.json(world.serialize());
});

router.delete("/worlds/:objectId", userFromAuth, async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: "Authentication required." });
  }
  const { objectId } = req.params;

  const world = await AppDataSource.getRepository(World).findOneBy({
    userId: req.user.id,
    id: Number(objectId),
  });
  if (!world) {
    res.status(404).json({ message: "No world with that ID exists for that user." });
    return;
  }
  await AppDataSource.getRepository(World).remove(world);
  res.json({ success: true });
});

export default router;
