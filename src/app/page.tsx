"use client";

import { useEffect } from "react";
import Image from "next/image";
import VideoUploader from "@/components/VideoUploader";
import VideoEditor from "@/components/VideoEditor";
import VideoTranscoder from "@/components/VideoTranscoder";
import { useEditorHistory } from "@/hooks/useEditorHistory";
import { useEditorStore } from "@/store/editorStore";

export default function Home() {
  const {
    masks,
    cuts,
    markers,
    aspectRatio,
    isCropLocked,
    cropBox,
    videoFile,
    videoUrl,
    transcodedUrl,
    videoId,
    globalLoadingState,
    globalLoadingProgress,
    set,
  } = useEditorStore();

  // Initialize keyboard shortcuts for undo/redo
  useEditorHistory();

  // Save masks, cuts, markers, and settings to localStorage whenever they change
  useEffect(() => {
    if (videoId) {
      const key = `pixelator-masks-${videoId}`;
      const hasContent =
        masks.length > 0 ||
        cuts.length > 0 ||
        markers.length > 0 ||
        aspectRatio !== "Original" ||
        isCropLocked ||
        cropBox !== null;

      if (hasContent) {
        const payload: Record<string, unknown> = {
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
          masks: masks,
          aspectRatio,
          isCropLocked,
          cropBox,
        };
        if (cuts.length > 0) payload.cuts = cuts;
        if (markers.length > 0) payload.markers = markers;
        localStorage.setItem(key, JSON.stringify(payload));
      } else {
        localStorage.removeItem(key);
      }
    }
  }, [masks, cuts, markers, aspectRatio, isCropLocked, cropBox, videoId]);

  // General cleanup on mount to purge expired keys
  useEffect(() => {
    try {
      localStorage.removeItem("pixelator-masks"); // Legacy cleanup
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("pixelator-masks-")) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (!parsed.expiresAt || Date.now() > parsed.expiresAt) {
              localStorage.removeItem(key);
            }
          }
        }
      }
    } catch {
      // Ignore cleanup errors
    }
  }, []);

  const handleVideoUpload = (file: File) => {
    useEditorStore.temporal.getState().pause();

    set({
      videoFile: file,
      videoUrl: URL.createObjectURL(file),
      transcodedUrl: null,
    });

    // Compute hash and load saved state in the background
    // Delay this slightly so React can flush the state update and render
    // the loading screen first. On Android, reading a 1MB file chunk can block
    // the main thread due to IPC with the OS file provider.
    setTimeout(async () => {
      try {
        const metadata = `${file.name}-${file.size}-${file.lastModified}`;
        const chunk = file.slice(0, Math.min(file.size, 1024 * 1024));
        const chunkBuffer = await chunk.arrayBuffer();
        const encoder = new TextEncoder();
        const metaBuffer = encoder.encode(metadata);
        const combined = new Uint8Array(
          metaBuffer.byteLength + chunkBuffer.byteLength,
        );
        combined.set(metaBuffer, 0);
        combined.set(new Uint8Array(chunkBuffer), metaBuffer.byteLength);

        const hashBuffer = await crypto.subtle.digest("SHA-1", combined);
        const hashHex = Array.from(new Uint8Array(hashBuffer))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");

        set({ videoId: hashHex });

        const savedRaw = localStorage.getItem(`pixelator-masks-${hashHex}`);
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw);
          if (Array.isArray(parsed)) {
            set({ masks: parsed, cuts: [], cutsEnabled: false, markers: [] });
          } else if (parsed.expiresAt && Date.now() <= parsed.expiresAt) {
            const updateObj: Record<string, unknown> = {
              masks: (parsed.masks || []).filter(
                (m: { startTime: number; endTime: number }) =>
                  m.endTime - m.startTime >= 0.01,
              ),
              cuts: (parsed.cuts || []).filter(
                (c: { startTime: number; endTime: number }) =>
                  c.endTime - c.startTime >= 0.01,
              ),
              cutsEnabled: parsed.cuts && parsed.cuts.length > 0 ? true : false,
              markers: parsed.markers || [],
            };
            if (parsed.aspectRatio !== undefined)
              updateObj.aspectRatio = parsed.aspectRatio;
            if (parsed.isCropLocked !== undefined)
              updateObj.isCropLocked = parsed.isCropLocked;
            if (parsed.cropBox !== undefined)
              updateObj.cropBox = parsed.cropBox;
            set(updateObj);
          } else {
            localStorage.removeItem(`pixelator-masks-${hashHex}`);
            set({ masks: [], cuts: [], cutsEnabled: false, markers: [] });
          }
        } else {
          set({ masks: [], cuts: [], cutsEnabled: false, markers: [] });
        }
      } catch (e) {
        console.error("Failed to parse from localStorage", e);
        set({ masks: [], cuts: [], cutsEnabled: false, markers: [] });
      }
    }, 100);

    useEditorStore.temporal.getState().clear();
    useEditorStore.temporal.getState().resume();
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0a0a0a] font-sans text-white">
      {globalLoadingState && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0a0a0a]">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
            <div>
              <p className="text-xl font-medium text-gray-200">
                {globalLoadingState}
              </p>
              {globalLoadingProgress !== null && (
                <div className="mt-4 flex flex-col items-center">
                  <div className="h-1.5 w-48 overflow-hidden rounded-full bg-gray-800 sm:w-64">
                    <div
                      className="h-full rounded-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${globalLoadingProgress}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    {Math.round(globalLoadingProgress)}%
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!videoUrl ? (
        <main className="flex flex-1 flex-col items-center justify-start p-4 pt-16 sm:pt-24">
          <div className="mb-12 flex max-w-2xl flex-col items-center text-center">
            <div className="mb-6 flex flex-row items-center justify-center gap-2 pr-5 sm:pr-10">
              <Image
                src="/icon.svg"
                alt="Pixelator Icon"
                width={64}
                height={64}
                className="h-12 w-12 sm:h-14 sm:w-14 lg:h-16 lg:w-16"
                priority
                unoptimized
              />
              <h1 className="text-4xl font-extrabold leading-none tracking-tight text-sky-500 sm:text-5xl lg:text-6xl">
                Pixelator
              </h1>
            </div>
            <p className="text-base text-gray-400 sm:text-lg">
              What happens in browser, stays in browser.
            </p>
            <p className="mt-3 font-mono text-xs text-gray-500 sm:text-sm">
              .crop .cut .pixelate
            </p>
          </div>
          <VideoUploader onUpload={handleVideoUpload} />
        </main>
      ) : (
        <main className="flex flex-1 flex-col overflow-hidden">
          {videoFile?.type.startsWith("video/") && !transcodedUrl && (
            <div className="flex flex-1 items-center justify-center p-4">
              <VideoTranscoder
                file={videoFile}
                onReady={(url) => set({ transcodedUrl: url })}
              />
            </div>
          )}

          {(!videoFile?.type.startsWith("video/") || transcodedUrl) && (
            <VideoEditor
              videoFile={videoFile}
              videoUrl={transcodedUrl ?? videoUrl!}
              isVideo={videoFile?.type.startsWith("video/")}
            />
          )}
        </main>
      )}
    </div>
  );
}
