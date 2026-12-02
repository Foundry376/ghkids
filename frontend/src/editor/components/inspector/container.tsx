import { Nav, NavItem, NavLink } from "reactstrap";
import classNames from "classnames";
import { useEffect, useRef, useState } from "react";

import { ContainerPaneRules } from "./container-pane-rules";
import { ContainerPaneVariables } from "./container-pane-variables";

import { useEditorSelector } from "../../../hooks/redux";
import { getSelectedActors, getSelectedActorsWorld } from "../../utils/selectors";
import { InspectorContext } from "./inspector-context";

export const InspectorContainer = () => {
  const state = useEditorSelector((state) => state);
  const { ui, recording, characters } = state;

  const isRecording = !!recording.characterId;
  const [activeTab, setActiveTab] = useState<"rules" | "variables">(
    isRecording ? "variables" : "rules",
  );
  const ruleScrollPositions = useRef<Record<string, number>>({});

  // find the focused actor(s)
  const focusedWorld = getSelectedActorsWorld(state);
  const focusedActors = getSelectedActors(state);
  const focusedActor = focusedActors[0] ?? null;
  const focusedCharacter = characters[ui.selectedCharacterId!] ?? null;

  // When you enter and exit recording mode, switch to the relevant tab
  useEffect(() => {
    setActiveTab(isRecording ? "variables" : "rules");
  }, [isRecording]);

  const isReadonly = isRecording && focusedWorld.id === recording.beforeWorld.id;

  return (
    <InspectorContext.Provider
      value={{
        world: focusedWorld,
        characters: characters,
        evaluatedRuleDetailsForActor:
          focusedActor && focusedWorld.evaluatedRuleDetails
            ? focusedWorld.evaluatedRuleDetails[focusedActor.id]
            : {},
      }}
    >
      <div className={`panel inspector-panel-container tool-supported`}>
        <Nav tabs className="inspector-top-tabs">
          <NavItem>
            <NavLink
              className={classNames({ active: activeTab === "rules" })}
              onClick={() => setActiveTab("rules")}
            >
              Rules
            </NavLink>
          </NavItem>
          <NavItem>
            <NavLink
              className={classNames({ active: activeTab === "variables" })}
              onClick={() => setActiveTab("variables")}
            >
              Variables
            </NavLink>
          </NavItem>
        </Nav>
        {activeTab === "rules" ? (
          <ContainerPaneRules
            character={focusedCharacter}
            actor={focusedActor}
            scrollPositions={ruleScrollPositions}
          />
        ) : (
          <ContainerPaneVariables
            world={focusedWorld}
            character={focusedCharacter!}
            actor={focusedActor}
            actors={focusedActors}
            readonly={isReadonly}
          />
        )}
      </div>
    </InspectorContext.Provider>
  );
};
