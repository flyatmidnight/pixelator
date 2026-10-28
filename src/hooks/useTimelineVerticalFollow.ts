import { useEffect, useRef } from "react";
import { getMediaCurrentTime, getMediaPaused } from "@/utils/media";
import { UseTimelineVerticalFollowProps } from "@/utils/types";

const RULER_HEIGHT = 32;

export function useTimelineVerticalFollow({
  playerRef,
  scrollContainerRef,
  masks,
  cutsEnabled,
  selectedMaskId,
  lastScrubTimeRef,
}: UseTimelineVerticalFollowProps) {
  const masksRef = useRef(masks);
  masksRef.current = masks;

  const userInteractingUntilRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const prevCutsEnabledRef = useRef(cutsEnabled);

  // Scroll to top when cuts are enabled
  useEffect(() => {
    if (!prevCutsEnabledRef.current && cutsEnabled) {
      requestAnimationFrame(() => {
        const container = scrollContainerRef.current;
        if (!container) return;
        userInteractingUntilRef.current = 0;
        container.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      });
    }
    prevCutsEnabledRef.current = cutsEnabled;
  }, [cutsEnabled, scrollContainerRef]);

  // Pause auto-follow during direct user interaction
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleUserInteraction = () => {
      userInteractingUntilRef.current = Date.now() + 2500;
    };

    container.addEventListener("wheel", handleUserInteraction, {
      passive: true,
    });
    container.addEventListener("pointerdown", handleUserInteraction, {
      passive: true,
    });
    container.addEventListener("touchstart", handleUserInteraction, {
      passive: true,
    });

    return () => {
      container.removeEventListener("wheel", handleUserInteraction);
      container.removeEventListener("pointerdown", handleUserInteraction);
      container.removeEventListener("touchstart", handleUserInteraction);
    };
  }, [scrollContainerRef]);

  const knownMaskIdsRef = useRef<Set<string>>(new Set(masks.map((m) => m.id)));

  useEffect(() => {
    const currentIds = new Set(masks.map((m) => m.id));
    for (const id of knownMaskIdsRef.current) {
      if (!currentIds.has(id)) {
        knownMaskIdsRef.current.delete(id);
      }
    }
  }, [masks]);

  // Scroll selected mask track into view
  useEffect(() => {
    if (!selectedMaskId) return;

    const isNewlyCreated = !knownMaskIdsRef.current.has(selectedMaskId);
    knownMaskIdsRef.current = new Set(masksRef.current.map((m) => m.id));

    if (isNewlyCreated) {
      const scrollIntoTopSlot = () => {
        const container = scrollContainerRef.current;
        if (!container) return;

        const targetEl = container.querySelector<HTMLElement>(
          `[data-mask-track-id="${selectedMaskId}"]`,
        );
        if (!targetEl) {
          requestAnimationFrame(() => {
            const retryEl = container.querySelector<HTMLElement>(
              `[data-mask-track-id="${selectedMaskId}"]`,
            );
            if (!retryEl) return;
            const desiredTop = Math.max(
              0,
              retryEl.offsetTop - RULER_HEIGHT - 8,
            );
            container.scrollTo({
              top: desiredTop,
              behavior: "smooth",
            });
          });
          return;
        }

        const desiredTop = Math.max(0, targetEl.offsetTop - RULER_HEIGHT - 8);
        container.scrollTo({
          top: desiredTop,
          behavior: "smooth",
        });
      };

      requestAnimationFrame(scrollIntoTopSlot);
      return;
    }

    if (Date.now() < userInteractingUntilRef.current) return;

    const container = scrollContainerRef.current;
    if (!container) return;

    const targetEl = container.querySelector<HTMLElement>(
      `[data-mask-track-id="${selectedMaskId}"]`,
    );
    if (!targetEl) return;

    const targetTop = targetEl.offsetTop;
    const targetBottom = targetTop + targetEl.offsetHeight;
    const viewportTop = container.scrollTop + RULER_HEIGHT;
    const viewportBottom = container.scrollTop + container.clientHeight;

    if (targetTop < viewportTop + 4) {
      const desiredTop =
        targetTop - RULER_HEIGHT - 4 <= 48
          ? 0
          : Math.max(0, targetTop - RULER_HEIGHT - 4);
      container.scrollTo({
        top: desiredTop,
        behavior: "smooth",
      });
    } else if (targetBottom > viewportBottom - 4) {
      container.scrollTo({
        top: targetBottom + 8 - container.clientHeight,
        behavior: "smooth",
      });
    }
  }, [selectedMaskId, scrollContainerRef]);

  // Auto-follow active track during playback
  useEffect(() => {
    const followLoop = () => {
      rafRef.current = requestAnimationFrame(followLoop);

      const container = scrollContainerRef.current;
      if (!container || masksRef.current.length === 0) return;

      const isPlaying = !getMediaPaused(playerRef.current);
      if (!isPlaying || lastScrubTimeRef.current !== undefined) return;
      if (Date.now() < userInteractingUntilRef.current) return;
      if (container.scrollHeight <= container.clientHeight) return;

      const currentTime = getMediaCurrentTime(playerRef.current);

      const currentMasks = masksRef.current;
      const activeMask = currentMasks.find(
        (m) => currentTime >= m.startTime && currentTime <= m.endTime,
      );

      if (!activeMask) return;

      const targetEl = container.querySelector<HTMLElement>(
        `[data-mask-track-id="${activeMask.id}"]`,
      );
      if (!targetEl) return;

      const targetTop = targetEl.offsetTop;
      const targetBottom = targetTop + targetEl.offsetHeight;

      const viewportTop = container.scrollTop + RULER_HEIGHT;
      const viewportBottom = container.scrollTop + container.clientHeight;

      let desiredScrollTop: number | null = null;
      if (targetTop < viewportTop + 4) {
        const rawDesiredTop = Math.max(0, targetTop - RULER_HEIGHT - 4);
        desiredScrollTop = rawDesiredTop <= 48 ? 0 : rawDesiredTop;
      } else if (targetBottom > viewportBottom - 4) {
        desiredScrollTop = targetBottom + 8 - container.clientHeight;
      }

      if (desiredScrollTop !== null) {
        const delta = desiredScrollTop - container.scrollTop;
        if (Math.abs(delta) > 0.5) {
          container.scrollTop += delta * 0.15;
        } else {
          container.scrollTop = desiredScrollTop;
        }
      }
    };

    rafRef.current = requestAnimationFrame(followLoop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playerRef, scrollContainerRef, lastScrubTimeRef]);
}
