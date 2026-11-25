import { memo, Ref, SyntheticEvent } from "react";

export interface VideoPlayerElementProps {
  id: string;
  videoRef: Ref<HTMLVideoElement>;
  src: string;
  isActive: boolean;
  onPlay: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onPause: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onTimeUpdate: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onLoadedMetadata: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onCanPlay: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onSeeked: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onSeeking?: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onWaiting?: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onPlaying?: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onError: (e: SyntheticEvent<HTMLVideoElement>) => void;
}

export const VideoPlayerElement = memo(function VideoPlayerElement({
  id,
  videoRef,
  src,
  isActive,
  onPlay,
  onPause,
  onTimeUpdate,
  onLoadedMetadata,
  onCanPlay,
  onSeeked,
  onSeeking,
  onWaiting,
  onPlaying,
  onError,
}: VideoPlayerElementProps) {
  return (
    <video
      id={id}
      ref={videoRef}
      src={src}
      style={{
        opacity: isActive ? 1 : 0.001,
        zIndex: isActive ? 10 : 0,
        pointerEvents: isActive ? "auto" : "none",
      }}
      className="absolute inset-0 h-full w-full object-contain outline-none focus:outline-none"
      preload="auto"
      controls={false}
      controlsList="nodownload nofullscreen"
      disablePictureInPicture
      onPlay={onPlay}
      onPause={onPause}
      onTimeUpdate={onTimeUpdate}
      onLoadedMetadata={onLoadedMetadata}
      onCanPlay={onCanPlay}
      onSeeked={onSeeked}
      onSeeking={onSeeking}
      onWaiting={onWaiting}
      onPlaying={onPlaying}
      onError={onError}
    />
  );
});
