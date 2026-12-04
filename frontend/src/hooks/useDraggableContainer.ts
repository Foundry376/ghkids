import { FocusEventHandler, useEffect, useRef, useState } from "react";
import { isTextInput } from "../editor/utils/utils";

/**
 * Returns props to spread on a container that is both `draggable` and contains
 * text inputs. While a text input inside the container is focused, `draggable`
 * is set to false so the browser's native drag doesn't interfere with cursor
 * positioning and text selection.
 *
 * Usage:
 * ```tsx
 * const { containerProps } = useDraggableContainer();
 * return <div {...containerProps} draggable={containerProps.draggable && myOtherCondition}>…</div>
 * ```
 */
export function useDraggableContainer() {
  const [textFocused, setTextFocused] = useState(false);
  const focusedInput = useRef<Element | null>(null);

  // The browser doesn't fire blur when the focused input is removed from the
  // page - for example a variable's value box turning into plain text when
  // the record tool is picked. Without this check the container would stay
  // undraggable until it was remounted. It runs after every render because
  // any render can be the one that removed the input; it only sets state
  // while textFocused is true, so it can't loop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (textFocused && !isStillFocused(focusedInput.current, document.activeElement)) {
      focusedInput.current = null;
      setTextFocused(false);
    }
  });

  const onFocus: FocusEventHandler = (e) => {
    if (isTextInput(e.target)) {
      focusedInput.current = e.target;
      setTextFocused(true);
    }
  };

  const onBlur: FocusEventHandler = (e) => {
    if (isTextInput(e.target)) {
      focusedInput.current = null;
      setTextFocused(false);
    }
  };

  return {
    textFocused,
    containerProps: {
      draggable: !textFocused,
      onFocus,
      onBlur,
    },
  };
}

export function isStillFocused(
  el: Pick<Element, "isConnected"> | null,
  activeElement: Pick<Element, "isConnected"> | null,
) {
  return !!el && el.isConnected && el === activeElement;
}
