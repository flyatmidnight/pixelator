import { useEffect, useRef, useCallback } from "react";
import { Mask, CropBox } from "@/types";
import { useEditorStore } from "@/store/editorStore";
import {
  getMediaWidth,
  getMediaHeight,
  getMediaCurrentTime,
  getMediaDuration,
  getMediaPaused,
} from "@/utils/media";
import { ASPECT_RATIO_PRESETS } from "@/utils/geometry";

interface UseDragInteractionsProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  videoRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null;
  isVideo: boolean;
  cropBox: CropBox | null;
  setCropBox: (arg: React.SetStateAction<CropBox | null>) => void;
  aspectRatio: string;
  setAspectRatio: (arg: React.SetStateAction<string>) => void;
  setMasks: (arg: React.SetStateAction<Mask[]>) => void;
  setSelectedMaskId: (id: string | null) => void;
  setDrawBox: (
    box: { x: number; y: number; w: number; h: number } | null,
  ) => void;
  isCropLocked: boolean;
  toVideoSpace: (px: number, py: number) => { x: number; y: number };
  hitTest: (px: number, py: number) => Mask | null;
}

export function useDragInteractions({
  containerRef,
  playerRef,
  videoRect,
  isVideo,
  cropBox,
  setCropBox,
  aspectRatio,
  setAspectRatio,
  setMasks,
  setSelectedMaskId,
  setDrawBox,
  isCropLocked,
  toVideoSpace,
  hitTest,
}: UseDragInteractionsProps) {
  // Mask dragging state
  const isDraggingRef = useRef(false);
  const dragIdRef = useRef<string | null>(null);
  const dragOffsetRef = useRef({ x: 0, y: 0 });

  // Mask resizing state
  const isResizingRef = useRef(false);
  const resizeIdRef = useRef<string | null>(null);
  const resizeTypeRef = useRef<string | null>(null);

  // New mask drawing state
  const isDrawingRef = useRef(false);
  const startPosRef = useRef({ x: 0, y: 0 });

  // Crop box dragging state
  const isCropDraggingRef = useRef(false);
  const cropDragOffsetRef = useRef({ x: 0, y: 0 });

  // Crop box resizing state
  const isCropResizingRef = useRef(false);
  const cropResizeTypeRef = useRef<string | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.buttons === 0 && e.pointerType === "mouse") {
        isDraggingRef.current = false;
        dragIdRef.current = null;
        isResizingRef.current = false;
        resizeIdRef.current = null;
        resizeTypeRef.current = null;
        isDrawingRef.current = false;
        setDrawBox(null);
        isCropDraggingRef.current = false;
        isCropResizingRef.current = false;
        cropResizeTypeRef.current = null;
        return;
      }

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const media = playerRef.current;

      let minX = 0;
      let maxX = videoRect ? videoRect.width : 0;
      let minY = 0;
      let maxY = videoRect ? videoRect.height : 0;

      if (isCropLocked && cropBox && videoRect && media) {
        const mediaWidth = getMediaWidth(media);
        const mediaHeight = getMediaHeight(media);
        minX = (cropBox.x / mediaWidth) * videoRect.width;
        maxX = ((cropBox.x + cropBox.width) / mediaWidth) * videoRect.width;
        minY = (cropBox.y / mediaHeight) * videoRect.height;
        maxY = ((cropBox.y + cropBox.height) / mediaHeight) * videoRect.height;
      }

      const cx = Math.max(
        minX,
        Math.min(
          e.clientX - rect.left - (videoRect ? videoRect.left : 0),
          maxX,
        ),
      );
      const cy = Math.max(
        minY,
        Math.min(e.clientY - rect.top - (videoRect ? videoRect.top : 0), maxY),
      );

      // Crop Resizing
      if (isCropResizingRef.current && cropResizeTypeRef.current && cropBox) {
        const vid = toVideoSpace(cx, cy);
        const type = cropResizeTypeRef.current;
        setCropBox((prev) => {
          if (!prev) return prev;
          let { x, y, width, height } = prev;

          if (type.includes("l")) {
            const oldX = x;
            x = Math.min(vid.x, x + width - 20);
            width += oldX - x;
          }
          if (type.includes("r")) width = Math.max(20, vid.x - x);
          if (type.includes("t")) {
            const oldY = y;
            y = Math.min(vid.y, y + height - 20);
            height += oldY - y;
          }
          if (type.includes("b")) height = Math.max(20, vid.y - y);

          if (aspectRatio !== "Original" && aspectRatio !== "Custom") {
            const isEdgeHandle = ["t", "b", "l", "r"].includes(type);
            if (!isEdgeHandle) {
              const [num, den] = aspectRatio.split(":").map(Number);
              const ratio = num / den;
              if (type.includes("l") || type.includes("r")) {
                height = width / ratio;
              } else {
                width = height * ratio;
              }
            }
          }

          const limitW = getMediaWidth(playerRef.current);
          const limitH = getMediaHeight(playerRef.current);

          if (x < 0) {
            width += x;
            x = 0;
          }
          if (y < 0) {
            height += y;
            y = 0;
          }
          if (x + width > limitW) width = limitW - x;
          if (y + height > limitH) height = limitH - y;

          return {
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(width),
            height: Math.round(height),
          };
        });
        return;
      }

      // Crop Dragging
      if (isCropDraggingRef.current && cropBox) {
        const vid = toVideoSpace(cx, cy);
        setCropBox((prev) => {
          if (!prev) return prev;
          const limitW = getMediaWidth(playerRef.current);
          const limitH = getMediaHeight(playerRef.current);

          const newX = Math.max(
            0,
            Math.min(vid.x - cropDragOffsetRef.current.x, limitW - prev.width),
          );
          const newY = Math.max(
            0,
            Math.min(vid.y - cropDragOffsetRef.current.y, limitH - prev.height),
          );

          return { ...prev, x: Math.round(newX), y: Math.round(newY) };
        });
        return;
      }

      // Drawing new mask
      if (isDrawingRef.current) {
        setDrawBox({
          x: Math.min(cx, startPosRef.current.x),
          y: Math.min(cy, startPosRef.current.y),
          w: Math.abs(cx - startPosRef.current.x),
          h: Math.abs(cy - startPosRef.current.y),
        });
        return;
      }

      // Mask Resizing
      if (
        isResizingRef.current &&
        resizeIdRef.current &&
        resizeTypeRef.current
      ) {
        const vid = toVideoSpace(cx, cy);
        const type = resizeTypeRef.current;
        const resizeId = resizeIdRef.current;

        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== resizeId) return m;
            let { x, y, width, height } = m;

            if (type.includes("l")) {
              const oldX = x;
              x = Math.min(vid.x, x + width - 10);
              width += oldX - x;
            }
            if (type.includes("r")) width = Math.max(10, vid.x - x);
            if (type.includes("t")) {
              const oldY = y;
              y = Math.min(vid.y, y + height - 10);
              height += oldY - y;
            }
            if (type.includes("b")) height = Math.max(10, vid.y - y);

            const limitW = getMediaWidth(playerRef.current);
            const limitH = getMediaHeight(playerRef.current);
            const bounds =
              isCropLocked && cropBox
                ? cropBox
                : { x: 0, y: 0, width: limitW, height: limitH };

            if (x < bounds.x) {
              width -= bounds.x - x;
              x = bounds.x;
            }
            if (y < bounds.y) {
              height -= bounds.y - y;
              y = bounds.y;
            }
            if (x + width > bounds.x + bounds.width) {
              width = bounds.x + bounds.width - x;
            }
            if (y + height > bounds.y + bounds.height) {
              height = bounds.y + bounds.height - y;
            }

            return {
              ...m,
              x: Math.round(x),
              y: Math.round(y),
              width: Math.round(width),
              height: Math.round(height),
            };
          }),
        );
        return;
      }

      // Mask Dragging
      if (isDraggingRef.current && dragIdRef.current) {
        const vid = toVideoSpace(cx, cy);
        setMasks((prev) =>
          prev.map((m) => {
            if (m.id !== dragIdRef.current) return m;

            const limitW = getMediaWidth(playerRef.current);
            const limitH = getMediaHeight(playerRef.current);
            const bounds =
              isCropLocked && cropBox
                ? cropBox
                : { x: 0, y: 0, width: limitW, height: limitH };

            let newX = vid.x - dragOffsetRef.current.x;
            let newY = vid.y - dragOffsetRef.current.y;

            newX = Math.max(
              bounds.x,
              Math.min(newX, bounds.x + bounds.width - m.width),
            );
            newY = Math.max(
              bounds.y,
              Math.min(newY, bounds.y + bounds.height - m.height),
            );

            return {
              ...m,
              x: Math.round(newX),
              y: Math.round(newY),
            };
          }),
        );
      }
    };

    const onUp = (e: PointerEvent) => {
      const container = containerRef.current;
      if (isDrawingRef.current && container) {
        isDrawingRef.current = false;
        const media = playerRef.current;
        if (media && videoRect) {
          const rect = container.getBoundingClientRect();
          let minX = 0;
          let maxX = videoRect.width;
          let minY = 0;
          let maxY = videoRect.height;

          if (isCropLocked && cropBox) {
            const mediaWidth = getMediaWidth(media);
            const mediaHeight = getMediaHeight(media);
            minX = (cropBox.x / mediaWidth) * videoRect.width;
            maxX = ((cropBox.x + cropBox.width) / mediaWidth) * videoRect.width;
            minY = (cropBox.y / mediaHeight) * videoRect.height;
            maxY =
              ((cropBox.y + cropBox.height) / mediaHeight) * videoRect.height;
          }

          const cx = Math.max(
            minX,
            Math.min(e.clientX - rect.left - videoRect.left, maxX),
          );
          const cy = Math.max(
            minY,
            Math.min(e.clientY - rect.top - videoRect.top, maxY),
          );

          const bx = Math.min(cx, startPosRef.current.x);
          const by = Math.min(cy, startPosRef.current.y);
          const bw = Math.abs(cx - startPosRef.current.x);
          const bh = Math.abs(cy - startPosRef.current.y);

          if (bw > 10 && bh > 10) {
            const mediaWidth = getMediaWidth(media);
            const mediaHeight = getMediaHeight(media);
            const sx = mediaWidth / videoRect.width;
            const sy = mediaHeight / videoRect.height;
            const newMaskId = Math.random().toString(36).substring(7);

            setMasks((prev) => [
              ...prev,
              {
                id: newMaskId,
                x: Math.round(bx * sx),
                y: Math.round(by * sy),
                width: Math.round(bw * sx),
                height: Math.round(bh * sy),
                type: useEditorStore.getState().maskSettings.type,
                color: useEditorStore.getState().maskSettings.color,
                radius: useEditorStore.getState().maskSettings.radius,
                pixelSize: useEditorStore.getState().maskSettings.pixelSize,
                startTime: (() => {
                  if (!isVideo) return 0;
                  const ct = getMediaCurrentTime(media);
                  const duration = getMediaDuration(media);
                  const zoom = useEditorStore.getState().zoom || 1;
                  const targetLength = Math.min(
                    duration,
                    (duration * 0.15) / zoom,
                  );
                  let start = ct;
                  const end = Math.min(duration, ct + targetLength);
                  if (end - start < targetLength * 0.2) {
                    start = Math.max(0, end - targetLength);
                  }
                  return start;
                })(),
                endTime: (() => {
                  if (!isVideo) return 9999;
                  const ct = getMediaCurrentTime(media);
                  const duration = getMediaDuration(media);
                  const zoom = useEditorStore.getState().zoom || 1;
                  const targetLength = Math.min(
                    duration,
                    (duration * 0.15) / zoom,
                  );
                  let start = ct;
                  const end = Math.min(duration, ct + targetLength);
                  if (end - start < targetLength * 0.2) {
                    start = Math.max(0, end - targetLength);
                  }
                  return Math.min(duration, start + targetLength);
                })(),
              },
            ]);
            setSelectedMaskId(newMaskId);
          }
        }
        setDrawBox(null);
      }

      if (isCropResizingRef.current) {
        const currentBox = useEditorStore.getState().cropBox;
        if (currentBox) {
          const ratio = currentBox.width / currentBox.height;
          let matched = "Custom";
          let bestDiff = 0.05;
          for (const p of ASPECT_RATIO_PRESETS) {
            const diff = Math.abs(ratio - p.val);
            if (diff < bestDiff) {
              matched = p.name;
              bestDiff = diff;
            }
          }
          if (playerRef.current) {
            const mw = getMediaWidth(playerRef.current);
            const mh = getMediaHeight(playerRef.current);
            if (mw && mh) {
              const origRatio = mw / mh;
              if (Math.abs(ratio - origRatio) < bestDiff) {
                matched = "Original";
              }
              if (
                Math.abs(currentBox.width - mw) < 5 &&
                Math.abs(currentBox.height - mh) < 5
              ) {
                matched = "Original";
              }
            }
          }
          if (useEditorStore.getState().aspectRatio !== matched) {
            setAspectRatio(matched);
          }
        }
      }

      isDraggingRef.current = false;
      dragIdRef.current = null;
      isResizingRef.current = false;
      resizeIdRef.current = null;
      resizeTypeRef.current = null;
      isCropDraggingRef.current = false;
      isCropResizingRef.current = false;
      cropResizeTypeRef.current = null;
    };

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
    };
  }, [
    setMasks,
    videoRect,
    toVideoSpace,
    setCropBox,
    isVideo,
    cropBox,
    aspectRatio,
    playerRef,
    containerRef,
    setDrawBox,
    setSelectedMaskId,
    isCropLocked,
    setAspectRatio,
  ]);

  const handleMouseDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (
        !isCropLocked ||
        !playerRef.current ||
        (isVideo && !getMediaPaused(playerRef.current)) ||
        !videoRect
      )
        return;

      e.stopPropagation();
      e.preventDefault();

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const cx = e.clientX - rect.left - videoRect.left;
      const cy = e.clientY - rect.top - videoRect.top;

      const vidPos = toVideoSpace(cx, cy);

      if (isCropLocked && cropBox) {
        if (
          vidPos.x < cropBox.x ||
          vidPos.x > cropBox.x + cropBox.width ||
          vidPos.y < cropBox.y ||
          vidPos.y > cropBox.y + cropBox.height
        ) {
          // Click is outside the locked crop area, ignore.
          return;
        }
      }

      const hit = hitTest(cx, cy);
      if (hit) {
        setSelectedMaskId(hit.id);
        const vidPos = toVideoSpace(cx, cy);
        dragOffsetRef.current = { x: vidPos.x - hit.x, y: vidPos.y - hit.y };
        isDraggingRef.current = true;
        dragIdRef.current = hit.id;
        return;
      } else {
        setSelectedMaskId(null);
      }

      startPosRef.current = { x: cx, y: cy };
      isDrawingRef.current = true;
      setDrawBox({ x: cx, y: cy, w: 0, h: 0 });
    },
    [
      videoRect,
      hitTest,
      toVideoSpace,
      isVideo,
      isCropLocked,
      playerRef,
      containerRef,
      setSelectedMaskId,
      setDrawBox,
      cropBox,
    ],
  );

  const handleResizeStart = useCallback(
    (e: React.PointerEvent, maskId: string, type: string) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      e.preventDefault();
      setSelectedMaskId(maskId);
      isResizingRef.current = true;
      resizeIdRef.current = maskId;
      resizeTypeRef.current = type;
    },
    [setSelectedMaskId],
  );

  const handleCropResizeStart = useCallback(
    (e: React.PointerEvent, type: string) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      e.preventDefault();
      isCropResizingRef.current = true;
      cropResizeTypeRef.current = type;

      const isEdgeHandle = ["t", "b", "l", "r"].includes(type);
      if (aspectRatio === "Original" || isEdgeHandle) {
        setAspectRatio("Custom");
      }
    },
    [aspectRatio, setAspectRatio],
  );

  const handleCropMouseDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (isCropLocked || !playerRef.current || !videoRect || !cropBox) return;
      e.stopPropagation();
      e.preventDefault();

      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const cx = e.clientX - rect.left - videoRect.left;
      const cy = e.clientY - rect.top - videoRect.top;

      const vidPos = toVideoSpace(cx, cy);
      cropDragOffsetRef.current = {
        x: vidPos.x - cropBox.x,
        y: vidPos.y - cropBox.y,
      };
      isCropDraggingRef.current = true;
    },
    [isCropLocked, playerRef, videoRect, cropBox, containerRef, toVideoSpace],
  );

  return {
    handleMouseDown,
    handleResizeStart,
    handleCropResizeStart,
    handleCropMouseDown,
  };
}
