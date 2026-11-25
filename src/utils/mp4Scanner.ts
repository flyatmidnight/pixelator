/**
 * High-performance ISOBMFF / MP4 / MOV / M4V Keyframe Scanner.
 * Extracts exact keyframe timestamps from the 'stss' and 'stts' boxes in < 10ms
 * without decoding video or using FFmpeg.
 */

export interface MP4ScanResult {
  keyframes: number[];
  maxGap: number;
  fps?: number;
}

export interface ContainerVideoMetadata {
  width?: number;
  height?: number;
  duration?: number;
}

/**
 * Reads a 32-bit big-endian unsigned integer from a DataView or Uint8Array.
 */
function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

/**
 * Searches for a 4-byte box name inside a byte array.
 */
function findBox(
  bytes: Uint8Array,
  boxName: string,
  start = 0,
  end = bytes.length,
): number {
  const b0 = boxName.charCodeAt(0);
  const b1 = boxName.charCodeAt(1);
  const b2 = boxName.charCodeAt(2);
  const b3 = boxName.charCodeAt(3);
  const limit = Math.min(bytes.length - 4, end);

  for (let i = start; i <= limit; i++) {
    if (
      bytes[i] === b0 &&
      bytes[i + 1] === b1 &&
      bytes[i + 2] === b2 &&
      bytes[i + 3] === b3
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Scans an MP4/MOV file for keyframe timestamps in seconds.
 */
export async function scanMP4Keyframes(
  file: Blob,
  knownDuration?: number,
): Promise<MP4ScanResult> {
  try {
    const totalSize = file.size;
    if (totalSize < 32) return { keyframes: [], maxGap: 0 };

    // 1. Find the 'moov' box offset by scanning top-level boxes
    let offset = 0;
    let moovOffset = -1;
    let moovSize = 0;

    // Check first 128KB (where fast-start / web-optimized moov resides)
    const headSlice = new Uint8Array(
      await file.slice(0, Math.min(131072, totalSize)).arrayBuffer(),
    );

    let scanPos = 0;
    while (scanPos + 8 <= headSlice.length) {
      const boxSize = readUint32(headSlice, scanPos);
      const name = String.fromCharCode(
        headSlice[scanPos + 4],
        headSlice[scanPos + 5],
        headSlice[scanPos + 6],
        headSlice[scanPos + 7],
      );

      if (name === "moov") {
        moovOffset = scanPos;
        moovSize = boxSize;
        break;
      }
      if (boxSize < 8) break;
      scanPos += boxSize;
    }

    // If moov is not in the first 128KB, probe top-level boxes sequentially
    if (moovOffset === -1) {
      offset = 0;
      while (offset + 8 <= totalSize) {
        const chunk = new Uint8Array(
          await file.slice(offset, offset + 16).arrayBuffer(),
        );
        if (chunk.length < 8) break;

        let boxSize = readUint32(chunk, 0);
        const name = String.fromCharCode(
          chunk[4],
          chunk[5],
          chunk[6],
          chunk[7],
        );

        if (name === "moov") {
          moovOffset = offset;
          moovSize =
            boxSize === 1 && chunk.length >= 16
              ? Number(new DataView(chunk.buffer).getBigUint64(8))
              : boxSize;
          break;
        }

        if (boxSize === 1 && chunk.length >= 16) {
          boxSize = Number(new DataView(chunk.buffer).getBigUint64(8));
        } else if (boxSize === 0) {
          boxSize = totalSize - offset;
        }

        if (boxSize < 8) break;
        offset += boxSize;
      }
    }

    if (moovOffset === -1) return { keyframes: [], maxGap: 0 };

    // Read the moov box (capped to 12MB for safety)
    const readSize = Math.min(moovSize > 0 ? moovSize : 12582912, 12582912);
    const moovBytes = new Uint8Array(
      await file.slice(moovOffset, moovOffset + readSize).arrayBuffer(),
    );

    // 2. Find timescale in 'mdhd'
    let timescale = 1000;
    const mdhdIndex = findBox(moovBytes, "mdhd");
    if (mdhdIndex !== -1 && mdhdIndex + 24 <= moovBytes.length) {
      const version = moovBytes[mdhdIndex + 4];
      timescale =
        version === 1
          ? readUint32(moovBytes, mdhdIndex + 24)
          : readUint32(moovBytes, mdhdIndex + 16);
      if (timescale <= 0) timescale = 1000;
    }

    // 3. Parse 'stts' (sample durations / time-to-sample)
    const sampleTimes: number[] = [0.0];
    let detectedFps: number | undefined;
    let trackDuration = 0.0;
    const sttsIndex = findBox(moovBytes, "stts");
    if (sttsIndex !== -1 && sttsIndex + 12 <= moovBytes.length) {
      const entryCount = readUint32(moovBytes, sttsIndex + 8);
      let pos = sttsIndex + 12;
      let currTime = 0.0;
      for (let i = 0; i < entryCount && pos + 8 <= moovBytes.length; i++) {
        const count = readUint32(moovBytes, pos);
        const delta = readUint32(moovBytes, pos + 4);
        pos += 8;
        if (!detectedFps && delta > 0 && timescale > 0) {
          const rawFps = Math.round(timescale / delta);
          if (rawFps > 0 && rawFps <= 120) {
            detectedFps = rawFps;
          }
        }
        const dur = delta / timescale;
        for (let j = 0; j < count; j++) {
          currTime += dur;
          sampleTimes.push(currTime);
        }
      }
      trackDuration = currTime;
    }

    // 4. Parse 'stss' (keyframe / sync sample table)
    const keyframes: number[] = [];
    const stssIndex = findBox(moovBytes, "stss");
    if (stssIndex !== -1 && stssIndex + 12 <= moovBytes.length) {
      const kfCount = readUint32(moovBytes, stssIndex + 8);
      let pos = stssIndex + 12;
      for (let i = 0; i < kfCount && pos + 4 <= moovBytes.length; i++) {
        const sampleNum = readUint32(moovBytes, pos);
        pos += 4;
        const idx = sampleNum - 1;
        if (idx < sampleTimes.length) {
          keyframes.push(parseFloat(sampleTimes[idx].toFixed(3)));
        }
      }
    }

    if (keyframes.length > 0 && keyframes[0] > 0.05) {
      keyframes.unshift(0);
    }

    let maxGap = 0;
    for (let i = 1; i < keyframes.length; i++) {
      const gap = keyframes[i] - keyframes[i - 1];
      if (gap > maxGap) maxGap = gap;
    }

    const totalDuration =
      knownDuration && knownDuration > 0 ? knownDuration : trackDuration;
    if (keyframes.length > 0) {
      const lastKf = keyframes[keyframes.length - 1];
      if (totalDuration > lastKf) {
        const tailGap = totalDuration - lastKf;
        if (tailGap > maxGap) maxGap = tailGap;
      }
    } else if (totalDuration > 0) {
      maxGap = totalDuration;
    }

    return {
      keyframes,
      maxGap: parseFloat(maxGap.toFixed(2)),
      fps: detectedFps,
    };
  } catch {
    return { keyframes: [], maxGap: 0 };
  }
}

/**
 * Scans MP4/MOV container headers for width, height, and duration without decoding.
 * Completes in < 5ms with zero <video> DOM elements.
 */
export async function scanMP4ContainerMetadata(
  file: Blob,
): Promise<ContainerVideoMetadata> {
  try {
    const totalSize = file.size;
    if (totalSize < 32) return {};

    let moovOffset = -1;
    let moovSize = 0;

    const headSlice = new Uint8Array(
      await file.slice(0, Math.min(131072, totalSize)).arrayBuffer(),
    );

    let scanPos = 0;
    while (scanPos + 8 <= headSlice.length) {
      const boxSize = readUint32(headSlice, scanPos);
      const name = String.fromCharCode(
        headSlice[scanPos + 4],
        headSlice[scanPos + 5],
        headSlice[scanPos + 6],
        headSlice[scanPos + 7],
      );
      if (name === "moov") {
        moovOffset = scanPos;
        moovSize = boxSize;
        break;
      }
      if (boxSize < 8) break;
      scanPos += boxSize;
    }

    if (moovOffset === -1) {
      let offset = 0;
      while (offset + 8 <= totalSize) {
        const chunk = new Uint8Array(
          await file.slice(offset, offset + 16).arrayBuffer(),
        );
        if (chunk.length < 8) break;
        let boxSize = readUint32(chunk, 0);
        const name = String.fromCharCode(
          chunk[4],
          chunk[5],
          chunk[6],
          chunk[7],
        );
        if (name === "moov") {
          moovOffset = offset;
          moovSize =
            boxSize === 1 && chunk.length >= 16
              ? Number(new DataView(chunk.buffer).getBigUint64(8))
              : boxSize;
          break;
        }
        if (boxSize === 1 && chunk.length >= 16) {
          boxSize = Number(new DataView(chunk.buffer).getBigUint64(8));
        } else if (boxSize === 0) {
          boxSize = totalSize - offset;
        }
        if (boxSize < 8) break;
        offset += boxSize;
      }
    }

    if (moovOffset === -1) return {};

    const readSize = Math.min(moovSize > 0 ? moovSize : 12582912, 12582912);
    const moovBytes = new Uint8Array(
      await file.slice(moovOffset, moovOffset + readSize).arrayBuffer(),
    );

    let duration: number | undefined;
    let timescale = 1000;
    const mvhdIndex = findBox(moovBytes, "mvhd");
    if (mvhdIndex !== -1 && mvhdIndex + 24 <= moovBytes.length) {
      const version = moovBytes[mvhdIndex + 4];
      if (version === 1 && mvhdIndex + 36 <= moovBytes.length) {
        timescale = readUint32(moovBytes, mvhdIndex + 24);
        const durHigh = readUint32(moovBytes, mvhdIndex + 28);
        const durLow = readUint32(moovBytes, mvhdIndex + 32);
        const durBig = durHigh * 4294967296 + durLow;
        if (timescale > 0) duration = durBig / timescale;
      } else if (version === 0 && mvhdIndex + 24 <= moovBytes.length) {
        timescale = readUint32(moovBytes, mvhdIndex + 16);
        const dur = readUint32(moovBytes, mvhdIndex + 20);
        if (timescale > 0) duration = dur / timescale;
      }
    }

    let width: number | undefined;
    let height: number | undefined;
    const tkhdIndex = findBox(moovBytes, "tkhd");
    if (tkhdIndex !== -1 && tkhdIndex >= 4) {
      const tkhdBoxSize = readUint32(moovBytes, tkhdIndex - 4);
      if (
        tkhdBoxSize >= 84 &&
        tkhdIndex - 4 + tkhdBoxSize <= moovBytes.length
      ) {
        const wFixed = readUint32(moovBytes, tkhdIndex - 4 + tkhdBoxSize - 8);
        const hFixed = readUint32(moovBytes, tkhdIndex - 4 + tkhdBoxSize - 4);
        const w = wFixed >>> 16;
        const h = hFixed >>> 16;
        if (w > 0 && h > 0) {
          width = w;
          height = h;
        }
      }
    }

    return { width, height, duration };
  } catch {
    return {};
  }
}
