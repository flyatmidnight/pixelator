"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { getMediaCurrentTime } from "@/utils/media";
import { useEditorStore } from "@/store/editorStore";

interface FullscreenOverlayProps {
  isFullscreen: boolean;
  isPaused: boolean;
  togglePlay: () => void;
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  duration: number;
  onExitFullscreen: () => void;
}

export function FullscreenOverlay({
  isFullscreen,
  isPaused,
  togglePlay,
  playerRef,
  duration,
  onExitFullscreen,
}: FullscreenOverlayProps) {
  const { isCropLocked, set: setStore } = useEditorStore();
  const [controlsVisible, setControlsVisible] = useState(true);
  const [feedback, setFeedback] = useState<"left" | "center" | "right" | null>(
    null,
  );
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearHoldSeek = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (seekIntervalRef.current) {
      clearInterval(seekIntervalRef.current);
      seekIntervalRef.current = null;
      setFeedback(null);
    }
  }, []);

  useEffect(() => {
    return clearHoldSeek;
  }, [clearHoldSeek]);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 3000);
  }, []);

  useEffect(() => {
    if (isFullscreen) {
      showControls();
    }
  }, [isFullscreen, showControls]);

  const showFeedback = (zone: "left" | "center" | "right") => {
    setFeedback(zone);
    setTimeout(() => setFeedback(null), 500);
  };

  const seek = useCallback(
    (seconds: number) => {
      if (playerRef.current && playerRef.current instanceof HTMLVideoElement) {
        playerRef.current.currentTime = Math.max(
          0,
          Math.min(playerRef.current.currentTime + seconds, duration),
        );
      }
    },
    [playerRef, duration],
  );

  const startHoldSeek = useCallback(
    (direction: "left" | "right") => {
      showControls();
      setFeedback(direction);
      seekIntervalRef.current = setInterval(() => {
        seek(direction === "left" ? -0.2 : 0.2);
      }, 50);
    },
    [showControls, seek],
  );

  if (!isFullscreen) return null;

  return (
    <>
      {/* Top Left Controls - ON TOP */}
      <div
        className={`pointer-events-none absolute left-4 top-4 z-[60] flex items-center gap-2 transition-opacity duration-300 ${controlsVisible ? "opacity-100" : "opacity-0"}`}
      >
        <div className="flex h-8 items-center justify-center rounded bg-black/50 px-3 text-xs text-white backdrop-blur-sm">
          <TimeDisplay playerRef={playerRef} duration={duration} />
        </div>
        {!isCropLocked && (
          <button
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setStore({ isCropLocked: true });
            }}
            onPointerDown={(e) => e.stopPropagation()}
            title="Lock crop"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 9.9-1" />
            </svg>
          </button>
        )}
      </div>

      {/* Exit Button (Top Right) - ON TOP */}
      <div
        className={`absolute right-4 top-4 z-[60] transition-opacity duration-300 ${controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <button
          onClick={onExitFullscreen}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm hover:bg-black/70"
          title="Exit fullscreen"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
          </svg>
        </button>
      </div>

      {/* Tap Zones - BEHIND MASKS */}
      <div
        className="pointer-events-auto absolute inset-0 z-0 flex touch-none"
        onPointerMove={showControls}
      >
        {/* Left Zone: Hold to rewind */}
        <div
          className="relative flex w-[30%] cursor-pointer items-center justify-center"
          onPointerDown={(e) => {
            if (isPaused) return; // Prevent interfering with mask drawing
            e.stopPropagation();
            holdTimerRef.current = setTimeout(() => startHoldSeek("left"), 300);
          }}
          onPointerUp={clearHoldSeek}
          onPointerLeave={clearHoldSeek}
          onPointerCancel={clearHoldSeek}
        >
          <FeedbackIcon
            show={feedback === "left"}
            text="◄◄◄"
            icon={
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-8 w-8">
                <path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z" />
              </svg>
            }
          />
        </div>

        {/* Center Zone: Play/Pause */}
        <div
          className="relative flex w-[40%] cursor-pointer items-center justify-center"
          onPointerDown={(e) => {
            tapStartRef.current = { x: e.clientX, y: e.clientY };
          }}
          onClick={(e) => {
            // Prevent click if we were dragging (e.g. drawing a mask)
            if (e.defaultPrevented) return;

            if (tapStartRef.current) {
              const dx = e.clientX - tapStartRef.current.x;
              const dy = e.clientY - tapStartRef.current.y;
              if (Math.sqrt(dx * dx + dy * dy) > 15) return; // Ignore drag motions
            }

            showControls();
            togglePlay();
            showFeedback("center");
          }}
        >
          <FeedbackIcon
            show={feedback === "center"}
            icon={
              isPaused ? (
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-10 w-10"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-10 w-10"
                >
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                </svg>
              )
            }
          />
        </div>

        {/* Right Zone: Hold to fast forward */}
        <div
          className="relative flex w-[30%] cursor-pointer items-center justify-center"
          onPointerDown={(e) => {
            if (isPaused) return; // Prevent interfering with mask drawing
            e.stopPropagation();
            holdTimerRef.current = setTimeout(
              () => startHoldSeek("right"),
              300,
            );
          }}
          onPointerUp={clearHoldSeek}
          onPointerLeave={clearHoldSeek}
          onPointerCancel={clearHoldSeek}
        >
          <FeedbackIcon
            show={feedback === "right"}
            text="►►►"
            icon={
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-8 w-8">
                <path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" />
              </svg>
            }
          />
        </div>
      </div>
    </>
  );
}

function FeedbackIcon({
  show,
  icon,
  text,
}: {
  show: boolean;
  icon: React.ReactNode;
  text?: string;
}) {
  return (
    <div
      className={`pointer-events-none flex flex-col items-center justify-center rounded-full bg-black/40 p-4 text-white transition-opacity duration-300 ${show ? "scale-100 opacity-100" : "scale-95 opacity-0"}`}
    >
      {icon}
      {text && <span className="mt-1 text-sm font-bold">{text}</span>}
    </div>
  );
}

function TimeDisplay({
  playerRef,
  duration,
}: {
  playerRef: React.RefObject<HTMLVideoElement | HTMLImageElement | null>;
  duration: number;
}) {
  const [time, setTime] = useState(0);

  useEffect(() => {
    let rafId: number;
    const updateTime = () => {
      setTime(getMediaCurrentTime(playerRef.current));
      rafId = requestAnimationFrame(updateTime);
    };
    rafId = requestAnimationFrame(updateTime);
    return () => cancelAnimationFrame(rafId);
  }, [playerRef]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60)
      .toString()
      .padStart(2, "0");
    const s = Math.floor(seconds % 60)
      .toString()
      .padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <span>
      {formatTime(time)} / {formatTime(duration)}
    </span>
  );
}
