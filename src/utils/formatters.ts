import type { TimePart } from "@/utils/types";

/**
 * Formatter utilities for time, durations, dimensions, and decimals.
 */

export const formatDuration = (
  totalSeconds: number,
  totalDuration?: number,
  decimals: number = 2,
): string => {
  const safeSeconds = Math.max(
    0,
    Number.isFinite(totalSeconds) ? totalSeconds : 0,
  );
  const refDuration = totalDuration !== undefined ? totalDuration : safeSeconds;
  const pad = (n: number) => n.toString().padStart(2, "0");

  // Dynamic precision standard:
  // Short videos under 60 seconds (e.g. 8s clip): show sub-second precision (MM:SS.ss e.g. 00:04.08 / 00:08.00)
  if (refDuration < 60) {
    const mins = Math.floor(safeSeconds / 60);
    const secsWithinMin = safeSeconds % 60;
    const factor = decimals === 2 ? 100 : Math.pow(10, decimals);
    const totalUnits = Math.round(secsWithinMin * factor);
    const wholeSec = Math.floor(totalUnits / factor);
    const fraction = totalUnits % factor;
    if (wholeSec >= 60) {
      return decimals === 2
        ? `${pad(mins + 1)}:00.00`
        : `${pad(mins + 1)}:00.${"0".repeat(decimals)}`;
    }
    const fracStr =
      decimals === 2
        ? fraction < 10
          ? `0${fraction}`
          : `${fraction}`
        : fraction.toString().padStart(decimals, "0");
    return `${pad(mins)}:${pad(wholeSec)}.${fracStr}`;
  }

  // Videos >= 60 seconds: standard MM:SS or HH:MM:SS with downward flooring
  const floorTotal = Math.floor(safeSeconds + 1e-4);
  const hrs = Math.floor(floorTotal / 3600);
  const mins = Math.floor((floorTotal % 3600) / 60);
  const secs = Math.floor(floorTotal % 60);

  return hrs > 0
    ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;
};

export function getDecimals(val: number): number {
  if (val >= 1) return 0;
  const exp = Math.floor(Math.log10(val));
  return exp < 0 ? Math.abs(exp) : 0;
}

export function formatTimeParts(
  seconds: number,
  decimals: number = 0,
  interval: number = 1,
): TimePart[] {
  if (seconds <= 0) {
    return [{ val: "0", unit: "s" }];
  }

  const roundedSeconds = Number(seconds.toFixed(decimals));
  const h = Math.floor(roundedSeconds / 3600);
  const m = Math.floor((roundedSeconds % 3600) / 60);
  const secNum = roundedSeconds % 60;

  const parts: TimePart[] = [];
  if (h > 0) parts.push({ val: h.toString(), unit: "h" });
  if (m > 0) parts.push({ val: m.toString(), unit: "m" });

  const hasHigherUnit = parts.length > 0;
  const showSeconds = !hasHigherUnit || decimals > 0 || interval < 60;
  if (showSeconds && (secNum > 0 || !hasHigherUnit || decimals > 0)) {
    // Only show necessary decimal digits, omitting redundant trailing zeros (e.g. "10s", "2.5s", "10.55s")
    const formattedVal =
      decimals === 0
        ? Math.floor(secNum).toString()
        : Number(secNum.toFixed(decimals)).toString();
    parts.push({ val: formattedVal, unit: "s" });
  }

  return parts;
}

export function formatTimePlain(
  seconds: number,
  decimals: number = 0,
  interval: number = 1,
): string {
  const parts = formatTimeParts(seconds, decimals, interval);
  return parts.map((p) => `${p.val}${p.unit}`).join(" ");
}

export function formatResolution(width: number, height: number): string {
  return `${Math.round(width)}x${Math.round(height)}`;
}
