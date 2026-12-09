import React from "react";
import { Actor, Character, SpriteLabel } from "../../../types";
import { VariableDisplay } from "./paint-model";

interface SpriteVariablesPanelProps {
  character: Character | null;
  actor: Actor | null;
  visibleVariables: Record<string, boolean>;
  spriteLabels: Record<string, SpriteLabel>;
  selectedSpriteLabelId: string | null;
  overlayInherited: boolean;
  onSetDisplay: (variableId: string, display: VariableDisplay) => void;
  onSelectLabel: (variableId: string | null) => void;
  onUpdateLabel: (variableId: string, changes: Partial<SpriteLabel>) => void;
}

const DISPLAY_OPTIONS: { value: VariableDisplay; label: string; title: string }[] = [
  { value: "off", label: "Off", title: "Don't show this variable" },
  { value: "above", label: "Above", title: "Show this variable above the sprite" },
  { value: "on", label: "On", title: "Paint this variable onto the sprite" },
];

const smallButtonStyle: React.CSSProperties = {
  flex: 1,
  padding: "1px 0",
  fontSize: 10,
  border: "1px solid #bbb",
  borderRadius: 3,
  cursor: "pointer",
};

const LABEL_COLORS = [
  "rgba(0,0,0,255)",
  "rgba(255,255,255,255)",
  "rgba(220,40,40,255)",
  "rgba(255,200,0,255)",
  "rgba(40,160,60,255)",
  "rgba(30,100,220,255)",
];

const SpriteVariablesPanel: React.FC<SpriteVariablesPanelProps> = ({
  character,
  actor,
  visibleVariables,
  spriteLabels,
  selectedSpriteLabelId,
  overlayInherited,
  onSetDisplay,
  onSelectLabel,
  onUpdateLabel,
}) => {
  if (!character) {
    return null;
  }

  const variables = character.variables || {};
  const variableKeys = Object.keys(variables);

  if (variableKeys.length === 0) {
    return (
      <div className="sprite-variables-panel" style={{ marginTop: 8 }}>
        <div style={{ fontSize: 12, color: "#666" }}>
          No variables defined for this sprite
        </div>
      </div>
    );
  }

  return (
    <div className="sprite-variables-panel" style={{ marginTop: 8 }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 8 }}>
        <h6 style={{ margin: 0, flex: 1 }}>Sprite Variables</h6>
      </div>
      {overlayInherited && (
        <div style={{ fontSize: 10, color: "#666", marginBottom: 4 }}>
          Same as the other appearances until you change it here.
        </div>
      )}

      <div style={{ maxHeight: 220, overflowY: "auto" }}>
        {variableKeys.map((variableId) => {
          const variable = variables[variableId];
          const value = actor?.variableValues?.[variableId] || variable.defaultValue || "";
          const label = spriteLabels[variableId];
          const display: VariableDisplay = label ? "on" : visibleVariables[variableId] ? "above" : "off";
          const selected = label && selectedSpriteLabelId === variableId;

          return (
            <div
              key={variableId}
              style={{
                marginBottom: 4,
                padding: "2px 4px",
                backgroundColor: display === "off" ? "#f5f5f5" : "#e3f2fd",
                border: selected ? "1px solid #2196f3" : "1px solid transparent",
                borderRadius: 3,
                fontSize: 11,
              }}
              onClick={() => label && onSelectLabel(variableId)}
            >
              <div style={{ display: "flex", alignItems: "center" }}>
                <span style={{ flex: 1, fontWeight: 500 }}>{variable.name}:</span>
                <span style={{ color: "#666", marginLeft: 4 }}>{value}</span>
              </div>
              <div style={{ display: "flex", gap: 2, marginTop: 2 }}>
                {DISPLAY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    title={option.title}
                    style={{
                      ...smallButtonStyle,
                      background: display === option.value ? "#2196f3" : "white",
                      color: display === option.value ? "white" : "#333",
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetDisplay(variableId, option.value);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {selected && (
                <div style={{ marginTop: 4 }}>
                  <div style={{ color: "#666", fontSize: 10 }}>Text color</div>
                  <div style={{ display: "flex", gap: 3, marginTop: 2 }}>
                    {LABEL_COLORS.map((c) => (
                      <button
                        key={c}
                        title="Text color"
                        style={{
                          flex: 1,
                          height: 14,
                          padding: 0,
                          borderRadius: 3,
                          cursor: "pointer",
                          background: c,
                          border: "1px solid #999",
                          outline: label.color === c ? "2px solid #2196f3" : "none",
                          outlineOffset: 1,
                        }}
                        onClick={() => onUpdateLabel(variableId, { color: c })}
                      />
                    ))}
                  </div>
                  <button
                    style={{
                      ...smallButtonStyle,
                      width: "100%",
                      marginTop: 4,
                      fontWeight: "bold",
                      background: label.bold ? "#2196f3" : "white",
                      color: label.bold ? "white" : "#333",
                    }}
                    onClick={() => onUpdateLabel(variableId, { bold: !label.bold })}
                  >
                    Bold
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SpriteVariablesPanel;
