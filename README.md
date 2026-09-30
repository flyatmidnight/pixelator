# Pixelator

Pixelator is a powerful, client-side web application for editing videos and images. It allows you to pixelate specific regions, crop to different aspect ratios, and trim videos entirely within your browser using WebAssembly (FFmpeg.wasm). No files are uploaded to any server, ensuring complete privacy and blazing fast interactions.

## Key Features

- **100% Local Processing**: Your media never leaves your device. All processing is done locally via FFmpeg.wasm.
- **Dynamic Timeline**: A fully custom interactive timeline for video trimming and masking.
- **Pixelation Masks (🎭)**: Add static masks over specific areas of the screen to pixelate them. Support for multiple masks mapped to specific time ranges on the timeline.
- **Video Cuts (✂️)**: Add and manage specific regions of the video to be cut/removed from the final render.
- **Aspect Ratio Cropping**: Easily crop your videos to standard social media aspect ratios (16:9, 9:16, 1:1, etc.).
- **Interactive UI**:
  - Drag and drop timeline handles.
  - Zoomable timeline for precise micro-edits.
  - Double-click (desktop) or double-tap (mobile) on masks, cuts, and timeline markers to instantly delete them.
- **History Management**: Comprehensive Undo and Redo functionality (Ctrl+Z / Ctrl+Y) to easily recover from accidental changes.
- **Mobile Optimized**: A fully responsive interface with touch-friendly gestures (double tap), abbreviated text, and scaled UI elements to look perfectly balanced on both smartphones and desktop monitors.

## Setup

1. Install dependencies:

```bash
yarn install
```

2. Run the development server:

```bash
yarn dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Usage Guide

1. **Select a File**: Click the "Select a file" dropzone to load an image or video directly from your device.
2. **Set Crop Area**: Pick an aspect ratio from the top right, drag the bounding box over the subject, and hit the Lock icon on the top left to lock the framing.
3. **Add Markers**: Scrub through the video and press `M` to add timeline markers. Double-click to remove or press `Shift+M` to clear all.
4. **Add Masks**: With the framing locked, drag directly on the video to draw pixelation masks.
5. **Trim & Cut**: Enable cuts on the timeline and drag regions to trim unwanted parts of your video.
6. **Generate**: Click `GENERATE` to process your media entirely locally. Once finished, click `DOWNLOAD` to save the edited file.

## Development Scripts

- `yarn dev` - Starts the development server.
- `yarn build` - Builds the application for production.
- `yarn start` - Runs the production build.
- `yarn lint` - Runs ESLint.
- `yarn format` - Formats the codebase using Prettier.
