"use client";

import { useState, useEffect } from "react";
import VideoUploader from "@/components/VideoUploader";
import VideoEditor from "@/components/VideoEditor";

import VideoTranscoder from "@/components/VideoTranscoder";

import { useEditorHistory } from "@/hooks/useEditorHistory";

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

type EditorState = {
  masks: Mask[];
  cuts: Cut[];
  cutsEnabled: boolean;
  markers: Marker[];
  cropBox: CropBox | null;
  aspectRatio: string;
};

export default function Home() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [transcodedUrl, setTranscodedUrl] = useState<string | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);

  const { state, updateState, commitHistory } = useEditorHistory<EditorState>({
    masks: [],
    cuts: [],
    cutsEnabled: false,
    markers: [],
    cropBox: null,
    aspectRatio: "Original",
  });

  const masks = state.masks;
  const cuts = state.cuts;
  const cutsEnabled = state.cutsEnabled;
  const markers = state.markers;
  const cropBox = state.cropBox;
  const aspectRatio = state.aspectRatio;

  const setMasks = (action: React.SetStateAction<Mask[]>) =>
    updateState((prev) => ({
      masks:
        typeof action === "function"
          ? (action as (prev: Mask[]) => Mask[])(prev.masks)
          : action,
    }));
  const setCuts = (action: React.SetStateAction<Cut[]>) =>
    updateState((prev) => ({
      cuts:
        typeof action === "function"
          ? (action as (prev: Cut[]) => Cut[])(prev.cuts)
          : action,
    }));
  const setCutsEnabled = (action: React.SetStateAction<boolean>) =>
    updateState((prev) => ({
      cutsEnabled:
        typeof action === "function"
          ? (action as (prev: boolean) => boolean)(prev.cutsEnabled)
          : action,
    }));
  const setMarkers = (action: React.SetStateAction<Marker[]>) =>
    updateState((prev) => ({
      markers:
        typeof action === "function"
          ? (action as (prev: Marker[]) => Marker[])(prev.markers)
          : action,
    }));
  const setCropBox = (action: React.SetStateAction<CropBox | null>) =>
    updateState((prev) => ({
      cropBox:
        typeof action === "function"
          ? (action as (prev: CropBox | null) => CropBox | null)(prev.cropBox)
          : action,
    }));
  const setAspectRatio = (action: React.SetStateAction<string>) =>
    updateState((prev) => ({
      aspectRatio:
        typeof action === "function"
          ? (action as (prev: string) => string)(prev.aspectRatio)
          : action,
    }));

  // Save masks, cuts, and markers to localStorage whenever they change, tied to the specific video hash
  useEffect(() => {
    if (videoId) {
      const key = `pixelator-masks-${videoId}`;
      if (masks.length > 0 || cuts.length > 0 || markers.length > 0) {
        const payload: {
          expiresAt: number;
          masks: Mask[];
          cuts?: Cut[];
          markers?: Marker[];
        } = {
          expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24 hours from now
          masks: masks,
        };
        if (cuts.length > 0) {
          payload.cuts = cuts;
        }
        if (markers.length > 0) {
          payload.markers = markers;
        }
        localStorage.setItem(key, JSON.stringify(payload));
      } else {
        localStorage.removeItem(key);
      }
    }
  }, [masks, cuts, markers, videoId]);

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
    setVideoFile(file);
    setVideoUrl(URL.createObjectURL(file));
    setTranscodedUrl(null); // reset — VideoTranscoder will provide the compatible URL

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
        let bestDiff = 0.05; // 5% tolerance
        for (const p of presets) {
          const diff = Math.abs(ratio - p.val);
          if (diff < bestDiff) {
            matched = p.name;
            bestDiff = diff;
          }
        }
        setAspectRatio(matched);

        if (matched === "Original") {
          setCropBox({ x: 0, y: 0, width: w, height: h });
        } else {
          const pVal = presets.find((p) => p.name === matched)!.val;
          let cw = w,
            ch = h;
          if (ratio > pVal) {
            // wider
            cw = h * pVal;
          } else {
            // taller
            ch = w / pVal;
          }
          setCropBox({
            x: (w - cw) / 2,
            y: (h - ch) / 2,
            width: cw,
            height: ch,
          });
        }
      } else {
        setAspectRatio("Original");
        setCropBox(null);
      }
    };

    if (file.type.startsWith("video/")) {
      const tempVideo = document.createElement("video");
      tempVideo.src = URL.createObjectURL(file);
      tempVideo.onloadedmetadata = () => {
        handleMediaLoaded(tempVideo.videoWidth, tempVideo.videoHeight);
        URL.revokeObjectURL(tempVideo.src);
      };
    } else {
      const tempImg = new Image();
      tempImg.src = URL.createObjectURL(file);
      tempImg.onload = () => {
        handleMediaLoaded(tempImg.naturalWidth, tempImg.naturalHeight);
        URL.revokeObjectURL(tempImg.src);
      };
    }

    // Generate a fast but strong cryptographic hash
    // We hash the file metadata PLUS the first 1MB of the actual video bytes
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

    setVideoId(hashHex);

    // Try to load saved masks specifically for this file hash
    try {
      const savedRaw = localStorage.getItem(`pixelator-masks-${hashHex}`);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        // Check if data is legacy array or new object with expiresAt
        if (Array.isArray(parsed)) {
          setMasks(parsed);
          setCuts([]);
          setCutsEnabled(false);
          setMarkers([]);
        } else if (parsed.expiresAt && Date.now() <= parsed.expiresAt) {
          setMasks(parsed.masks || []);
          if (parsed.cuts && parsed.cuts.length > 0) {
            setCuts(parsed.cuts);
            setCutsEnabled(true);
          } else {
            setCuts([]);
            setCutsEnabled(false);
          }
          setMarkers(parsed.markers || []);
        } else {
          localStorage.removeItem(`pixelator-masks-${hashHex}`);
          setMasks([]);
          setCuts([]);
          setCutsEnabled(false);
          setMarkers([]);
        }
      } else {
        setMasks([]);
        setCuts([]);
        setCutsEnabled(false);
        setMarkers([]);
      }
    } catch (e) {
      console.error("Failed to parse masks/cuts from localStorage", e);
      setMasks([]);
      setCuts([]);
      setCutsEnabled(false);
      setMarkers([]);
    }
  };

  return (
    <div
      className="bg-gray-900 p-4 font-sans text-white"
      style={{ minHeight: "100dvh", overflowY: "auto" }}
    >
      <main
        className="mx-auto flex w-full flex-col space-y-4"
        style={{ minHeight: "calc(100dvh - 2rem)" }}
      >
        {!videoUrl ? (
          <div className="flex flex-1 items-center justify-center py-20">
            <VideoUploader onUpload={handleVideoUpload} />
          </div>
        ) : (
          <div
            className="flex w-full flex-col"
            style={{ minHeight: "calc(100dvh - 2rem)" }}
          >
            <div
              className="flex flex-col space-y-4"
              style={{ minHeight: "calc(100dvh - 2rem)" }}
            >
              {/* Step 1: Ensure the video URL is browser-compatible (transcode if needed) */}
              {videoFile?.type.startsWith("video/") && !transcodedUrl && (
                <VideoTranscoder
                  file={videoFile}
                  onReady={(url) => setTranscodedUrl(url)}
                />
              )}

              {/* Step 2: Show editor once we have a playback-compatible URL */}
              {(!videoFile?.type.startsWith("video/") || transcodedUrl) && (
                <VideoEditor
                  videoFile={videoFile}
                  videoUrl={transcodedUrl ?? videoUrl!}
                  masks={masks}
                  setMasks={setMasks}
                  cuts={cuts}
                  setCuts={setCuts}
                  cutsEnabled={cutsEnabled}
                  setCutsEnabled={setCutsEnabled}
                  markers={markers}
                  setMarkers={setMarkers}
                  cropBox={cropBox}
                  setCropBox={setCropBox}
                  aspectRatio={aspectRatio}
                  setAspectRatio={setAspectRatio}
                  commitHistory={commitHistory}
                  isVideo={videoFile?.type.startsWith("video/")}
                />
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
