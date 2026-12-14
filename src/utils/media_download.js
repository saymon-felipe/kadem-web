const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const DEFAULT_MEDIA_PREP_MAX_WAIT_MS = 15 * 60 * 1000;
export const DEFAULT_MEDIA_PREP_RETRY_DELAY_MS = 2000;

export async function parseMediaErrorPayload(data) {
  if (!data) return null;

  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  if (typeof data === "object" && typeof data.text === "function") {
    try {
      const text = await data.text();
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }

  return typeof data === "object" ? data : null;
}

export async function isRetryableMediaTimeoutError(error) {
  if (error?.response?.status !== 504) return false;
  const payload = await parseMediaErrorPayload(error.response.data);
  return payload?.code === "MEDIA_STREAM_TIMEOUT";
}

export async function fetchMediaBlobWithRetry({
  request,
  buildEndpoint,
  maxWaitMs = DEFAULT_MEDIA_PREP_MAX_WAIT_MS,
  retryDelayMs = DEFAULT_MEDIA_PREP_RETRY_DELAY_MS,
  shouldContinue = () => true,
  onRetry = () => {},
  sleep = defaultSleep,
  now = Date.now,
}) {
  const startedAt = now();

  while (true) {
    if (!shouldContinue()) {
      throw new Error("Download de mídia cancelado.");
    }

    try {
      const response = await request(buildEndpoint());
      return response?.data ?? response;
    } catch (error) {
      const retryable = await isRetryableMediaTimeoutError(error);
      if (!retryable || !shouldContinue() || now() - startedAt >= maxWaitMs) {
        throw error;
      }

      onRetry(error);
      await sleep(retryDelayMs);
    }
  }
}
