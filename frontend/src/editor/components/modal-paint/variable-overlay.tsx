import React from "react";
import { Actor, Character } from "../../../types";
import { estimateVariableLabelWidth, variableLabelAlign } from "./variable-label-layout";

interface VariableOverlayProps {
  character: Character | null;
  actor: Actor | null;
  showVariables: boolean;
  visibleVariables: Record<string, boolean>;
  pixelSize: number;
  imageData: Pick<ImageData, "width" | "height"> | null;
  stageContext?: boolean;
  /** On the stage: the sprite's left edge and the stage's width (in stage pixels), so
   * labels can stay inside the stage, and whether to draw them over the sprite instead
   * of above it (when there's no room above). */
  stagePlacement?: { spriteLeft: number; stageWidth: number; inside: boolean };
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
  stagePlacement,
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
    const { spriteLeft, stageWidth, inside } = stagePlacement || {
      spriteLeft: 0,
      stageWidth: imageData.width,
      inside: false,
    };
    const spriteCenterX = spriteLeft + imageData.width / 2;
    return (
      // Spans the stage's width, so each label can be centered over the sprite
      // or pushed against the stage edge it would otherwise run past.
      <div
        style={{
          position: "absolute",
          left: -spriteLeft,
          width: stageWidth,
          // stack above the sprite, or over its top when there's no room above
          top: inside ? 0 : -visibleVariableKeys.length * STAGE_VARIABLE_LABEL_HEIGHT,
          pointerEvents: "none",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
        }}
      >
        {visibleVariableKeys.map((variableId) => {
          const variable = variables[variableId];
          const displayValue = actor?.variableValues?.[variableId] || variable.defaultValue || "";
          const text = `${variable.name}: ${displayValue}`;
          const align = variableLabelAlign(
            estimateVariableLabelWidth(text),
            spriteCenterX,
            stageWidth,
          );
          return (
            <div
              key={variableId}
              style={{
                alignSelf: align === "right" ? "flex-end" : "flex-start",
                marginLeft: align === "center" ? spriteCenterX : undefined,
                transform: align === "center" ? "translateX(-50%)" : undefined,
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
              {text}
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
