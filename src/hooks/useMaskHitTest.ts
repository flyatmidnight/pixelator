import { useCallback, RefObject, MutableRefObject } from "react";
import { getMediaCurrentTime, getMediaDimensions } from "@/utils/media";
import {
  toVideoSpace as toVideoSpaceUtil,
  hitTestMask,
} from "@/utils/geometry";
import { Mask } from "@/utils/types";

interface UseMaskHitTestOptions {
  playerRef: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  masksRef: MutableRefObject<Mask[]>;
  videoRect: DOMRect | null;
  isVideo: boolean;
}

export function useMaskHitTest({
  playerRef,
  masksRef,
  videoRect,
  isVideo,
}: UseMaskHitTestOptions) {
  const toVideoSpace = useCallback(
    (px: number, py: number) => {
      return toVideoSpaceUtil(
        px,
        py,
        videoRect,
        getMediaDimensions(playerRef.current),
      );
    },
    [playerRef, videoRect],
  );

  const hitTest = useCallback(
    (px: number, py: number): Mask | null => {
      const media = playerRef.current;
      const ct = media ? getMediaCurrentTime(media) : undefined;
      return hitTestMask(
        px,
        py,
        masksRef.current,
        videoRect,
        getMediaDimensions(media),
        isVideo ? ct : undefined,
      );
    },
    [playerRef, masksRef, videoRect, isVideo],
  );

  return { toVideoSpace, hitTest };
}
