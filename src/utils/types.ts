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

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Dimensions {
  width: number;
  height: number;
}

export interface TouchPointWithTime extends Point {
  time: number;
}

export interface PixelateScale {
  sw: number;
  sh: number;
}

export type RegionDragHandle = "start" | "end" | "both" | "create";

export type ResizeHandleType =
  "tl" | "t" | "tr" | "l" | "r" | "bl" | "b" | "br";

export type MediaElement =
  HTMLVideoElement | HTMLImageElement | null | undefined;

export interface TrackedMediaElement extends HTMLVideoElement {
  __isTimelineDragging?: boolean;
  __wasPlayingPriorToSeek?: boolean;
  __isTransitioning?: boolean;
  __draggingCutId?: string | null;
  __delegatedSeek?: ((time: number, isDrag?: boolean) => void) | null;
  __isPlaybackEnded?: boolean;
  __prewarmStartTime?: number;
  __prewarmTarget?: number;
  __directSeekStartTime?: number;
}

export type MaskType = "pixelate" | "color" | "blur";

interface MaskVisualSettings {
  type: MaskType;
  color?: string;
  radius?: number;
  pixelSize?: number;
  blurRadius?: number;
}

export type Mask = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  startTime: number;
  endTime: number;
  type?: MaskType;
  color?: string;
  radius?: number;
  pixelSize?: number;
  blurRadius?: number;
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

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  onRetry?: (error: Error, attempt: number, delayMs: number) => void;
}

export interface HardwareCapabilityResult {
  supported: boolean;
  isHardwareConstrained: boolean;
  bitrateMbps: number;
  duration?: number;
  needsProxy?: boolean;
  width?: number;
  height?: number;
}

export interface EditorStoreState {
  masks: Mask[];
  cuts: Cut[];
  cutsEnabled: boolean;
  markers: Marker[];
  cropBox: CropBox | null;
  aspectRatio: string;
  isCropLocked: boolean;
  mediaFile: File | null;
  mediaUrl: string | null;
  transcodedUrl: string | null;
  mediaId: string | null;
  globalLoadingState: string | null;
  globalLoadingProgress: number | null;
  selfHealingState: string | null;
  selfHealingProgress: number | null;
  ffmpegLoaded: boolean;
  ffmpegProgress: number;
  ffmpegSpeedKbps: number | null;
  ffmpegSlow: boolean;
  ffmpegError: boolean;
  zoom: number;
  isHardwareConstrained: boolean;
  videoKeyframes: number[] | null;
  needsTranscode: boolean;
  originalBitrateMbps: number | null;
  originalFps: number | null;
  proxyBitrateMbps: number | null;
  proxyFps: number | null;
  isTranscodeCancelled?: boolean;
  transcodeReason?: string | null;
  isProcessing?: boolean;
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

export type ActiveSettings = Partial<MaskVisualSettings>;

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

export interface MediaPickerProps {
  onSelect: (file: File) => void;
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
  mediaFile: File | null;
  mediaUrl: string;
  isVideo?: boolean;
}

export interface ControlBarProps {
  isVideo: boolean;
  togglePlay: () => void;
  isPaused: boolean;
  isFrameLoading?: boolean;
  timeDisplayRef: RefObject<HTMLDivElement>;
  processing: boolean;
  progress?: number;
  outputUrl: string | null;
  setOutputUrl?: (url: string | null) => void;
  handleProcess: (quality?: "standard" | "original") => Promise<string | null>;
  cancelProcess?: () => void;
  isFullscreen: boolean;
  loaded?: boolean;
  hasEdits?: boolean;
  hardwareError?: boolean;
  playerRef?: RefObject<HTMLVideoElement | HTMLImageElement | null>;
}

export interface TopMenuBarProps {
  isFullscreen: boolean;
  isVideo: boolean;
  isPaused: boolean;
  mediaRes: Dimensions | null;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  selectedMaskId: string | null;
  hardwareError?: boolean;
}

export interface WorkspaceAreaProps {
  containerRef: RefObject<HTMLDivElement>;
  hardwareError: boolean;
  setHardwareError: (val: boolean) => void;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isVideo: boolean;
  mediaUrl: string;
  isPaused: boolean;
  setIsPaused: (val: boolean) => void;
  isFrameLoading?: boolean;
  setIsFrameLoading?: (val: boolean) => void;
  duration?: number;
  setDuration: (val: number) => void;
  updateVideoRect: () => void;
  initializeMediaLayout: () => void;
  videoRect: Rect | null;
  mediaRes?: { width: number; height: number } | null;
  handleMouseDown: (e: PointerEvent<HTMLDivElement>, directMask?: Mask) => void;
  cropBox: CropBox | null;
  isCropLocked: boolean;
  handleCropMouseDown: (e: PointerEvent<HTMLDivElement>) => void;
  handleCropResizeStart: (
    e: PointerEvent<HTMLDivElement>,
    type: ResizeHandleType,
  ) => void;
  canvasRef: RefObject<HTMLCanvasElement>;
  drawBox: BoundingBox | null;
  masks: Mask[];
  masksContainerRef: RefObject<HTMLDivElement>;
  selectedMaskId: string | null;
  setSelectedMaskId: (id: string | null) => void;
  setMasks: (arg: SetStateAction<Mask[]>) => void;
  handleResizeStart: (
    e: PointerEvent<HTMLDivElement>,
    id: string,
    type: ResizeHandleType,
  ) => void;
  isFullscreen?: boolean;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
}

export interface CropOverlayProps {
  cropBox: CropBox | null;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isCropLocked: boolean;
  isPaused: boolean;
  isFullscreen?: boolean;
  handleCropMouseDown: (e: PointerEvent<HTMLDivElement>) => void;
  handleCropResizeStart: (
    e: PointerEvent<HTMLDivElement>,
    type: ResizeHandleType,
  ) => void;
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
  mediaRes?: { width: number; height: number } | null;
}

export interface MasksOverlayProps {
  masks: Mask[];
  masksContainerRef: RefObject<HTMLDivElement>;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  videoRect: Rect | null;
  isPaused: boolean;
  isCropLocked: boolean;
  selectedMaskId: string | null;
  setSelectedMaskId: (id: string | null) => void;
  setMasks: Dispatch<SetStateAction<Mask[]>>;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
  isFrameLoading?: boolean;
  handleMouseDown: (e: PointerEvent<HTMLDivElement>, directMask?: Mask) => void;
  handleResizeStart: (
    e: PointerEvent<HTMLDivElement>,
    maskId: string,
    type: ResizeHandleType,
  ) => void;
}

export interface ResizeHandlesProps {
  color: "blue" | "green";
  onResizeStart: (
    e: PointerEvent<HTMLDivElement>,
    type: ResizeHandleType,
  ) => void;
  width?: number;
  height?: number;
  handleSize?: number;
  isSmall?: boolean;
}

export interface SettingsOverlayProps {
  selectedMaskId: string | null;
}

type SettingsLayout = "horizontal" | "vertical";

export interface SettingsState {
  isOpen: boolean;
  setIsOpen: Dispatch<SetStateAction<boolean>>;
  activeMaskId: string | null;
  currentSettings: ActiveSettings;
  updateSettings: (updates: Partial<Mask>) => void;
  handleTypeChange: (type: MaskType) => void;
  handleReset: () => void;
  isDefault: boolean;
  overlayRef: RefObject<HTMLDivElement>;
}

export interface SettingsFieldsProps {
  layout: SettingsLayout;
  currentSettings: ActiveSettings;
  handleTypeChange: (type: MaskType) => void;
  updateSettings: (updates: Partial<Mask>) => void;
}

export interface TypeControlProps {
  type: MaskType | undefined;
  onChange: (type: MaskType) => void;
  layout: SettingsLayout;
}

export interface ColorControlProps {
  color: string | undefined;
  onChange: (color: string) => void;
  layout: SettingsLayout;
}

export interface RangeControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
  layout: SettingsLayout;
}

export interface CalculateRulerTicksParams {
  duration: number;
  majorInterval: number;
  minorInterval: number;
  startStep: number;
  endStep: number;
  timePerPixel: number;
}

export interface CalculateRulerTicksResult {
  majorMarkers: number[];
  minorMarkers: number[];
}

export interface UpdateRegionTimeBoundsParams {
  startTime: number;
  endTime: number;
  dragType: RegionDragHandle;
  timeAtCursor: number;
  dt: number;
  minBound: number;
  maxBound: number;
  duration: number;
  collapseThreshold?: number;
  leadingSide?: "start" | "end" | null;
}

export interface UpdateRegionTimeBoundsResult {
  startTime: number;
  endTime: number;
  newDragType: RegionDragHandle;
  scrubTime: number;
}

export interface TimelineContainerRect {
  left: number;
  width: number;
}

export interface RegionPercentage {
  leftPct: number;
  widthPct: number;
}

export interface TimePart {
  val: string;
  unit: string;
}

export type TimelineDragIntent =
  "idle" | "expand" | "collapse" | "fullscreen-pending" | "fullscreen-ready";

export interface UseTimelineResizeResult {
  effectiveHeight: number;
  customHeight: number | null;
  isDragging: boolean;
  dragIntent: TimelineDragIntent;
  elasticOffset: number;
  handleResizeStart: (e: PointerEvent<HTMLDivElement>) => void;
  minHeight: number;
  defaultHeight: number;
  maxHeight: number;
}

export interface TimelineProps {
  playerRef: MutableRefObject<HTMLVideoElement | null>;
  duration: number;
  onEnterFullscreen?: () => void;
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
  draggingCutTypeRef?: MutableRefObject<RegionDragHandle | null>;
  hasCutDragMovedRef?: MutableRefObject<boolean>;
  draggingIdRef?: MutableRefObject<string | null>;
  draggingTypeRef?: MutableRefObject<RegionDragHandle | null>;
}

export interface TimelineTrackProps {
  label: string;
  emoji: string;
  isVisible: boolean;
  instruction?: ReactNode;
  onPointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerCancel?: (e: PointerEvent<HTMLDivElement>) => void;
  children: ReactNode;
}

export interface TimelineRegionProps {
  id: string;
  leftPct: number;
  widthPct: number;
  colorClass: string;
  hoverColorClass: string;
  borderColor: string;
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
    type: RegionDragHandle,
  ) => void;
  setCuts: Dispatch<SetStateAction<Cut[]>>;
}

export interface MaskTrackRowProps {
  mask: Mask;
  index: number;
  duration: number;
  startDrag: (
    e: PointerEvent<HTMLDivElement>,
    id: string,
    type: RegionDragHandle,
  ) => void;
  setMasks: Dispatch<SetStateAction<Mask[]>>;
  isSelected?: boolean;
  onSelect?: (id: string) => void;
}

export interface UseProcessorProps {
  mediaFile: File | null;
  transcodedUrl?: string | null;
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
  videoRect: Rect | null;
  isVideo: boolean;
  cropBox: CropBox | null;
  setCropBox: (arg: SetStateAction<CropBox | null>) => void;
  aspectRatio: string;
  setAspectRatio: (arg: SetStateAction<string>) => void;
  setMasks: (arg: SetStateAction<Mask[]>) => void;
  setSelectedMaskId: (id: string | null) => void;
  setDrawBox: (box: BoundingBox | null) => void;
  isCropLocked: boolean;
  toVideoSpace: (px: number, py: number) => Point;
  hitTest: (px: number, py: number) => Mask | null;
}

export interface UsePixelationCanvasProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  masksRef: MutableRefObject<Mask[]>;
  isVideo: boolean;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
  selectedMaskId?: string | null;
  isPaused?: boolean;
  isFrameLoading?: boolean;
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
  setIsFrameLoading?: (loading: boolean) => void;
  isFrameLoading?: boolean;
  lastScrubTimeRef?: MutableRefObject<number | undefined>;
}

export interface UseEditorShortcutsProps {
  togglePlay: () => void;
  setMarkers: (arg: SetStateAction<Marker[]>) => void;
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  isVideo: boolean;
  duration: number;
  processing?: boolean;
}

export interface UseTimelineVerticalFollowProps {
  playerRef: MutableRefObject<HTMLVideoElement | null>;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  masks: Mask[];
  cutsEnabled?: boolean;
  selectedMaskId?: string | null;
  lastScrubTimeRef: MutableRefObject<number | undefined>;
}

export interface TimeLabelProps {
  time: number;
  decimals: number;
  interval: number;
}

export interface SavedProjectPayload {
  expiresAt: number;
  masks: Mask[];
  aspectRatio?: string;
  isCropLocked: boolean;
  cropBox: CropBox | null;
  cuts?: Cut[];
  markers?: Marker[];
}

export interface UseProjectStorageResult {
  handleMediaSelect: (file: File) => void;
}

export interface UseTimelineInteractionsResult {
  handleTimelineMouseDown: (e: PointerEvent<HTMLDivElement>) => void;
  handleCutsTrackMouseDown: (e: PointerEvent<HTMLDivElement>) => void;
  startDrag: (
    e: PointerEvent<HTMLDivElement>,
    id: string,
    type: RegionDragHandle,
  ) => void;
  startCutDrag: (
    e: PointerEvent<HTMLDivElement>,
    id: string,
    type: RegionDragHandle,
  ) => void;
  startMarkerDrag: (e: PointerEvent, id: string) => void;
  draggingMaskId: string | null;
  draggingCutIdRef: MutableRefObject<string | null>;
  draggingCutTypeRef: MutableRefObject<RegionDragHandle | null>;
  hasCutDragMovedRef: MutableRefObject<boolean>;
  draggingIdRef: MutableRefObject<string | null>;
  draggingTypeRef: MutableRefObject<RegionDragHandle | null>;
}

export interface UseDragInteractionsResult {
  handleMouseDown: (e: PointerEvent<HTMLDivElement>) => void;
  handleResizeStart: (
    e: PointerEvent<HTMLDivElement>,
    id: string,
    type: ResizeHandleType,
  ) => void;
  handleCropResizeStart: (
    e: PointerEvent<HTMLDivElement>,
    type: ResizeHandleType,
  ) => void;
  handleCropMouseDown: (e: PointerEvent<HTMLDivElement>) => void;
}

export interface UseProcessorResult {
  loaded: boolean;
  processing: boolean;
  progress: number;
  outputUrl: string | null;
  setOutputUrl: Dispatch<SetStateAction<string | null>>;
  handleProcess: (quality?: "standard" | "original") => Promise<string | null>;
  cancelProcess?: () => void;
  selectedQuality?: "standard" | "original";
}
