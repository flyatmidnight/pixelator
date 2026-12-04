"use client";

import { useVideoTranscoder } from "@/hooks/useVideoTranscoder";
import { VideoTranscoderProps } from "@/utils/types";

export default function VideoTranscoder(props: VideoTranscoderProps) {
  useVideoTranscoder(props);
  return null;
}
