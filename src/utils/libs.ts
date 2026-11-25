import { RetryOptions } from "@/utils/types";

let measureCanvas: HTMLCanvasElement | null = null;
let measureContext: CanvasRenderingContext2D | null = null;

/** Generates a unique ID using Web Crypto with Math.random fallback. */
export function generateId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 11);
}

/**
 * Measures text width using an offscreen HTML Canvas with sub-pixel precision.
 */
export function measureTextWidth(
  text: string,
  font: string = "500 10px sans-serif",
): number {
  if (typeof window === "undefined") {
    return text.length * 5.2;
  }
  if (!measureContext) {
    measureCanvas = document.createElement("canvas");
    measureContext = measureCanvas.getContext("2d");
  }
  if (measureContext) {
    measureContext.font = font;
    return measureContext.measureText(text).width;
  }
  return text.length * 5.2;
}

/**
 * Executes an async operation with exponential backoff and jitter.
 */
export async function retry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1000;
  const maxDelayMs = options.maxDelayMs ?? 10000;
  let attempt = 0;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      attempt++;
      if (attempt > maxRetries) {
        throw error;
      }

      const delayMs = Math.min(
        maxDelayMs,
        baseDelayMs * Math.pow(2, attempt - 1) + Math.random() * 200,
      );

      if (options.onRetry) {
        options.onRetry(
          error instanceof Error ? error : new Error(String(error)),
          attempt,
          delayMs,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
