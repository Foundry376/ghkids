import { useEffect, useState } from "react";

import { onStageBackgroundImageLoaded } from "../editor/utils/stage-helpers";

/**
 * Re-render the calling component whenever a level background image finishes
 * loading, so level thumbnails drawn with getStageScreenshot pick it up.
 */
export function useStageBackgroundImages() {
  const [, setLoadCount] = useState(0);
  useEffect(() => onStageBackgroundImageLoaded(() => setLoadCount((n) => n + 1)), []);
}
