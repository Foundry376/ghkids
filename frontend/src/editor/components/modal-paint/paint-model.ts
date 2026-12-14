import { makeRequest } from "../../../helpers/api";
import { Character, SpriteLabel } from "../../../types";
import { moveSpriteLabels, variableOverlayForAppearance } from "../../utils/character-helpers";
import CreatePixelImageData from "./create-pixel-image-data";
import {
  getBlobFromImageData,
  getDataURLFromImageData,
  getFilledSquares,
  getFlattenedImageData,
  getImageDataFromDataURL,
  getImageDataWithNewFrame,
  Point,
} from "./helpers";
import { ColorOptions } from "./pixel-color-picker";
import { removeEdgeBackground } from "./remove-background";
import { getSaveFrame } from "./save-frame";
import * as Tools from "./tools";
import { PixelImageData, PixelInteraction } from "./types";

const MAX_UNDO_STEPS = 30;

const TOOLS_LIST: Tools.PixelTool[] = [
  new Tools.PixelPenTool(),
  new Tools.PixelLineTool(),
  new Tools.PixelEraserTool(),
  new Tools.PixelFillRectTool(),
  new Tools.PixelFillEllipseTool(),
  new Tools.PixelPaintbucketTool(),
  new Tools.PixelRectSelectionTool(),
  new Tools.PixelMagicSelectionTool(),
  new Tools.EyedropperTool(),
];

export { TOOLS_LIST };

const DEFAULT_TOOL = TOOLS_LIST.find((t) => t.name === "pen") ?? TOOLS_LIST[0];

export interface PaintCheckpoint {
  imageData: PixelImageData | null;
  selectionImageData: PixelImageData | null;
  selectionOffset: Point;
  // Resizing the canvas moves these along with the image.
  anchorSquare: Point;
  openedImageOrigin: Point;
  showVariables: boolean;
  visibleVariables: Record<string, boolean>;
  spriteLabels: Record<string, SpriteLabel>;
  overlayInherited: boolean;
}

export interface PaintState {
  color: string;
  tool: Tools.PixelTool;
  toolSize: number;
  pixelSize: number;
  anchorSquare: Point;
  /** Where the top-left square of the opened image sits on the canvas. */
  openedImageOrigin: Point;
  imageData: PixelImageData | null;
  selectionImageData: PixelImageData | null;
  selectionOffset: Point;
  undoStack: PaintCheckpoint[];
  redoStack: PaintCheckpoint[];
  interaction: PixelInteraction;
  interactionPixels: Record<string, boolean> | null;
  showVariables: boolean;
  visibleVariables: Record<string, boolean>;
  spriteLabels: Record<string, SpriteLabel>;
  selectedSpriteLabelId: string | null;
  /** The labels are another appearance's, and haven't been changed for this one. */
  overlayInherited: boolean;
  dropdownOpen: boolean;
  spriteName: string;
  aiPrompt: string;
}

export type VariableDisplay = "off" | "above" | "on";

const INITIAL_STATE: PaintState = {
  color: ColorOptions[3],
  tool: DEFAULT_TOOL,
  toolSize: 1,
  pixelSize: 11,
  anchorSquare: { x: 0, y: 0 },
  openedImageOrigin: { x: 0, y: 0 },
  imageData: null,
  selectionImageData: null,
  selectionOffset: { x: 0, y: 0 },
  undoStack: [],
  redoStack: [],
  interaction: { s: null, e: null, points: [] },
  interactionPixels: null,
  showVariables: false,
  visibleVariables: {},
  spriteLabels: {},
  selectedSpriteLabelId: null,
  overlayInherited: false,
  dropdownOpen: false,
  spriteName: "",
  aiPrompt: "",
};

function pixelSizeToFit(imageData: ImageData): number {
  return Math.max(
    1,
    Math.min(Math.floor(455 / imageData.width), Math.floor(455 / imageData.height)),
  );
}

type Listener = () => void;

/**
 * PaintModel encapsulates all business logic for the paint editor.
 * The React component subscribes to changes and renders based on getState().
 */
export class PaintModel {
  private state: PaintState;
  private listeners: Set<Listener> = new Set();

  constructor() {
    this.state = { ...INITIAL_STATE };
  }

  // --- State Access ---

  getState(): PaintState {
    return this.state;
  }

  // --- Subscription ---

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  private setState(changes: Partial<PaintState>): void {
    this.state = { ...this.state, ...changes };
    this.emit();
  }

  private getCheckpoint(): PaintCheckpoint {
    return {
      imageData: this.state.imageData,
      selectionImageData: this.state.selectionImageData,
      selectionOffset: this.state.selectionOffset,
      anchorSquare: this.state.anchorSquare,
      openedImageOrigin: this.state.openedImageOrigin,
      showVariables: this.state.showVariables,
      visibleVariables: this.state.visibleVariables,
      spriteLabels: this.state.spriteLabels,
      overlayInherited: this.state.overlayInherited,
    };
  }

  private setStateWithCheckpoint(changes: Partial<PaintState>): void {
    const checkpoint = this.getCheckpoint();
    this.state = {
      ...this.state,
      ...changes,
      redoStack: [],
      undoStack: this.state.undoStack
        .slice(Math.max(0, this.state.undoStack.length - MAX_UNDO_STEPS))
        .concat([checkpoint]),
    };
    this.emit();
  }

  // --- Initialization ---

  loadFromCharacter(character: Character, appearanceId: string): void {
    const { appearances, appearanceInfo } = character.spritesheet;
    const anchorSquare = appearanceInfo?.[appearanceId]?.anchor || { x: 0, y: 0 };
    const frameDataURL = appearances[appearanceId]?.[0];

    if (!frameDataURL) return;

    const { overlay, inherited } = variableOverlayForAppearance(character.spritesheet, appearanceId);
    const variableOverlay = overlay || { showVariables: false, visibleVariables: {} };

    // Blank appearances used to be saved with a negative size and a huge empty
    // image. Open those as a single empty square so they can be drawn on again.
    const info = appearanceInfo?.[appearanceId];
    const savedBlankByMistake = !!info && (info.width < 1 || info.height < 1);

    getImageDataFromDataURL(frameDataURL, {}, (loadedImageData) => {
      const imageData = savedBlankByMistake
        ? getImageDataWithNewFrame(loadedImageData, {
            width: 40,
            height: 40,
            offsetX: 0,
            offsetY: 0,
          })!
        : loadedImageData;
      CreatePixelImageData.call(imageData as PixelImageData);
      this.state = {
        ...INITIAL_STATE,
        imageData: imageData as PixelImageData,
        anchorSquare,
        pixelSize: pixelSizeToFit(imageData),
        showVariables: variableOverlay.showVariables,
        visibleVariables: variableOverlay.visibleVariables,
        spriteLabels: moveSpriteLabels(
          variableOverlay.spriteLabels || {},
          0,
          0,
          imageData.width,
          imageData.height,
        ),
        overlayInherited: inherited,
      };
      this.emit();
    });
  }

  reset(): void {
    this.state = { ...INITIAL_STATE };
    this.emit();
  }

  // --- Mouse Events ---

  mousedown(pixel: Point, event: MouseEvent | React.MouseEvent): void {
    const { tool } = this.state;
    if (tool) {
      this.setStateWithCheckpoint(tool.mousedown(pixel, this.state, event));
    }
  }

  mousemove(pixel: Point): void {
    const { tool } = this.state;
    if (tool) {
      this.setState(tool.mousemove(pixel, this.state));
    }
  }

  mouseup(pixel: Point): void {
    const { tool } = this.state;
    if (tool) {
      const movedState = { ...this.state, ...tool.mousemove(pixel, this.state) };
      this.setState(tool.mouseup(movedState) as Partial<PaintState>);
    }
  }

  // --- Undo/Redo ---

  undo(): void {
    const undoStack = [...this.state.undoStack];
    const changes = undoStack.pop();
    if (!changes) return;

    const redoStack = [...this.state.redoStack, this.getCheckpoint()];
    this.state = { ...this.state, ...changes, redoStack, undoStack };
    this.emit();
  }

  redo(): void {
    const redoStack = [...this.state.redoStack];
    const changes = redoStack.pop();
    if (!changes) return;

    const undoStack = [...this.state.undoStack, this.getCheckpoint()];
    this.state = { ...this.state, ...changes, redoStack, undoStack };
    this.emit();
  }

  // --- Clipboard ---

  async copy(): Promise<void> {
    if (this.state.imageData === null) return;

    const imageDataToCopy = this.state.selectionImageData ?? this.state.imageData;
    const offsetToCopy = this.state.selectionImageData ? this.state.selectionOffset : { x: 0, y: 0 };

    const data: Record<string, Blob | string> = {
      "text/plain": JSON.stringify(offsetToCopy),
    };

    const blob = await getBlobFromImageData(imageDataToCopy);
    if (blob) {
      data["image/png"] = blob;
    }

    try {
      const clipboardItem = new ClipboardItem(data as Record<string, Blob>);
      await navigator.clipboard.write([clipboardItem]);
    } catch (err) {
      console.error(err);
    }
  }

  cut(): void {
    if (this.state.imageData === null) return;
    this.copy();
    this.setStateWithCheckpoint({ selectionImageData: null });
  }

  async paste(): Promise<void> {
    if (this.state.imageData === null) return;

    let items: ClipboardItems;
    try {
      items = await navigator.clipboard.read();
    } catch {
      alert(
        `Codako doesn't have permission to view your clipboard. ` +
          `Please grant permission in your browser and try again!`,
      );
      return;
    }

    const imageItem = items.find((i) => i.types.some((t) => t.includes("image")));
    const offsetItem = items.find((d) => d.types.includes("text/plain"));

    let offset: Point | null = null;
    try {
      if (offsetItem) {
        const blob = await offsetItem.getType("text/plain");
        const text = await blob.text();
        offset = JSON.parse(text);
      }
    } catch {
      // not our data
    }

    let image: Blob | null = null;
    if (imageItem) {
      image = await imageItem.getType("image/png");
    }

    if (image) {
      this.applyExternalDataURL(URL.createObjectURL(image), offset);
    }
  }

  // --- Tools ---

  chooseTool(tool: Tools.PixelTool): void {
    this.setState({
      tool,
      selectedSpriteLabelId: null,
      imageData: getFlattenedImageData(this.state),
      selectionImageData: null,
    });
  }

  setColor(color: string): void {
    this.setState({ color });
  }

  setToolSize(toolSize: number): void {
    this.setState({ toolSize });
  }

  setPixelSize(pixelSize: number): void {
    this.setState({ pixelSize });
  }

  // --- Selection Operations ---

  clearAll(): void {
    if (!this.state.imageData) return;
    const empty = this.state.imageData.clone();
    empty.clearPixelsInRect(0, 0, empty.width, empty.height);
    this.setStateWithCheckpoint({
      spriteName: "",
      aiPrompt: "",
      imageData: empty,
      selectionOffset: { x: 0, y: 0 },
      selectionImageData: null,
    });
  }

  selectAll(): void {
    if (!this.state.imageData) return;
    const empty = this.state.imageData.clone();
    empty.clearPixelsInRect(0, 0, empty.width, empty.height);
    this.setStateWithCheckpoint({
      imageData: empty,
      selectionOffset: { x: 0, y: 0 },
      selectionImageData: getFlattenedImageData(this.state),
      tool: TOOLS_LIST.find((t) => t.name === "select"),
    });
  }

  clearSelection(): void {
    this.setStateWithCheckpoint({ selectionImageData: null });
  }

  deleteSelection(): void {
    this.setStateWithCheckpoint({
      selectionImageData: null,
      interactionPixels: null,
      interaction: { s: null, e: null, points: [] },
    });
  }

  flattenSelection(): void {
    this.setStateWithCheckpoint({
      imageData: getFlattenedImageData(this.state),
      selectionImageData: null,
    });
  }

  moveSelection(dx: number, dy: number): void {
    this.setStateWithCheckpoint({
      selectionOffset: {
        x: this.state.selectionOffset.x + dx,
        y: this.state.selectionOffset.y + dy,
      },
    });
  }

  // --- Coordinate Transforms ---

  applyCoordinateTransform(coordTransformCallback: (p: Point) => Point): void {
    const key = this.state.selectionImageData ? "selectionImageData" : "imageData";
    const source = this.state[key];
    if (!source) return;

    const clone = source.clone();
    for (let x = 0; x < clone.width; x++) {
      for (let y = 0; y < clone.height; y++) {
        const { x: nx, y: ny } = coordTransformCallback({ x, y });
        clone.fillPixelRGBA(x, y, ...source.getPixel(nx, ny));
      }
    }
    this.setStateWithCheckpoint({ [key]: clone });
  }

  flipHorizontally(): void {
    const width = this.state.selectionImageData?.width ?? this.state.imageData?.width ?? 0;
    this.applyCoordinateTransform(({ x, y }) => ({ x: width - 1 - x, y }));
  }

  flipVertically(): void {
    const height = this.state.selectionImageData?.height ?? this.state.imageData?.height ?? 0;
    this.applyCoordinateTransform(({ x, y }) => ({ x, y: height - 1 - y }));
  }

  rotate90(): void {
    const width = this.state.selectionImageData?.width ?? this.state.imageData?.width ?? 0;
    this.applyCoordinateTransform(({ x, y }) => ({ x: y, y: width - 1 - x }));
  }

  rotateNeg90(): void {
    const height = this.state.selectionImageData?.height ?? this.state.imageData?.height ?? 0;
    this.applyCoordinateTransform(({ x, y }) => ({ x: height - 1 - y, y: x }));
  }

  // --- Anchor Square ---

  chooseAnchorSquare(): void {
    this.chooseTool(new Tools.ChooseAnchorSquareTool(this.state.tool));
  }

  // --- Canvas Size ---

  updateCanvasSize(dSquaresX: number, dSquaresY: number, offsetX: number, offsetY: number): void {
    if (!this.state.imageData) return;

    // Flatten selection into the canvas before resizing
    const flattenedImageData = getFlattenedImageData(this.state) || this.state.imageData;

    const newImageData = getImageDataWithNewFrame(flattenedImageData, {
      width: flattenedImageData.width + 40 * dSquaresX,
      height: flattenedImageData.height + 40 * dSquaresY,
      offsetX: 40 * offsetX,
      offsetY: 40 * offsetY,
    });
    if (!newImageData) return;

    CreatePixelImageData.call(newImageData as PixelImageData);
    this.setStateWithCheckpoint({
      pixelSize: pixelSizeToFit(newImageData),
      anchorSquare: {
        x: this.state.anchorSquare.x + offsetX,
        y: this.state.anchorSquare.y + offsetY,
      },
      openedImageOrigin: {
        x: this.state.openedImageOrigin.x + offsetX,
        y: this.state.openedImageOrigin.y + offsetY,
      },
      spriteLabels: moveSpriteLabels(
        this.state.spriteLabels,
        40 * offsetX,
        40 * offsetY,
        newImageData.width,
        newImageData.height,
      ),
      imageData: newImageData as PixelImageData,
      selectionImageData: null,
      selectionOffset: { x: 0, y: 0 },
      interaction: { s: null, e: null, points: [] },
      interactionPixels: null,
    });
  }

  shrinkCanvas(dSquaresX: number, dSquaresY: number, offsetX: number, offsetY: number): void {
    if (!this.state.imageData) return;

    const newWidth = this.state.imageData.width + 40 * dSquaresX;
    const newHeight = this.state.imageData.height + 40 * dSquaresY;

    if (newWidth < 40 || newHeight < 40) return;

    this.updateCanvasSize(dSquaresX, dSquaresY, offsetX, offsetY);
  }

  // --- External Image ---

  applyExternalDataURL(dataURL: string, offset?: Point | null, options?: { fill?: boolean }): void {
    const { imageData } = this.state;
    if (!imageData) return;

    getImageDataFromDataURL(
      dataURL,
      {
        maxWidth: imageData.width,
        maxHeight: imageData.height,
        fill: options?.fill,
      },
      (nextSelectionImageData) => {
        CreatePixelImageData.call(nextSelectionImageData as PixelImageData);
        this.setStateWithCheckpoint({
          imageData: getFlattenedImageData(this.state),
          selectionOffset: offset || { x: 0, y: 0 },
          selectionImageData: nextSelectionImageData as PixelImageData,
          tool: TOOLS_LIST.find((t) => t.name === "select"),
        });
      },
    );
  }

  // --- File Operations ---

  handleFileSelect(file: File): void {
    const reader = new FileReader();
    reader.addEventListener(
      "load",
      () => {
        this.applyExternalDataURL(reader.result as string);
      },
      false,
    );
    reader.readAsDataURL(file);
  }

  downloadImage(characterName: string, appearanceId: string): void {
    const { imageData } = this.state;
    if (!imageData) return;

    const canvas = document.createElement("canvas");
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const ctx = canvas.getContext("2d")!;
    ctx.putImageData(imageData, 0, 0);

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${characterName}_${appearanceId}.png`;
    link.click();
  }

  // --- Variable Overlay ---

  setVariableDisplay(variableId: string, display: VariableDisplay): void {
    const { imageData } = this.state;
    const visibleVariables = { ...this.state.visibleVariables, [variableId]: display === "above" };
    const spriteLabels = { ...this.state.spriteLabels };
    if (display === "on" && !spriteLabels[variableId] && imageData) {
      // Start across the middle of the drawing.
      const width = Math.round(imageData.width / 2);
      const height = Math.max(8, Math.round(imageData.height / 4));
      spriteLabels[variableId] = {
        rect: {
          x: Math.round((imageData.width - width) / 2),
          y: Math.round((imageData.height - height) / 2),
          width,
          height,
        },
        color: "rgba(0,0,0,255)",
        bold: true,
      };
    } else if (display !== "on") {
      delete spriteLabels[variableId];
    }

    this.setStateWithCheckpoint({
      visibleVariables,
      showVariables: Object.values(visibleVariables).some(Boolean),
      spriteLabels,
      selectedSpriteLabelId: display === "on" ? variableId : null,
      overlayInherited: false,
    });
  }

  selectSpriteLabel(variableId: string | null): void {
    this.setState({ selectedSpriteLabelId: variableId });
  }

  /**
   * Pass `checkpoint: false` for the moves after the first while dragging a
   * label, so one drag is one undo step.
   */
  updateSpriteLabel(variableId: string, changes: Partial<SpriteLabel>, checkpoint = true): void {
    const label = this.state.spriteLabels[variableId];
    if (!label) return;
    (checkpoint ? this.setStateWithCheckpoint : this.setState).call(this, {
      spriteLabels: { ...this.state.spriteLabels, [variableId]: { ...label, ...changes } },
      overlayInherited: false,
    });
  }

  // --- UI State ---

  setDropdownOpen(open: boolean): void {
    this.setState({ dropdownOpen: open });
  }

  // --- AI Sprite Generation (preview, then apply) ---

  async generateSpritePreview(
    description: string,
  ): Promise<{ imageData: PixelImageData; name?: string } | null> {
    const { imageData } = this.state;
    if (!imageData) return null;

    const prompt = `Generate a pixel art sprite with a solid background based on the following description: ${description}. The sprite should extend to the edges of the image, padding around the sprite is never desirable. If the description is a tile or a surface (a floor, wall, ground, grass, water or bricks), fill the whole image with it edge to edge. The sprite must be drawn from a strict side view, top-down view, or front view only — never a diagonal, three-quarters, or isometric perspective, unless the description explicitly requests one of those views.`;
    try {
      const data = await makeRequest<{ imageUrl?: string; name?: string; error?: string }>(
        `/generate-sprite?prompt=${encodeURIComponent(prompt)}&width=${imageData.width}&height=${imageData.height}`,
      );
      if (!data.imageUrl) return null;

      return await new Promise<{ imageData: PixelImageData; name?: string } | null>((resolve) => {
        getImageDataFromDataURL(
          data.imageUrl!,
          { maxWidth: imageData.width, maxHeight: imageData.height, fill: true },
          (rawImageData) => {
            CreatePixelImageData.call(rawImageData as PixelImageData);

            // Clear the solid background the sprite was drawn on.
            removeEdgeBackground(rawImageData);
            resolve({ imageData: rawImageData as PixelImageData, name: data.name?.toLowerCase() });
          },
        );
      });
    } catch (error) {
      console.error("Error generating sprite preview:", error);
      return null;
    }
  }

  async editSpritePreview(description: string): Promise<PixelImageData | null> {
    const { imageData } = this.state;
    if (!imageData || !description.trim()) return null;

    const targetSize = 1024;
    const canvasWidth = imageData.width;
    const canvasHeight = imageData.height;
    const keyColor = { r: 254, g: 247, b: 231 };

    // A drawing that fills the canvas (a wall, floor or water tile) has no
    // background: asking for an off-white one makes the model paint over the
    // tile, and keying it out would leave nothing.
    let transparent = 0;
    for (let i = 3; i < imageData.data.length; i += 4) {
      if (imageData.data[i] === 0) transparent++;
    }
    const fillsCanvas = transparent < 0.02 * canvasWidth * canvasHeight;

    const currentImageDataURL = getDataURLFromImageData(imageData);
    if (!currentImageDataURL) return null;

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = targetSize;
    tempCanvas.height = targetSize;
    const tempCtx = tempCanvas.getContext("2d")!;
    tempCtx.imageSmoothingEnabled = false;
    tempCtx.fillStyle = `rgb(${keyColor.r}, ${keyColor.g}, ${keyColor.b})`;
    tempCtx.fillRect(0, 0, targetSize, targetSize);

    const scale = Math.min(targetSize / canvasWidth, targetSize / canvasHeight);
    const scaledWidth = canvasWidth * scale;
    const scaledHeight = canvasHeight * scale;
    const offsetX = (targetSize - scaledWidth) / 2;
    const offsetY = (targetSize - scaledHeight) / 2;

    const img = new Image();
    img.src = currentImageDataURL;
    await new Promise<void>((resolve, reject) => {
      img.onerror = reject;
      img.onload = () => {
        tempCtx.drawImage(img, offsetX, offsetY, scaledWidth, scaledHeight);
        resolve();
      };
    });

    const scaledImageDataURL = tempCanvas.toDataURL("image/png");

    try {
      const prompt = fillsCanvas
        ? `Keep the picture filling the whole image edge to edge, with no background. ${description.trim()}`
        : `Keep the background solid off-white (RGB 254,247,231). ${description.trim()}`;
      const data = await makeRequest<{ imageUrl?: string; error?: string }>("/edit-sprite", {
        method: "POST",
        json: { imageData: scaledImageDataURL, prompt },
      });
      if (!data.imageUrl) return null;

      return await new Promise<PixelImageData | null>((resolve) => {
        const editedImg = new Image();
        editedImg.src = data.imageUrl!;
        editedImg.onerror = () => resolve(null);
        editedImg.onload = () => {
          const extractCanvas = document.createElement("canvas");
          extractCanvas.width = scaledWidth;
          extractCanvas.height = scaledHeight;
          const extractCtx = extractCanvas.getContext("2d")!;
          extractCtx.imageSmoothingEnabled = false;
          extractCtx.drawImage(
            editedImg,
            offsetX, offsetY, scaledWidth, scaledHeight,
            0, 0, scaledWidth, scaledHeight,
          );

          const finalCanvas = document.createElement("canvas");
          finalCanvas.width = canvasWidth;
          finalCanvas.height = canvasHeight;
          const finalCtx = finalCanvas.getContext("2d")!;
          finalCtx.imageSmoothingEnabled = false;
          finalCtx.clearRect(0, 0, canvasWidth, canvasHeight);
          finalCtx.drawImage(extractCanvas, 0, 0, canvasWidth, canvasHeight);

          const editImageData = finalCtx.getImageData(0, 0, canvasWidth, canvasHeight);
          if (!fillsCanvas) {
            const tolerance = 8;
            for (let y = 0; y < canvasHeight; y++) {
              for (let x = 0; x < canvasWidth; x++) {
                const idx = (y * canvasWidth + x) * 4;
                if (
                  Math.abs(editImageData.data[idx] - keyColor.r) <= tolerance &&
                  Math.abs(editImageData.data[idx + 1] - keyColor.g) <= tolerance &&
                  Math.abs(editImageData.data[idx + 2] - keyColor.b) <= tolerance
                ) {
                  editImageData.data[idx + 3] = 0;
                }
              }
            }
          }
          CreatePixelImageData.call(editImageData as PixelImageData);
          resolve(editImageData as PixelImageData);
        };
      });
    } catch (error) {
      console.error("Error editing sprite preview:", error);
      return null;
    }
  }

  applyAIResult(newImageData: PixelImageData, spriteName?: string, aiPrompt?: string): void {
    this.setStateWithCheckpoint({
      imageData: newImageData,
      selectionImageData: null,
      selectionOffset: { x: 0, y: 0 },
    });
    if (spriteName) {
      this.setState({ spriteName });
    }
    if (aiPrompt) {
      this.setState({ aiPrompt });
    }
  }

  // --- Keyboard Handling ---

  handleKeyDown(event: KeyboardEvent): boolean {
    if ((event.key === "y" || event.key === "Z") && (event.ctrlKey || event.metaKey)) {
      this.redo();
      return true;
    } else if (event.key === "z" && (event.ctrlKey || event.metaKey)) {
      this.undo();
      return true;
    } else if (event.key === "a" && (event.ctrlKey || event.metaKey)) {
      this.selectAll();
      return true;
    } else if (event.key === "Escape" || event.key === "Enter") {
      this.flattenSelection();
      return true;
    } else if (event.key === "Delete" || event.key === "Backspace") {
      this.deleteSelection();
      return true;
    } else if (event.key.startsWith("Arrow")) {
      const delta = event.shiftKey ? 5 : 1;
      const dx = { ArrowLeft: -delta, ArrowRight: delta }[event.key] || 0;
      const dy = { ArrowUp: -delta, ArrowDown: delta }[event.key] || 0;
      this.moveSelection(dx, dy);
      return true;
    }
    return false;
  }

  // --- Save Data ---

  /**
   * Returns the data needed to save the current state.
   * The React component is responsible for dispatching to Redux.
   */
  getSaveData(
    _character: Character,
    _appearanceId: string,
  ): {
    imageDataURL: string;
    anchorSquare: Point;
    anchorInOpenedImage: Point;
    filled: Record<string, boolean>;
    width: number;
    height: number;
    variableOverlay: {
      showVariables: boolean;
      visibleVariables: Record<string, boolean>;
      spriteLabels?: Record<string, SpriteLabel>;
    };
  } | null {
    const flattened = getFlattenedImageData(this.state);
    if (!flattened) return null;

    // Trim inwards from all sides if entire row/column of tiles is empty
    const frame = getSaveFrame(
      getFilledSquares(flattened),
      this.state.anchorSquare,
      { width: Math.ceil(flattened.width / 40), height: Math.ceil(flattened.height / 40) },
      this.state.openedImageOrigin,
    );

    const trimmed = getImageDataWithNewFrame(flattened, {
      width: frame.width * 40,
      height: frame.height * 40,
      offsetX: -frame.minX * 40,
      offsetY: -frame.minY * 40,
    });

    if (!trimmed) return null;

    return {
      imageDataURL: getDataURLFromImageData(trimmed)!,
      anchorSquare: frame.anchor,
      anchorInOpenedImage: frame.anchorInOpenedImage,
      filled: frame.filled,
      width: frame.width,
      height: frame.height,
      variableOverlay: {
        showVariables: this.state.showVariables,
        visibleVariables: this.state.visibleVariables,
        // Left out, the appearance keeps showing the labels it inherited.
        ...(this.state.overlayInherited
          ? {}
          : {
              // Trimming empty squares moves the image's top-left corner.
              spriteLabels: moveSpriteLabels(
                this.state.spriteLabels,
                -frame.minX * 40,
                -frame.minY * 40,
                trimmed.width,
                trimmed.height,
              ),
            }),
      },
    };
  }
}
