import { useContext, useState } from "react";
import { useEditorSelector } from "../../../../hooks/redux";
import {
  Actor,
  ActorTransform,
  Character,
  Characters,
  RuleValue,
  WorldMinimal,
} from "../../../../types";
import { getCurrentStageForWorld } from "../../../utils/selectors";
import { ruleValueFromDragPayload, ruleValueTargetExists } from "../../../utils/stage-helpers";
import { TransformLabels } from "../../inspector/transform-images";
import Sprite from "../../sprites/sprite";
import { actorLabel, RuleActorsContext } from "./rule-actors";

/** A rule value that points at a variable rather than holding a literal. */
export type VariableRuleValue = Exclude<RuleValue, { constant: string }>;

export const ActorBlock = ({
  character,
  actor,
  showStagePosition = false,
}: {
  character: Character;
  actor: Actor;
  /** For an actor on the stage rather than in a rule: label it with its square. */
  showStagePosition?: boolean;
}) => {
  const ruleActors = useContext(RuleActorsContext);
  return (
    <code>
      <Sprite
        spritesheet={character.spritesheet}
        appearance={actor.appearance}
        transform={actor.transform}
        fit
      />
      {showStagePosition
        ? `${character.name} (${actor.position.x},${actor.position.y})`
        : actorLabel(character, actor, ruleActors)}
    </code>
  );
};

export const AppearanceBlock = ({
  character,
  appearanceId,
  transform,
}: {
  character: Character;
  appearanceId: string;
  transform?: ActorTransform;
}) => {
  const name = character.spritesheet.appearanceNames[appearanceId] || "";
  return (
    <code>
      <Sprite
        spritesheet={character.spritesheet}
        appearance={appearanceId}
        transform={transform}
        fit
      />
      {name.trim()}
    </code>
  );
};

export const TransformBlock = ({
  character,
  appearanceId,
  transform,
}: {
  character?: Character;
  transform?: ActorTransform;
  appearanceId?: string;
}) => {
  return (
    <code>
      {appearanceId && character && (
        <Sprite
          spritesheet={character.spritesheet}
          appearance={appearanceId}
          transform={transform}
          fit
        />
      )}
      {TransformLabels[transform || "0"]}
    </code>
  );
};

const GLOBAL_ICONS: { [id: string]: string } = {
  click: new URL("../../../img/icon_event_click.png", import.meta.url).href,
  keypress: new URL("../../../img/icon_event_key.png", import.meta.url).href,
  selectedStageId: new URL("../../../img/sidebar_choose_background.png", import.meta.url).href,
};

const EmojiIcon = ({ children }: { children: string }) => (
  <span style={{ fontSize: "20px", lineHeight: "24px", marginRight: 6, verticalAlign: "middle" }}>
    {children}
  </span>
);

const GlobalBlock = ({ globalId, name }: { globalId: string; name?: string }) => {
  return (
    <code>
      {GLOBAL_ICONS[globalId] ? (
        <img
          style={{ width: 40, height: 40, zoom: 0.6, verticalAlign: "middle", marginRight: 8 }}
          src={GLOBAL_ICONS[globalId]}
        />
      ) : (
        <EmojiIcon>🌐</EmojiIcon>
      )}
      {(name ?? globalId).trim()}
    </code>
  );
};

const StageVariableBlock = ({
  stageVariableId,
  name,
}: {
  stageVariableId: string;
  name?: string;
}) => {
  return (
    <code>
      <EmojiIcon>📍</EmojiIcon>
      {(name ?? stageVariableId).trim()}
    </code>
  );
};

const ActorVariableBlock = ({
  character,
  actor,
  variableId,
}: {
  character: Character;
  actor: Actor;
  variableId: string;
}) => {
  const getVariableLabel = () => {
    if (variableId === "transform") return "direction";
    if (variableId === "appearance") return "appearance";
    if (variableId === "x") return "Horizontal";
    if (variableId === "y") return "Vertical";
    return <code>{((variableId && character.variables[variableId]?.name) || "").trim()}</code>;
  };

  return (
    <div>
      <ActorBlock character={character} actor={actor} />
      {getVariableLabel()}
    </div>
  );
};

/**
 * Renders a reference to a variable - an actor's variable, a global or a level
 * variable - with the icon that identifies which of the three it is. Passing
 * `onChange` turns it into a drop target so the reference can be swapped for
 * another variable dragged out of the inspector.
 */
export const VariableBlock = ({
  value,
  world,
  actors,
  characters,
  onChange,
}: {
  value: VariableRuleValue;
  world: WorldMinimal;
  actors: { [actorId: string]: Actor };
  characters: Characters;
  onChange?: (value: VariableRuleValue) => void;
}) => {
  const [dropping, setDropping] = useState(false);

  const inner = () => {
    if ("globalId" in value) {
      return <GlobalBlock globalId={value.globalId} name={world.globals[value.globalId]?.name} />;
    }
    if ("stageVariableId" in value) {
      return (
        <StageVariableBlock
          stageVariableId={value.stageVariableId}
          name={world.stageVariables?.[value.stageVariableId]?.name}
        />
      );
    }
    const actor = actors[value.actorId];
    const character = actor && characters[actor.characterId];
    if (!actor || !character) {
      return <span />;
    }
    return <ActorVariableBlock character={character} actor={actor} variableId={value.variableId} />;
  };

  if (!onChange) {
    return inner();
  }

  const onDrop = (e: React.DragEvent) => {
    setDropping(false);
    if (!e.dataTransfer.types.includes("variable")) {
      return;
    }
    // The drop was meant for this row, so don't let it fall through to the
    // panel, which would add a new action instead.
    e.stopPropagation();
    const dropped = ruleValueFromDragPayload(e.dataTransfer.getData("variable"));
    // A variable that isn't in this picture (a character's defaults, an actor
    // the rule has removed or creates later) would leave the row pointing at
    // nothing.
    if (dropped && ruleValueTargetExists(dropped, world, actors)) {
      onChange(dropped);
    }
  };

  return (
    <div
      className={`variable-block dropping-${dropping}`}
      title="Drop a variable here to change which variable this action modifies."
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("variable")) {
          setDropping(true);
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={onDrop}
    >
      {inner()}
    </div>
  );
};

export const ConnectedActorBlock = ({
  actorId,
  recordingWorld,
}: {
  actorId: string;
  recordingWorld?: WorldMinimal;
}) => {
  const world = useEditorSelector((state) => state.world);
  const characters = useEditorSelector((state) => state.characters);
  const actor = getCurrentStageForWorld(recordingWorld || world)?.actors[actorId];
  const character = actor && characters[actor.characterId];
  if (actor && character) {
    return <ActorBlock actor={actor} character={character} showStagePosition />;
  }
  // The actor is on another level (eg: Camera Follow still holds the player
  // from the level before), or gone. Its id means nothing to a kid.
  const elsewhere = Object.values((recordingWorld || world).stages).find((s) => s.actors[actorId]);
  const otherActor = elsewhere?.actors[actorId];
  const otherCharacter = otherActor && characters[otherActor.characterId];
  if (elsewhere && otherActor && otherCharacter) {
    const label = `${otherCharacter.name} on ${elsewhere.name}`;
    return (
      <code className="actor-elsewhere" title={label}>
        <Sprite
          spritesheet={otherCharacter.spritesheet}
          appearance={otherActor.appearance}
          transform={otherActor.transform}
          fit
        />
        {label}
      </code>
    );
  }
  return <span className="actor-elsewhere">Not on this level</span>;
};
