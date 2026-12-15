import { test } from "node:test";
import assert from "node:assert/strict";
import {
  downloadMediaProgressively,
  fetchMediaBlobWithRetry,
  isRetryableMediaTimeoutError,
  parseMediaErrorPayload,
} from "../src/utils/media_download.js";

function makeBlobTimeoutError(code = "MEDIA_STREAM_TIMEOUT", status = 504) {
  const payload = JSON.stringify({
    code,
    error: "O áudio ainda está sendo preparado. Tente novamente em instantes.",
  });
  return {
    response: {
      status,
      data: new Blob([payload], { type: "application/json" }),
    },
  };
}

test("parseMediaErrorPayload lê JSON vindo em Blob ou objeto", async () => {
  const blob = new Blob([JSON.stringify({ code: "MEDIA_STREAM_TIMEOUT" })]);
  assert.deepEqual(await parseMediaErrorPayload(blob), { code: "MEDIA_STREAM_TIMEOUT" });
  assert.deepEqual(await parseMediaErrorPayload({ code: "OTHER" }), { code: "OTHER" });
  assert.equal(await parseMediaErrorPayload(new Blob(["not-json"])), null);
});

test("isRetryableMediaTimeoutError reconhece apenas 504 com code MEDIA_STREAM_TIMEOUT", async () => {
  assert.equal(await isRetryableMediaTimeoutError(makeBlobTimeoutError("MEDIA_STREAM_TIMEOUT", 504)), true);
  assert.equal(await isRetryableMediaTimeoutError(makeBlobTimeoutError("PODCAST_UPSTREAM_TIMEOUT", 504)), false);
  assert.equal(await isRetryableMediaTimeoutError(makeBlobTimeoutError("MEDIA_STREAM_TIMEOUT", 502)), false);
  assert.equal(await isRetryableMediaTimeoutError(new Error("Network Error")), false);
});

test("fetchMediaBlobWithRetry repete após 504 MEDIA_STREAM_TIMEOUT até receber o blob", async () => {
  let attempt = 0;
  let clock = 0;
  let retries = 0;
  const endpoints = [];
  const expectedBlob = new Blob(["mp3-bytes"], { type: "audio/mpeg" });

  const result = await fetchMediaBlobWithRetry({
    buildEndpoint: () => `https://media.example/stream/abc?nocache=${attempt}`,
    maxWaitMs: 60_000,
    retryDelayMs: 2000,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    onRetry: () => {
      retries += 1;
    },
    request: async (endpoint) => {
      endpoints.push(endpoint);
      attempt += 1;
      clock += 25_000;
      if (attempt < 3) {
        throw makeBlobTimeoutError("MEDIA_STREAM_TIMEOUT", 504);
      }
      return { data: expectedBlob };
    },
  });

  assert.equal(result, expectedBlob);
  assert.equal(attempt, 3);
  assert.equal(retries, 2);
  assert.deepEqual(endpoints, [
    "https://media.example/stream/abc?nocache=0",
    "https://media.example/stream/abc?nocache=1",
    "https://media.example/stream/abc?nocache=2",
  ]);
});

test("fetchMediaBlobWithRetry não repete erros diferentes de 504 MEDIA_STREAM_TIMEOUT", async () => {
  let attempts = 0;
  const fatal = makeBlobTimeoutError("YOUTUBE_VIDEO_UNAVAILABLE", 404);

  await assert.rejects(
    fetchMediaBlobWithRetry({
      buildEndpoint: () => "https://media.example/stream/abc",
      request: async () => {
        attempts += 1;
        throw fatal;
      },
    }),
    (err) => err === fatal,
  );

  assert.equal(attempts, 1);
});

test("fetchMediaBlobWithRetry interrompe quando excede o limite total de espera", async () => {
  let attempts = 0;
  let clock = 0;
  const timeoutError = makeBlobTimeoutError("MEDIA_STREAM_TIMEOUT", 504);

  await assert.rejects(
    fetchMediaBlobWithRetry({
      buildEndpoint: () => "https://media.example/stream/abc",
      maxWaitMs: 30_000,
      retryDelayMs: 2000,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
      request: async () => {
        attempts += 1;
        clock += 25_000;
        throw timeoutError;
      },
    }),
    (err) => err === timeoutError,
  );

  assert.equal(attempts, 2);
});

function createMemoryStorage() {
  const states = new Map();
  const chunks = new Map();
  return {
    states,
    chunks,
    async loadState(key) {
      return states.get(key) || null;
    },
    async appendChunk(key, seq, blob, offset, meta) {
      const list = chunks.get(key) || [];
      list.push({ seq, data: blob, size: blob.size, offset });
      chunks.set(key, list);
      states.set(key, { ...states.get(key), ...meta });
    },
    async resetChunks(key, meta = {}) {
      chunks.set(key, []);
      states.set(key, { ...states.get(key), bytes_received: 0, chunk_count: 0, progress: 0, ...meta });
    },
    async assembleBlob(key, type = "audio/mpeg") {
      const list = [...(chunks.get(key) || [])].sort((a, b) => a.seq - b.seq);
      return new Blob(list.map((c) => c.data), { type });
    },
  };
}

function makeStreamResponse(bytesChunks, { status = 200, headers = {} } = {}) {
  const headerMap = new Map(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]),
  );
  const body = new ReadableStream({
    async start(controller) {
      for (const chunk of bytesChunks) {
        controller.enqueue(typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk);
      }
      controller.close();
    },
  });
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => headerMap.get(String(name).toLowerCase()) ?? null,
    },
    body,
    async text() {
      return "";
    },
  };
}

test("downloadMediaProgressively grava chunks no storage e monta Blob idêntico", async () => {
  const storage = createMemoryStorage();
  const progresses = [];
  let clock = 0;

  const blob = await downloadMediaProgressively({
    key: "audio:track1",
    buildEndpoint: () => "https://media.example/stream/track1",
    storage,
    estimatedTotal: 15,
    flushThresholdBytes: 5,
    now: () => {
      clock += 250;
      return clock;
    },
    onProgress: (p) => progresses.push(p.percent),
    fetchImpl: async () => makeStreamResponse(["hello", "-mid-", "world"], {
      status: 200,
      headers: { "Content-Type": "audio/mpeg", "Content-Length": "15", "X-Kadem-Byte-Offset": "0" },
    }),
  });

  assert.equal(await blob.text(), "hello-mid-world");
  assert.equal(storage.chunks.get("audio:track1").length, 3);
  assert.ok(progresses.some((p) => p > 0));
});

test("downloadMediaProgressively preserva chunks em F5 e retoma com Range 206", async () => {
  const storage = createMemoryStorage();
  const abortController = new AbortController();
  const requestRanges = [];

  await assert.rejects(
    downloadMediaProgressively({
      key: "audio:f5track",
      buildEndpoint: () => "https://media.example/stream/f5track",
      storage,
      flushThresholdBytes: 5,
      signal: abortController.signal,
      fetchImpl: async (_url, init) => {
        requestRanges.push(init.headers.Range || null);
        const body = new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("PART1-"));
            setTimeout(() => {
              abortController.abort();
              controller.error(new DOMException("Aborted", "AbortError"));
            }, 10);
          },
        });
        return {
          ok: true,
          status: 200,
          headers: { get: (n) => (n.toLowerCase() === "x-kadem-byte-offset" ? "0" : null) },
          body,
        };
      },
    }),
  );

  assert.equal(storage.states.get("audio:f5track").bytes_received, 6);

  const resumedBlob = await downloadMediaProgressively({
    key: "audio:f5track",
    buildEndpoint: () => "https://media.example/stream/f5track",
    storage,
    flushThresholdBytes: 5,
    fetchImpl: async (_url, init) => {
      requestRanges.push(init.headers.Range || null);
      return makeStreamResponse(["PART2"], {
        status: 206,
        headers: {
          "Content-Type": "audio/mpeg",
          "Content-Range": "bytes 6-10/11",
          "Content-Length": "5",
          "X-Kadem-Byte-Offset": "6",
        },
      });
    },
  });

  assert.deepEqual(requestRanges, [null, "bytes=6-"]);
  assert.equal(await resumedBlob.text(), "PART1-PART2");
});

test("downloadMediaProgressively reinicia chunks se servidor responder 200 na retomada", async () => {
  const storage = createMemoryStorage();
  await storage.appendChunk("audio:reset", 0, new Blob(["STALE"]), 0, {
    bytes_received: 5,
    chunk_count: 1,
    progress: 50,
  });

  const blob = await downloadMediaProgressively({
    key: "audio:reset",
    buildEndpoint: () => "https://media.example/stream/reset",
    storage,
    flushThresholdBytes: 4,
    fetchImpl: async () => makeStreamResponse(["FRESH"], {
      status: 200,
      headers: { "Content-Type": "audio/mpeg", "Content-Length": "5", "X-Kadem-Byte-Offset": "0" },
    }),
  });

  assert.equal(await blob.text(), "FRESH");
});

test("downloadMediaProgressively retenta 504 MEDIA_STREAM_TIMEOUT antes do primeiro byte", async () => {
  const storage = createMemoryStorage();
  let calls = 0;

  const blob = await downloadMediaProgressively({
    key: "audio:t504",
    buildEndpoint: () => "https://media.example/stream/t504",
    storage,
    retryDelayMs: 1,
    sleep: async () => {},
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) {
        return {
          ok: false,
          status: 504,
          headers: { get: () => "application/json" },
          async text() {
            return JSON.stringify({ code: "MEDIA_STREAM_TIMEOUT", error: "Preparando" });
          },
        };
      }
      return makeStreamResponse(["OK-AUDIO"], {
        status: 200,
        headers: { "Content-Type": "audio/mpeg", "Content-Length": "8", "X-Kadem-Byte-Offset": "0" },
      });
    },
  });

  assert.equal(calls, 2);
  assert.equal(await blob.text(), "OK-AUDIO");
});
