import type {
  RefObject,
  MutableRefObject,
  PointerEvent,
  MouseEvent,
  Dispatch,
  SetStateAction,
  ReactNode,
  ElementType,
  ComponentPropsWithoutRef,
  InputHTMLAttributes,
  ButtonHTMLAttributes,
} from "react";

// ==========================================
// Domain Entity Types
// ==========================================

export type Mask = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  startTime: number;
  endTime: number;
  type?: "pixelate" | "color";
  color?: string;
  radius?: number;
  pixelSize?: number;
};

export type CropBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Cut = {
  id: string;
  startTime: number;
  endTime: number;
};

export type Marker = {
  id: string;
  time: number;
};

// ==========================================
// Store & Utility Types
// ==========================================

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  onRetry?: (error: Error, attempt: number, delayMs: number) => void;
}

export interface EditorStoreState {
  masks: Mask[];
  cuts: Cut[];
  cutsEnabled: boolean;
  markers: Marker[];
  cropBox: CropBox | null;
  aspectRatio: string;
  isCropLocked: boolean;
  maskSettings: {
    type: "pixelate" | "color";
    color?: string;
    radius?: number;
    pixelSize?: number;
  };
  videoFile: File | null;
  videoUrl: string | null;
  transcodedUrl: string | null;
  videoId: string | null;
  globalLoadingState: string | null;
  globalLoadingProgress: number | null;
  zoom: number;
  set: (partial: Partial<EditorStoreState>) => void;
  setMasks: (arg: SetStateAction<Mask[]>) => void;
  setCuts: (arg: SetStateAction<Cut[]>) => void;
  setCutsEnabled: (arg: SetStateAction<boolean>) => void;
  setMarkers: (arg: SetStateAction<Marker[]>) => void;
  setCropBox: (arg: SetStateAction<CropBox | null>) => void;
  setAspectRatio: (arg: SetStateAction<string>) => void;
  setIsCropLocked: (arg: SetStateAction<boolean>) => void;
  setZoom: (zoom: number) => void;
}

export interface ActiveSettings {
  type?: "pixelate" | "color";
  color?: string;
  pixelSize?: number;
  radius?: number;
}

// ==========================================
// UI Component Props
// ==========================================

export type ButtonProps<E extends ElementType = "button"> = {
  as?: E;
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "none";
  size?: "sm" | "md" | "lg" | "icon" | "none";
} & ComponentPropsWithoutRef<E>;

export type SliderProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export interface ToggleProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export interface LoadingOverlayProps {
  message: string | null;
  progress: number | null;
}

// ==========================================
// Editor & Transcoder Props
// ==========================================

export interface VideoUploaderProps {
  onUpload: (file: File) => void;
}

export type TranscoderStatus = "checking" | "transcoding" | "done" | "error";

export interface VideoTranscoderProps {
  file: File;
  onReady: (url: string) => void;
}

export interface UseVideoTranscoderResult {
  status: TranscoderStatus;
  errorMsg: string;
  progress: number;
}

export interface VideoEditorProps {
  videoFile: File | null;
  videoUrl: string;
  isVideo?: boolean;
}

export interface ControlBarProps {
  isVideo: boolean;
  togglePlay: () => void;
  isPaused: boolean;
  timeDisplayRef: RefObject<HTMLDivElement>;
  processing: boolean;
  progress?: number;
  outputUrl: string | null;
  handleProcess: () => void;
  isCinema: boolean;
  onEnterCinema: () => void;
  onExitCinema: () => void;
}

export interface TopMenuBarProps {
  isFullscreen: boolean;
  isVideo: boolean;
  isPaused: boolean;
  mediaRes: { w: number; h: number } | null;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  selectedMaskId: string | null;
}

export interface WorkspaceAreaProps {
  containerRef: RefObject<HTMLDivElement>;
  hardwareError: boolean;
  setHardwareError: (val: boolean) => void;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isVideo: boolean;
  videoUrl: string;
  isPaused: boolean;
  setIsPaused: (val: boolean) => void;
  setDuration: (val: number) => void;
  updateVideoRect: () => void;
  initializeMediaLayout: () => void;
  setMediaLoaded: (val: boolean) => void;
  videoRect: DOMRect | null;
  handleMouseDown: (e: PointerEvent, directMask?: Mask) => void;
  cropBox: CropBox | null;
  isCropLocked: boolean;
  handleCropMouseDown: (e: PointerEvent) => void;
  handleCropResizeStart: (e: PointerEvent, type: string) => void;
  canvasRef: RefObject<HTMLCanvasElement>;
  drawBox: { x: number; y: number; w: number; h: number } | null;
  masks: Mask[];
  masksContainerRef: RefObject<HTMLDivElement>;
  selectedMaskId: string | null;
  setSelectedMaskId: (id: string | null) => void;
  setMasks: (arg: SetStateAction<Mask[]>) => void;
  handleResizeStart: (e: PointerEvent, id: string, type: string) => void;
  isCinema?: boolean;
}

export interface CropOverlayProps {
  cropBox: CropBox | null;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isCropLocked: boolean;
  isPaused: boolean;
  handleCropMouseDown: (e: PointerEvent) => void;
  handleCropResizeStart: (e: PointerEvent, type: string) => void;
}

export interface CropLockButtonProps {
  isCropLocked: boolean;
  setIsCropLocked: (arg: SetStateAction<boolean>) => void;
  isVideo: boolean;
  isPaused: boolean;
}

export interface AspectRatioSelectProps {
  aspectRatio: string;
  isCropLocked: boolean;
  playerRef: MutableRefObject<HTMLVideoElement | HTMLImageElement | null>;
}

export interface MasksOverlayProps {
  masks: Mask[];
  masksContainerRef: RefObject<HTMLDivElement>;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  videoRect: { width: number; height: number } | null;
  isPaused: boolean;
  isCropLocked: boolean;
  selectedMaskId: string | null;
  setSelectedMaskId: (id: string | null) => void;
  setMasks: Dispatch<SetStateAction<Mask[]>>;
  handleMouseDown: (e: PointerEvent, directMask?: Mask) => void;
  handleResizeStart: (e: PointerEvent, maskId: string, type: string) => void;
}

export interface ResizeHandlesProps {
  color: "blue" | "green";
  onResizeStart: (e: PointerEvent, type: string) => void;
}

export interface SettingsOverlayProps {
  selectedMaskId: string | null;
}

export interface SettingsState {
  isOpen: boolean;
  setIsOpen: Dispatch<SetStateAction<boolean>>;
  activeMaskId: string | null;
  currentSettings: ActiveSettings;
  updateSettings: (updates: Partial<Mask>) => void;
  handleTypeChange: (type: "pixelate" | "color") => void;
  handleReset: () => void;
  isDefault: boolean;
  overlayRefMobile: RefObject<HTMLDivElement>;
  overlayRefDesktop: RefObject<HTMLDivElement>;
}

export interface SettingsFieldsProps {
  layout: "horizontal" | "vertical";
  currentSettings: ActiveSettings;
  handleTypeChange: (type: "pixelate" | "color") => void;
  updateSettings: (updates: Partial<Mask>) => void;
}

export interface TypeControlProps {
  type: "pixelate" | "color" | undefined;
  onChange: (type: "pixelate" | "color") => void;
  layout: "horizontal" | "vertical";
}

export interface ColorControlProps {
  color: string | undefined;
  onChange: (color: string) => void;
  layout: "horizontal" | "vertical";
}

export interface RangeControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
  layout: "horizontal" | "vertical";
}

// ==========================================
// Timeline Component Props
// ==========================================

export interface TimelineProps {
  playerRef: MutableRefObject<HTMLVideoElement | null>;
  duration: number;
  onEnterCinema?: () => void;
  lastScrubTimeRef: MutableRefObject<number | undefined>;
  selectedMaskId?: string | null;
  onSelectMask?: (maskId: string) => void;
}

export interface TimelineRulerProps {
  duration: number;
  zoom: number;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  containerRef: RefObject<HTMLDivElement>;
  handleTimelineMouseDown: (e: PointerEvent<HTMLDivElement>) => void;
}

export interface TimelinePlayHeadProps {
  playheadRef: RefObject<HTMLDivElement>;
}

export interface TimelineHeaderProps {
  playbackRate: number;
  setPlaybackRate: (rate: number) => void;
  playerRef: MutableRefObject<HTMLVideoElement | null>;
  zoom: number;
  setZoom: (zoom: number) => void;
  cutsEnabled: boolean;
  setCutsEnabled: (enabled: boolean) => void;
}

export interface TimelineScrollbarProps {
  customScrollbarTrackRef: RefObject<HTMLDivElement>;
  customScrollbarThumbRef: RefObject<HTMLDivElement>;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  zoom: number;
}

export interface TimelineMarkersProps {
  markers: Marker[];
  duration: number;
  startMarkerDrag: (e: PointerEvent, id: string) => void;
  setMarkers: (arg: SetStateAction<Marker[]>) => void;
}

export interface UseTimelineSyncProps {
  playerRef: MutableRefObject<HTMLVideoElement | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  playheadRef: RefObject<HTMLDivElement | null>;
  customScrollbarTrackRef: RefObject<HTMLDivElement | null>;
  customScrollbarThumbRef: RefObject<HTMLDivElement | null>;
  duration: number;
  zoom: number;
  masks: Mask[];
  cuts: Cut[];
  lastScrubTimeRef: MutableRefObject<number | undefined>;
  draggingCutIdRef?: MutableRefObject<string | null>;
  draggingCutTypeRef?: MutableRefObject<
    "start" | "end" | "create" | "both" | null
  >;
  hasCutDragMovedRef?: MutableRefObject<boolean>;
  draggingIdRef?: MutableRefObject<string | null>;
  draggingTypeRef?: MutableRefObject<"start" | "end" | "both" | null>;
}

export interface TimelineTrackProps {
  label: string;
  emoji: string;
  isVisible: boolean;
  onPointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
  children: ReactNode;
}

export interface TimelineRegionProps {
  id: string;
  leftPct: number;
  widthPct: number;
  colorClass: string;
  hoverColorClass: string;
  borderColor: string;
  showGuides?: boolean;
  guideLeftColorClass?: string;
  guideRightColorClass?: string;
  isHoveredOrDragging?: boolean;
  onDragBoth: (e: PointerEvent<HTMLDivElement>, id: string) => void;
  onDragStartHandle: (e: PointerEvent<HTMLDivElement>, id: string) => void;
  onDragEndHandle: (e: PointerEvent<HTMLDivElement>, id: string) => void;
  onDoubleClick: (
    e: MouseEvent<HTMLDivElement> | PointerEvent<HTMLDivElement>,
    id: string,
  ) => void;
}

export interface CutTrackRowProps {
  cutsEnabled: boolean;
  cuts: Cut[];
  duration: number;
  handleCutsTrackMouseDown: (e: PointerEvent<HTMLDivElement>) => void;
  startCutDrag: (
    e: PointerEvent<HTMLDivElement>,
    id: string,
    type: "start" | "end" | "both",
  ) => void;
  setCuts: Dispatch<SetStateAction<Cut[]>>;
}

export interface MaskTrackRowProps {
  mask: Mask;
  index: number;
  duration: number;
  draggingMaskId: string | null;
  masks: Mask[];
  startDrag: (
    e: PointerEvent<HTMLDivElement>,
    id: string,
    type: "start" | "end" | "both",
  ) => void;
  setMasks: Dispatch<SetStateAction<Mask[]>>;
  isSelected?: boolean;
  onSelect?: (id: string) => void;
}

// ==========================================
// Hook Props
// ==========================================

export interface UseProcessorProps {
  videoFile: File | null;
  masks: Mask[];
  cuts?: Cut[];
  cutsEnabled?: boolean;
  cropBox?: CropBox | null;
  isVideo?: boolean;
}

export interface UseTimelineInteractionsProps {
  containerRef: RefObject<HTMLDivElement | null>;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  duration: number;
  markers: Marker[];
  setMarkers: Dispatch<SetStateAction<Marker[]>>;
  masks: Mask[];
  setMasks: Dispatch<SetStateAction<Mask[]>>;
  cuts: Cut[];
  setCuts: Dispatch<SetStateAction<Cut[]>>;
  lastScrubTimeRef: MutableRefObject<number | undefined>;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
}

export interface UseDragInteractionsProps {
  containerRef: RefObject<HTMLDivElement | null>;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  videoRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null;
  isVideo: boolean;
  cropBox: CropBox | null;
  setCropBox: (arg: SetStateAction<CropBox | null>) => void;
  aspectRatio: string;
  setAspectRatio: (arg: SetStateAction<string>) => void;
  setMasks: (arg: SetStateAction<Mask[]>) => void;
  setSelectedMaskId: (id: string | null) => void;
  setDrawBox: (
    box: { x: number; y: number; w: number; h: number } | null,
  ) => void;
  isCropLocked: boolean;
  toVideoSpace: (px: number, py: number) => { x: number; y: number };
  hitTest: (px: number, py: number) => Mask | null;
}

export interface UsePixelationCanvasProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  masksRef: MutableRefObject<Mask[]>;
  isVideo: boolean;
}

export interface UseVideoSyncProps {
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isVideo: boolean;
  duration: number;
  setDuration: Dispatch<SetStateAction<number>>;
  cuts: Cut[];
  cutsEnabled: boolean;
  masksRef: MutableRefObject<Mask[]>;
  masksContainerRef: RefObject<HTMLDivElement | null>;
  timeDisplayRef: RefObject<HTMLDivElement | null>;
  setIsPaused: Dispatch<SetStateAction<boolean>>;
  setHardwareError: Dispatch<SetStateAction<boolean>>;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
}

export interface UseEditorShortcutsProps {
  togglePlay: () => void;
  setMarkers: (arg: SetStateAction<Marker[]>) => void;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isVideo: boolean;
  duration: number;
}
