# Pixelator

Pixelator is an easy-to-use web app for editing videos and images directly in your browser. You can pixelate sensitive information, crop to different sizes, and trim your videos without ever uploading your files to the internet. This means your private files stay completely private and editing is lightning fast.

## Key Features

- **Private & Fast**: Your files never leave your device. All the processing happens securely on your own computer or phone.
- **Hide Information (🎭)**: Draw boxes over things you want to hide (like faces, names, or license plates) using **pixelation** or **solid color** or **blur** masks with adjustable intensity and corner roundness. You can choose exactly when each mask appears and disappears during the video.
- **Save or Copy Snapshot (📷 / 📋)**: Capture and save the current video frame as an image—or copy it directly to your clipboard—with all active masks and cropping applied.
- **Cut Unwanted Parts (✂️)**: Select the boring or bad parts of your video and instantly cut them out.
- **Resize for Social Media**: Quickly crop your videos to fit perfectly on platforms like TikTok, Instagram, or YouTube (16:9, 9:16, 1:1, etc.).
- **Easy Timeline**: A simple visual timeline lets you easily trim your video and drag exactly where you want your pixelation masks and cuts to happen.
- **Simple Controls**:
  - Drag the edges of clips to easily adjust their timing.
  - Zoom in for more exact edits.
  - Swipe left or right on the top time scale to easily pan across the timeline.
  - Drag the small handle at the top of the timeline to resize it and make more room for your tracks.
  - The timeline automatically scrolls to keep the playhead exactly where you want it while playing.
  - Just double-click a pixelation mask or cut to instantly delete it.
- **Undo/Redo**: Made a mistake? Don't worry, just use Undo (Ctrl+Z) and Redo (Ctrl+Y) to go back.
- **Works on Phones**: The app is designed to look great and work perfectly whether you are using a smartphone, tablet, or desktop computer.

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
3. **Add Markers**: Scrub through the video and press `M` (or **double-tap the top time scale** on mobile) to add timeline markers. Double-click a marker to remove it, or press `Shift+M` (**long-press the time scale** on mobile) to clear all markers.
4. **Add Masks**: With the framing locked, drag directly on the video to draw pixelation, blur, or solid color masks, and customize their intensity, blur radius, color, or corner roundness.
5. **Trim & Cut**: Enable cuts on the timeline and drag regions to trim unwanted parts of your video.
6. **Save, Copy, or Snapshot**: Click the copy icon to copy the current frame to your clipboard, the camera icon to save a snapshot, or `SAVE` to process and download your edited media entirely locally.

## Development Scripts

- `yarn dev` - Starts the development server.
- `yarn build` - Builds the static production export (`out/`).
- `rm -rf .next out .wrangler && yarn build && npx wrangler pages dev out` - Clean static build and local Cloudflare Pages preview (with COOP/COEP headers).
- `yarn lint` - Runs ESLint.
- `yarn format` - Formats the codebase using Prettier.

## License

Copyright © 2026 flyatmidnight. All rights reserved. See [LICENSE](./LICENSE) for details.
