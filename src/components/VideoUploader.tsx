"use client";

import { useCallback } from "react";
import { Upload } from "lucide-react";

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
      className="group w-full max-w-2xl cursor-pointer rounded-xl border-2 border-dashed border-gray-600 p-12 text-center transition-colors hover:border-blue-500 hover:bg-gray-800/50"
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
        className="flex cursor-pointer flex-col items-center space-y-4"
      >
        <div className="rounded-full bg-gray-800 p-4 transition-colors group-hover:bg-blue-600">
          <Upload className="h-8 w-8 text-gray-300 group-hover:text-white" />
        </div>
        <div>
          <p className="text-xl font-medium text-gray-200">
            Click to upload or drag and drop
          </p>
          <p className="mt-2 text-sm text-gray-500">JPEG, PNG, MP4, WebM</p>
        </div>
      </label>
    </div>
  );
}
