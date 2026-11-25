import { MutableRefObject } from "react";
import { CoalescedCut, TrackedMediaElement } from "@/utils/media";
import { getDynamicCutPrewarmWindow } from "@/utils/keyframe";

export interface PrewarmStandbyParams {
  active: HTMLVideoElement;
  standby: HTMLVideoElement;
  activeCut: CoalescedCut | undefined;
  coalescedCuts: CoalescedCut[];
  kfs: number[] | null | undefined;
  ct: number;
  effectiveDuration: number;
  warmTolerance: number;
  seekCooldownActive: boolean;
  avgGop: number;
  isPaused: boolean;
  preseekIdRef: MutableRefObject<string | null>;
  playbackStartAnchorRef: MutableRefObject<number>;
}

/**
 * Standby pre-warming state machine.
 * Pre-warms the standby player ahead of upcoming cuts without
 * starving the active playback hardware decoder.
 */
export function updateStandbyPrewarm({
  active,
  standby,
  activeCut,
  coalescedCuts,
  kfs,
  ct,
  effectiveDuration,
  warmTolerance,
  seekCooldownActive,
  isPaused,
  preseekIdRef,
}: PrewarmStandbyParams): void {
  // Target cut is either activeCut (if currently inside a cut) or the upcoming cut ahead of playhead
  const targetCut =
    activeCut && !activeCut.isEndCut
      ? activeCut
      : coalescedCuts.length > 0
        ? (coalescedCuts.find((c) => c.startTime > ct) ?? null)
        : null;

  if (!targetCut || targetCut.isEndCut) return;

  const timeToCut = activeCut ? 0 : targetCut.startTime - ct;
  const targetPrewarmTime = Math.min(effectiveDuration, targetCut.endTime);
  const speed = active.playbackRate || 1.0;
  const dynamicPrewarmWindow = getDynamicCutPrewarmWindow(
    targetPrewarmTime,
    kfs,
    isPaused,
    speed,
  );
  const isApproachingCut =
    activeCut !== undefined ||
    (timeToCut > 0 && timeToCut <= dynamicPrewarmWindow);

  if (isApproachingCut) {
    const prewarmKey = `${targetCut.id}@${targetPrewarmTime.toFixed(2)}`;
    const isStandbyAlreadyWarm =
      Math.abs(standby.currentTime - targetPrewarmTime) < warmTolerance &&
      standby.readyState >= 2 &&
      !standby.seeking;

    const needsSeek =
      !isStandbyAlreadyWarm && preseekIdRef.current !== prewarmKey;

    if (
      needsSeek &&
      !seekCooldownActive &&
      !active.seeking &&
      (active.readyState >= 2 ||
        Boolean((active as TrackedMediaElement).__isTransitioning)) &&
      !standby.seeking
    ) {
      preseekIdRef.current = prewarmKey;
      standby.muted = true;
      const trackedStandby = standby as TrackedMediaElement;
      trackedStandby.__prewarmStartTime = performance.now();
      trackedStandby.__prewarmTarget = targetPrewarmTime;
      standby.currentTime = targetPrewarmTime;
    } else if (isStandbyAlreadyWarm) {
      preseekIdRef.current = prewarmKey;
    }
  }
}
