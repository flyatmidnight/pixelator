"use client";

import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  DragEvent,
} from "react";
import Image from "next/image";
import { FolderOpen } from "lucide-react";
import loaderSvg from "@/app/loader.svg";

import { MediaPickerProps } from "@/utils/types";
import { resolveMediaFile } from "@/utils/media";

export default function MediaPicker({ onSelect }: MediaPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const isLoadingRef = useRef(false);
  const onSelectRef = useRef(onSelect);
  useLayoutEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  const lastFileKey = useRef("");
  const fileKeyTimerRef = useRef<NodeJS.Timeout | null>(null);

  const processFile = useCallback(async (file: File | null | undefined) => {
    if (!file || isLoadingRef.current) return;

    const key = `${file.name}-${file.size}-${file.lastModified}`;
    if (lastFileKey.current === key) return;
    lastFileKey.current = key;
    if (fileKeyTimerRef.current) clearTimeout(fileKeyTimerRef.current);
    fileKeyTimerRef.current = setTimeout(() => {
      lastFileKey.current = "";
    }, 2000);

    const resolved = resolveMediaFile(file);
    if (
      resolved.type.startsWith("video/") ||
      resolved.type.startsWith("image/")
    ) {
      isLoadingRef.current = true;
      setIsLoading(true);
      try {
        await onSelectRef.current(resolved);
      } catch {
        isLoadingRef.current = false;
        setIsLoading(false);
      }
    } else {
      alert("Please select a valid image or video file.");
    }
  }, []);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    // Handle files selected prior to hydration
    const resetInput = (target: HTMLInputElement | null) => {
      if (target) target.value = "";
    };

    const pending =
      input.files && input.files.length > 0 ? input.files[0] : null;

    if (pending) {
      processFile(pending);
      resetInput(input);
    }

    const captureFromInput = () => {
      if (input.files?.[0]) {
        processFile(input.files[0]);
        resetInput(input);
      }
    };

    input.addEventListener("change", captureFromInput);

    // Fallback for browsers swallowing change event on refocus
    let visibleTimer: NodeJS.Timeout | null = null;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        if (visibleTimer) clearTimeout(visibleTimer);
        visibleTimer = setTimeout(captureFromInput, 200);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    const onPageShow = () => {
      isLoadingRef.current = false;
      setIsLoading(false);
    };
    window.addEventListener("pageshow", onPageShow);

    return () => {
      if (fileKeyTimerRef.current) clearTimeout(fileKeyTimerRef.current);
      if (visibleTimer) clearTimeout(visibleTimer);
      input.removeEventListener("change", captureFromInput);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [processFile]);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      processFile(e.dataTransfer.files[0]);
    },
    [processFile],
  );

  return (
    <div
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
      aria-busy={isLoading}
      className={`group relative block w-full max-w-2xl rounded-xl border-2 border-dashed border-gray-600 p-8 text-center transition-colors sm:p-12 ${
        isLoading
          ? "cursor-not-allowed opacity-80"
          : "cursor-pointer active:border-blue-500 active:bg-gray-800/50 sm:hover:border-blue-500 sm:hover:bg-gray-800/50"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*,image/*"
        disabled={isLoading}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label="Select a media file"
        onChange={(e) => {
          if (e.target.files?.[0]) {
            processFile(e.target.files[0]);
            e.target.value = "";
          }
        }}
      />

      <div
        id="pixelator-ui-default"
        className="flex flex-col items-center space-y-2 sm:space-y-4"
      >
        <div
          className={`rounded-full bg-gray-800 p-3 transition-colors sm:p-4 ${
            isLoading
              ? ""
              : "group-active:bg-blue-600 sm:group-hover:bg-blue-600"
          }`}
        >
          {isLoading ? (
            <Image
              src={loaderSvg}
              alt="Loading"
              width={32}
              height={32}
              className="h-6 w-6 scale-125 sm:h-8 sm:w-8"
            />
          ) : (
            <FolderOpen className="h-6 w-6 text-gray-300 group-active:text-white sm:h-8 sm:w-8 sm:group-hover:text-white" />
          )}
        </div>
        <div>
          <p className="text-lg font-medium text-gray-200 sm:text-xl">
            Select a file
          </p>
          <p className="mt-1 text-xs text-gray-500 sm:mt-2 sm:text-sm">
            JPEG, PNG, MP4, WebM
          </p>
        </div>
      </div>
    </div>
  );
}
