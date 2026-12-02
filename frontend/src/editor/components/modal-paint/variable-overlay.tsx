import React from "react";
import { Actor, Character } from "../../../types";

interface VariableOverlayProps {
  character: Character | null;
  actor: Actor | null;
  showVariables: boolean;
  visibleVariables: Record<string, boolean>;
  pixelSize: number;
  imageData: Pick<ImageData, "width" | "height"> | null;
  stageContext?: boolean;
  /** On the stage: which side of the sprite to line the labels up with, and whether
   * to draw them over the sprite instead of above it (when there's no room above). */
  stagePlacement?: { align: "left" | "center" | "right"; inside: boolean };
}

/** Height of one on-stage variable label, including the gap below it. */
export const STAGE_VARIABLE_LABEL_HEIGHT = 20;

const VariableOverlay: React.FC<VariableOverlayProps> = ({
  character,
  actor,
  visibleVariables,
  pixelSize,
  imageData,
  stageContext,
  stagePlacement = { align: "center", inside: false },
}) => {
  if (!character || !imageData) {
    return null;
  }

  const variables = character.variables || {};
  const variableKeys = Object.keys(variables);
  const visibleVariableKeys = variableKeys.filter((key) => visibleVariables[key]);

  if (visibleVariableKeys.length === 0) {
    return null;
  }

  // If in stage context, render smaller and above the sprite
  if (stageContext) {
    return (
      <div
        style={{
          position: "absolute",
          left: { left: 0, center: "50%", right: undefined }[stagePlacement.align],
          right: stagePlacement.align === "right" ? 0 : undefined,
          // stack above the sprite, or over its top when there's no room above
          top: stagePlacement.inside
            ? 0
            : -visibleVariableKeys.length * STAGE_VARIABLE_LABEL_HEIGHT,
          transform: stagePlacement.align === "center" ? "translateX(-50%)" : undefined,
          pointerEvents: "none",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: { left: "flex-start", center: "center", right: "flex-end" }[
            stagePlacement.align
          ],
        }}
      >
        {visibleVariableKeys.map((variableId) => {
          const variable = variables[variableId];
          const displayValue = actor?.variableValues?.[variableId] || variable.defaultValue || "";
          return (
            <div
              key={variableId}
              style={{
                marginBottom: 2,
                backgroundColor: "rgba(0, 0, 0, 0.7)",
                color: "white",
                padding: "1px 4px",
                borderRadius: 2,
                fontSize: 11,
                lineHeight: "14px",
                fontFamily: "monospace",
                whiteSpace: "nowrap",
                border: "1px solid rgba(255, 255, 255, 0.15)",
                boxShadow: "0 1px 2px rgba(0,0,0,0.15)",
              }}
            >
              {variable.name}: {displayValue}
            </div>
          );
        })}
      </div>
    );
  }

  // Default (paint modal etc)
  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        pointerEvents: "none",
        zIndex: 10,
        width: imageData.width * pixelSize,
        height: imageData.height * pixelSize,
      }}
    >
      {visibleVariableKeys.map((variableId, index) => {
        const variable = variables[variableId];
        const displayValue = actor?.variableValues?.[variableId] || variable.defaultValue || "";
        const x = 10 + (index % 2) * 120;
        const y = 15 + Math.floor(index / 2) * 20;
        return (
          <div
            key={variableId}
            style={{
              position: "absolute",
              left: x,
              top: y,
              backgroundColor: "rgba(0, 0, 0, 0.7)",
              color: "white",
              padding: "2px 6px",
              borderRadius: 3,
              fontSize: 10,
              fontFamily: "monospace",
              whiteSpace: "nowrap",
              border: "1px solid rgba(255, 255, 255, 0.2)",
            }}
          >
            {variable.name}: {displayValue}
          </div>
        );
      })}
    </div>
  );
};

export default VariableOverlay;
