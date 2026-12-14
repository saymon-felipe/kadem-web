import { test } from "node:test";
import assert from "node:assert/strict";
import {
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
