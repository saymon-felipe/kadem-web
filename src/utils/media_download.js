const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const DEFAULT_MEDIA_PREP_MAX_WAIT_MS = 15 * 60 * 1000;
export const DEFAULT_MEDIA_PREP_RETRY_DELAY_MS = 2000;
export const DEFAULT_FLUSH_THRESHOLD_BYTES = 2 * 1024 * 1024;
export const DEFAULT_PROGRESSIVE_MAX_WAIT_MS = 60 * 60 * 1000;

export function parseContentRangeTotal(header) {
  if (!header) return 0;
  const match = /\/(\d+)$/.exec(String(header).trim());
  if (!match) return 0;
  const total = Number(match[1]);
  return Number.isFinite(total) && total > 0 ? total : 0;
}

function computeProgressPercent(loaded, total) {
  if (!(total > 0) || !(loaded > 0)) return 0;
  return Math.min(99, Math.max(1, Math.floor((loaded / total) * 100)));
}

function isNonRetryableHttpStatus(status) {
  return status >= 400 && status < 500 && status !== 408 && status !== 425 && status !== 429;
}

export async function downloadMediaProgressively({
  key,
  buildEndpoint,
  getHeaders = () => ({}),
  storage,
  media = "audio",
  estimatedTotal = 0,
  onProgress = () => {},
  shouldContinue = () => true,
  signal,
  fetchImpl = globalThis.fetch,
  flushThresholdBytes = DEFAULT_FLUSH_THRESHOLD_BYTES,
  maxWaitMs = DEFAULT_PROGRESSIVE_MAX_WAIT_MS,
  retryDelayMs = DEFAULT_MEDIA_PREP_RETRY_DELAY_MS,
  maxTransientErrors = 12,
  sleep = defaultSleep,
  now = Date.now,
}) {
  const startedAt = now();
  const initialState = (await storage.loadState(key)) || null;
  let bytesReceived = Number(initialState?.bytes_received) || 0;
  let nextSeq = Number(initialState?.chunk_count) || 0;
  let contentType = initialState?.content_type || (media === "video" ? "video/mp4" : "audio/mpeg");
  let knownTotal = Number(initialState?.estimated_total) || estimatedTotal || 0;
  let transientErrors = 0;

  if (bytesReceived > 0) {
    onProgress({
      loaded: bytesReceived,
      total: knownTotal,
      percent: computeProgressPercent(bytesReceived, knownTotal),
    });
  }

  while (true) {
    if (!shouldContinue() || signal?.aborted) {
      throw new Error("Download de mídia cancelado.");
    }

    let pendingParts = [];
    let pendingBytes = 0;
    let lastProgressAt = 0;

    const flushPending = async () => {
      if (pendingParts.length === 0 || pendingBytes === 0) return;
      const chunkStartOffset = Math.max(0, bytesReceived - pendingBytes);
      const chunkBlob = new Blob(pendingParts, { type: contentType });
      const seqToWrite = nextSeq;
      pendingParts = [];
      pendingBytes = 0;
      nextSeq += 1;
      await storage.appendChunk(key, seqToWrite, chunkBlob, chunkStartOffset, {
        bytes_received: bytesReceived,
        chunk_count: nextSeq,
        progress: computeProgressPercent(bytesReceived, knownTotal),
        content_type: contentType,
        estimated_total: knownTotal,
      });
    };

    try {
      const headers = { ...getHeaders() };
      if (bytesReceived > 0 && media === "audio") {
        headers.Range = `bytes=${bytesReceived}-`;
      }

      const response = await fetchImpl(buildEndpoint(), {
        method: "GET",
        headers,
        credentials: "include",
        signal,
      });

      if (!response.ok) {
        if (response.status === 504) {
          const text = await response.text().catch(() => "");
          const payload = await parseMediaErrorPayload(text);
          if (payload?.code === "MEDIA_STREAM_TIMEOUT" && now() - startedAt < maxWaitMs && shouldContinue()) {
            await sleep(retryDelayMs);
            continue;
          }
        }

        if (response.status === 416) {
          const totalFrom416 = parseContentRangeTotal(response.headers?.get?.("Content-Range"));
          if (totalFrom416 > 0 && bytesReceived >= totalFrom416) {
            return await storage.assembleBlob(key, contentType);
          }
          await storage.resetChunks(key, { estimated_total: knownTotal });
          bytesReceived = 0;
          nextSeq = 0;
          continue;
        }

        const errText = await response.text().catch(() => "");
        const errPayload = await parseMediaErrorPayload(errText);
        const httpError = new Error(errPayload?.error || `Falha ao baixar mídia (HTTP ${response.status}).`);
        httpError.status = response.status;
        httpError.code = errPayload?.code;
        throw httpError;
      }

      transientErrors = 0;

      const headerType = response.headers?.get?.("Content-Type");
      if (headerType && !headerType.includes("application/json")) {
        contentType = headerType.split(";")[0].trim() || contentType;
      }

      const rawByteOffset = response.headers?.get?.("X-Kadem-Byte-Offset");
      const contentRange = response.headers?.get?.("Content-Range") || "";
      const contentLength = Number(response.headers?.get?.("Content-Length") || 0);
      const parsedHeaderOffset = rawByteOffset !== null && rawByteOffset !== "" ? Number(rawByteOffset) : null;

      let startOffsetOfResponse = 0;
      if (bytesReceived > 0) {
        const resumeMatched = response.status === 206 && (
          parsedHeaderOffset === bytesReceived ||
          contentRange.startsWith(`bytes ${bytesReceived}-`)
        );
        if (resumeMatched) {
          startOffsetOfResponse = bytesReceived;
        } else {
          await storage.resetChunks(key, { content_type: contentType, estimated_total: knownTotal });
          bytesReceived = 0;
          nextSeq = 0;
        }
      }

      const rangeTotal = parseContentRangeTotal(contentRange);
      if (rangeTotal > 0) {
        knownTotal = rangeTotal;
      } else if (response.status === 200 && contentLength > 0) {
        knownTotal = contentLength;
      } else if (!knownTotal && estimatedTotal > 0) {
        knownTotal = estimatedTotal;
      }

      const expectedFinalBytes = contentLength > 0 ? startOffsetOfResponse + contentLength : 0;

      if (!response.body || typeof response.body.getReader !== "function") {
        const wholeBlob = await response.blob();
        bytesReceived += wholeBlob.size;
        pendingParts = [wholeBlob];
        pendingBytes = wholeBlob.size;
        await flushPending();
        onProgress({ loaded: bytesReceived, total: knownTotal || bytesReceived, percent: 99 });
        return await storage.assembleBlob(key, contentType);
      }

      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        pendingParts.push(value);
        pendingBytes += value.byteLength;
        bytesReceived += value.byteLength;

        const currentNow = now();
        if (currentNow - lastProgressAt >= 200) {
          lastProgressAt = currentNow;
          onProgress({
            loaded: bytesReceived,
            total: knownTotal,
            percent: computeProgressPercent(bytesReceived, knownTotal),
          });
        }

        if (pendingBytes >= flushThresholdBytes) {
          await flushPending();
        }
      }

      await flushPending();

      if (expectedFinalBytes > 0 && bytesReceived < expectedFinalBytes) {
        if (transientErrors < maxTransientErrors && now() - startedAt < maxWaitMs && shouldContinue() && !signal?.aborted) {
          transientErrors += 1;
          await sleep(retryDelayMs);
          continue;
        }
        throw new Error(`Download interrompido antes do fim (${bytesReceived}/${expectedFinalBytes} bytes).`);
      }

      return await storage.assembleBlob(key, contentType);
    } catch (error) {
      await flushPending().catch(() => {});

      if (signal?.aborted || !shouldContinue()) {
        throw error;
      }

      if (
        !isNonRetryableHttpStatus(error?.status) &&
        error?.status !== 502 &&
        error?.status !== 503 &&
        transientErrors < maxTransientErrors &&
        now() - startedAt < maxWaitMs
      ) {
        transientErrors += 1;
        await sleep(retryDelayMs);
        continue;
      }

      throw error;
    }
  }
}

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
