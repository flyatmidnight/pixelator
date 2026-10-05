"use client";

import { useRef, useCallback, useEffect, useState } from "react";
import { FolderOpen } from "lucide-react";

interface VideoUploaderProps {
  onUpload: (file: File) => void;
}

function resolveFile(file: File): File {
  if (file.type.startsWith("video/") || file.type.startsWith("image/"))
    return file;

  // Mobile optimization: Use Object.defineProperty to instantly fix types
  // without using new File(), which freezes the browser on large videos.
  if (/\.(mp4|webm|mov|avi|mkv|m4v|3gp)$/i.test(file.name)) {
    Object.defineProperty(file, "type", {
      value: "video/mp4",
      writable: false,
    });
    return file;
  }
  if (/\.(jpg|jpeg|png|gif|webp|heic|heif|bmp|tiff|avif)$/i.test(file.name)) {
    Object.defineProperty(file, "type", {
      value: "image/jpeg",
      writable: false,
    });
    return file;
  }
  return file;
}

export default function VideoUploader({ onUpload }: VideoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const onUploadRef = useRef(onUpload);
  onUploadRef.current = onUpload;
  const lastFileKey = useRef("");

  const processFile = useCallback((file: File | null | undefined) => {
    if (!file) return;

    // Deduplicate rapid successive events (e.g., from visibility fallback)
    const key = `${file.name}-${file.size}-${file.lastModified}`;
    if (lastFileKey.current === key) return;
    lastFileKey.current = key;
    setTimeout(() => {
      lastFileKey.current = "";
    }, 2000);

    const resolved = resolveFile(file);
    if (
      resolved.type.startsWith("video/") ||
      resolved.type.startsWith("image/")
    ) {
      setIsLoading(true);

      // Direct DOM mutation for instant feedback on slow mobile CPUs.
      // This bypasses React's render queue, guaranteeing the loader paints
      // before heavy synchronous work (like URL.createObjectURL) blocks the thread.
      const def = document.getElementById("pixelator-ui-default");
      const load = document.getElementById("pixelator-ui-loading");
      if (def && load) {
        def.style.display = "none";
        load.style.display = "flex";
      }

      // Delay the actual upload logic to ensure the browser paints the DOM changes.
      setTimeout(() => {
        onUploadRef.current(resolved);
      }, 50);
    } else {
      alert("Please upload a valid image or video file.");
    }
  }, []);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    // Handle the "hydration gap" on slow mobile connections:
    // If the user tapped the native HTML file input and selected a file
    // BEFORE React finished hydrating, the inline script caught it.
    const pending =
      (window as Window & { __pixelatorPending?: File | null })
        .__pixelatorPending ||
      (input.files && input.files.length > 0 ? input.files[0] : null);
    if (pending) {
      processFile(pending);
      setTimeout(() => {
        try {
          input.value = "";
        } catch {}
      }, 0);
      (
        window as Window & { __pixelatorPending?: File | null }
      ).__pixelatorPending = null;
    }

    const captureFromInput = () => {
      if (input.files?.[0]) {
        processFile(input.files[0]);
        setTimeout(() => {
          try {
            input.value = "";
          } catch {}
        }, 0);
      }
    };

    // Native change listener (more reliable than React's synthetic onChange on Android)
    input.addEventListener("change", captureFromInput);

    // Fallback for Android: some browsers swallow the change event when refocusing
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setTimeout(captureFromInput, 200);
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      input.removeEventListener("change", captureFromInput);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [processFile]);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLLabelElement>) => {
      e.preventDefault();
      processFile(e.dataTransfer.files[0]);
    },
    [processFile],
  );

  return (
    <div
      onDrop={handleDrop as unknown as React.DragEventHandler<HTMLDivElement>}
      onDragOver={(e) => e.preventDefault()}
      className="group relative block w-full max-w-2xl cursor-pointer rounded-xl border-2 border-dashed border-gray-600 p-8 text-center transition-colors active:border-blue-500 active:bg-gray-800/50 sm:p-12 sm:hover:border-blue-500 sm:hover:bg-gray-800/50"
    >
      <script
        dangerouslySetInnerHTML={{
          __html: `
            window.__pixelatorPending = null;
            document.addEventListener('change', function(e) {
              if (e.target.type === 'file' && e.target.files && e.target.files.length > 0) {
                window.__pixelatorPending = e.target.files[0];
                var def = document.getElementById('pixelator-ui-default');
                var load = document.getElementById('pixelator-ui-loading');
                if (def && load) {
                  def.style.display = 'none';
                  load.style.display = 'flex';
                }
                e.target.style.pointerEvents = 'none';
              }
            }, true);
          `,
        }}
      />
      <input
        ref={inputRef}
        type="file"
        accept="video/*,image/*"
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
        aria-label="Select a media file"
        suppressHydrationWarning
        style={{ pointerEvents: isLoading ? "none" : "auto" }}
        onChange={(e) => {
          if (e.target.files?.[0]) {
            processFile(e.target.files[0]);
            setTimeout(() => {
              try {
                e.target.value = "";
              } catch {}
            }, 0);
          }
        }}
      />

      <div
        id="pixelator-ui-default"
        suppressHydrationWarning
        className="flex flex-col items-center space-y-2 sm:space-y-4"
        style={{ display: isLoading ? "none" : "flex" }}
      >
        <div className="rounded-full bg-gray-800 p-3 transition-colors group-active:bg-blue-600 sm:p-4 sm:group-hover:bg-blue-600">
          <FolderOpen className="h-6 w-6 text-gray-300 group-active:text-white sm:h-8 sm:w-8 sm:group-hover:text-white" />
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

      <div
        id="pixelator-ui-loading"
        suppressHydrationWarning
        className="fixed inset-0 z-[100] flex-col items-center justify-center bg-[#0a0a0a]"
        style={{ display: isLoading ? "flex" : "none" }}
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
          <div>
            <p className="text-xl font-medium text-gray-200">
              Loading media...
            </p>
            <p className="mt-2 text-sm text-gray-500">
              This may take a moment depending on your connection
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
