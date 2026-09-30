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

  const handleVideoUpload = async (file: File) => {
    useEditorStore.temporal.getState().pause();

    set({
      videoFile: file,
      videoUrl: URL.createObjectURL(file),
      transcodedUrl: null,
    });

    const handleMediaLoaded = (w: number, h: number) => {
      if (w > 0 && h > 0) {
        const ratio = w / h;
        const presets = [
          { name: "16:9", val: 16 / 9 },
          { name: "9:16", val: 9 / 16 },
          { name: "1:1", val: 1 },
          { name: "4:3", val: 4 / 3 },
          { name: "3:4", val: 3 / 4 },
        ];
        let matched = "Original";
        let bestDiff = 0.05;
        for (const p of presets) {
          const diff = Math.abs(ratio - p.val);
          if (diff < bestDiff) {
            matched = p.name;
            bestDiff = diff;
          }
        }
        set({ aspectRatio: matched });

        if (matched === "Original") {
          set({ cropBox: { x: 0, y: 0, width: w, height: h } });
        } else {
          const pVal = presets.find((p) => p.name === matched)!.val;
          let cw = w,
            ch = h;
          if (ratio > pVal) {
            cw = h * pVal;
          } else {
            ch = w / pVal;
          }
          set({
            cropBox: {
              x: (w - cw) / 2,
              y: (h - ch) / 2,
              width: cw,
              height: ch,
            },
          });
        }
      } else {
        set({ aspectRatio: "Original", cropBox: null });
      }
    };

    await new Promise<void>((resolve) => {
      if (file.type.startsWith("video/")) {
        const tempVideo = document.createElement("video");
        tempVideo.src = URL.createObjectURL(file);
        tempVideo.onloadedmetadata = () => {
          handleMediaLoaded(tempVideo.videoWidth, tempVideo.videoHeight);
          URL.revokeObjectURL(tempVideo.src);
          resolve();
        };
      } else {
        const tempImg = new window.Image();
        tempImg.src = URL.createObjectURL(file);
        tempImg.onload = () => {
          handleMediaLoaded(tempImg.naturalWidth, tempImg.naturalHeight);
          URL.revokeObjectURL(tempImg.src);
          resolve();
        };
      }
    });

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

    try {
      const savedRaw = localStorage.getItem(`pixelator-masks-${hashHex}`);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (Array.isArray(parsed)) {
          set({
            masks: parsed,
            cuts: [],
            cutsEnabled: false,
            markers: [],
          });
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
          if (parsed.cropBox !== undefined) updateObj.cropBox = parsed.cropBox;
          set(updateObj);
        } else {
          localStorage.removeItem(`pixelator-masks-${hashHex}`);
          set({
            masks: [],
            cuts: [],
            cutsEnabled: false,
            markers: [],
          });
        }
      } else {
        set({
          masks: [],
          cuts: [],
          cutsEnabled: false,
          markers: [],
        });
      }
    } catch (e) {
      console.error("Failed to parse from localStorage", e);
      set({
        masks: [],
        cuts: [],
        cutsEnabled: false,
        markers: [],
      });
    }

    useEditorStore.temporal.getState().clear();
    useEditorStore.temporal.getState().resume();
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0a0a0a] font-sans text-white">
      {!videoUrl ? (
        <main className="flex flex-1 flex-col items-center justify-start p-4 pt-16 sm:pt-24">
          <div className="mb-12 flex max-w-2xl flex-col items-center text-center">
            <div className="mb-6 flex flex-row items-center justify-center gap-4">
              <Image
                src="/icon.svg"
                alt="Pixelator Icon"
                width={56}
                height={56}
                className="h-10 w-10 sm:h-12 sm:w-12 lg:h-14 lg:w-14"
                loading="eager"
              />
              <h1 className="bg-gradient-to-r from-[#FF1493] to-[#FFA3C2] bg-clip-text text-4xl font-extrabold leading-none tracking-tight text-transparent sm:text-5xl lg:text-6xl">
                Pixelator
              </h1>
            </div>
            <p className="text-base text-gray-400 sm:text-lg">
              The fast, private way to crop media, cut out unwanted parts, and
              pixelate sensitive information directly in your browser. Your
              files never leave your device.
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
