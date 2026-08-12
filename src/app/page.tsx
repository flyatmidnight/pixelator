"use client";

import { useState, useEffect } from "react";
import VideoUploader from "@/components/VideoUploader";
import VideoEditor from "@/components/VideoEditor";
import Processor from "@/components/Processor";
import VideoTranscoder from "@/components/VideoTranscoder";

export type Mask = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  startTime: number;
  endTime: number;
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

export default function Home() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [transcodedUrl, setTranscodedUrl] = useState<string | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [masks, setMasks] = useState<Mask[]>([]);
  const [cuts, setCuts] = useState<Cut[]>([]);
  const [cutsEnabled, setCutsEnabled] = useState(false);
  const [markers, setMarkers] = useState<Marker[]>([]);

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
    <div className="min-h-screen bg-gray-900 p-8 font-sans text-white">
      <main className="mx-auto max-w-6xl space-y-8">
        <header className="text-center">
          <h1 className="mb-2 text-4xl font-bold">Pixelator</h1>
          <p className="text-gray-400">
            Upload an image or video and pixelate specific regions.
          </p>
        </header>

        {!videoUrl ? (
          <VideoUploader onUpload={handleVideoUpload} />
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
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
                  videoUrl={transcodedUrl ?? videoUrl!}
                  masks={masks}
                  setMasks={setMasks}
                  cuts={cuts}
                  setCuts={setCuts}
                  cutsEnabled={cutsEnabled}
                  setCutsEnabled={setCutsEnabled}
                  markers={markers}
                  setMarkers={setMarkers}
                  isVideo={videoFile?.type.startsWith("video/")}
                />
              )}
            </div>
            <div className="flex flex-col rounded-xl border border-gray-800 bg-[#1a1b1e] p-6 shadow-2xl">
              <div className="mb-4 flex-shrink-0 border-b border-gray-800 pb-4">
                <h2 className="text-xl font-semibold text-gray-200">
                  Masks & Processing
                </h2>
              </div>
              <div className="min-h-0 flex-1">
                <Processor
                  videoFile={videoFile!}
                  masks={masks}
                  setMasks={setMasks}
                  cuts={cuts}
                  cutsEnabled={cutsEnabled}
                  isVideo={videoFile?.type.startsWith("video/")}
                />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
