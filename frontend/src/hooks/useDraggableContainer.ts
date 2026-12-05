import { PointerEventHandler, useLayoutEffect, useState } from "react";
import { isTextInput } from "../editor/utils/utils";

/**
 * Returns props to spread on a container that is both `draggable` and contains
 * text inputs. While a press that started in a text input inside the container
 * is held down, `draggable` is false, so the browser selects text and places
 * the cursor instead of dragging the whole container.
 *
 * This follows the press rather than focus. When a focused input is removed or
 * replaced (the variable boxes re-render when a recording starts), React never
 * sees a blur: Chrome fires it while React is updating the page, when React
 * ignores events, and other browsers may not fire one at all. A focus flag
 * stayed set and left the container undraggable.
 *
 * Usage:
 * ```tsx
 * const { containerProps } = useDraggableContainer();
 * return <div {...containerProps} draggable={containerProps.draggable && myOtherCondition}>…</div>
 * ```
 */
export function useDraggableContainer() {
  const [pressInText, setPressInText] = useState(false);

  // Capture phase, so a child that stops propagation can't skip it. React
  // applies the change before the browser acts on the press, which matters in
  // Firefox: it decides on mousedown whether to start a text selection.
  const onPointerDownCapture: PointerEventHandler = (e) => {
    setPressInText(isTextInput(e.target));
  };

  // The press can end anywhere, e.g. after drag-selecting past the box's edge.
  // A layout effect, so the listeners are in place before the press ends.
  useLayoutEffect(() => {
    if (!pressInText) return;
    const onPressEnd = () => setPressInText(false);
    window.addEventListener("pointerup", onPressEnd);
    window.addEventListener("pointercancel", onPressEnd);
    return () => {
      window.removeEventListener("pointerup", onPressEnd);
      window.removeEventListener("pointercancel", onPressEnd);
    };
  }, [pressInText]);

  return {
    containerProps: {
      draggable: !pressInText,
      onPointerDownCapture,
    },
  };
}
