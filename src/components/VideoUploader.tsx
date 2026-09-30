"use client";

import { useCallback } from "react";
import { FolderOpen } from "lucide-react";

interface VideoUploaderProps {
  onUpload: (file: File) => void;
}

export default function VideoUploader({ onUpload }: VideoUploaderProps) {
  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (
        file &&
        (file.type.startsWith("video/") || file.type.startsWith("image/"))
      ) {
        onUpload(file);
      } else {
        alert("Please upload a valid image or video file.");
      }
    },
    [onUpload],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (
        file &&
        (file.type.startsWith("video/") || file.type.startsWith("image/"))
      ) {
        onUpload(file);
      }
    },
    [onUpload],
  );

  return (
    <div
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
      className="group w-full max-w-2xl cursor-pointer rounded-xl border-2 border-dashed border-gray-600 p-8 text-center transition-colors hover:border-blue-500 hover:bg-gray-800/50 sm:p-12"
    >
      <input
        type="file"
        accept="video/*,image/*"
        onChange={handleChange}
        className="hidden"
        id="video-upload"
      />
      <label
        htmlFor="video-upload"
        className="flex cursor-pointer flex-col items-center space-y-2 sm:space-y-4"
      >
        <div className="rounded-full bg-gray-800 p-3 transition-colors group-hover:bg-blue-600 sm:p-4">
          <FolderOpen className="h-6 w-6 text-gray-300 group-hover:text-white sm:h-8 sm:w-8" />
        </div>
        <div>
          <p className="text-lg font-medium text-gray-200 sm:text-xl">
            Select a file
          </p>
          <p className="mt-1 text-xs text-gray-500 sm:mt-2 sm:text-sm">
            JPEG, PNG, MP4, WebM
          </p>
        </div>
      </label>
    </div>
  );
}
