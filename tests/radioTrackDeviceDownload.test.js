import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildTrackDeviceFilename,
  resolveTrackBlobExtension,
  resolveTrackCachedBlob,
  triggerBlobDownload,
} from "../src/utils/track_device_download.js";

test("resolveTrackBlobExtension identifica extensões de áudio e vídeo pelo MIME type", () => {
  assert.equal(resolveTrackBlobExtension({ type: "audio/mpeg" }), "mp3");
  assert.equal(resolveTrackBlobExtension({ type: "audio/mp4; codecs=mp4a.40.2" }), "m4a");
  assert.equal(resolveTrackBlobExtension({ type: "audio/ogg" }), "ogg");
  assert.equal(resolveTrackBlobExtension({ type: "video/mp4" }), "mp4");
  assert.equal(resolveTrackBlobExtension({ type: "video/quicktime" }), "mp4");
  assert.equal(resolveTrackBlobExtension({ type: "" }), "mp3");
  assert.equal(resolveTrackBlobExtension(null), "mp3");
});

test("buildTrackDeviceFilename sanitiza nome, evita extensão duplicada e usa fallback", () => {
  assert.equal(
    buildTrackDeviceFilename({ title: "Legião Urbana / Tempo: Perdido?" }, { type: "audio/mpeg" }),
    "Legião Urbana Tempo Perdido.mp3",
  );
  assert.equal(
    buildTrackDeviceFilename({ title: "Minha Música.mp3" }, { type: "audio/mpeg" }),
    "Minha Música.mp3",
  );
  assert.equal(
    buildTrackDeviceFilename({ title: "   ...   " }, { type: "video/mp4" }),
    "musica.mp4",
  );

  const originalParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString(text) {
      return { documentElement: { textContent: text.replaceAll("&amp;", "&") } };
    }
  };
  try {
    assert.equal(
      buildTrackDeviceFilename({ title: "Rock &amp; Roll" }, { type: "audio/mpeg" }),
      "Rock & Roll.mp3",
    );
  } finally {
    if (originalParser) globalThis.DOMParser = originalParser;
    else delete globalThis.DOMParser;
  }
});

test("resolveTrackCachedBlob prioriza blob local e faz fallback para cache global", async () => {
  const inlineBlob = new Blob(["inline"], { type: "audio/mpeg" });
  assert.equal(await resolveTrackCachedBlob({ audio_blob: inlineBlob }, {}), inlineBlob);

  const localBlob = new Blob(["local"], { type: "audio/mpeg" });
  assert.equal(
    await resolveTrackCachedBlob(
      { local_id: 10, youtube_id: "yt1" },
      {
        getTrackBlob: async (id) => (id === 10 ? localBlob : null),
      },
    ),
    localBlob,
  );

  const globalAudioBlob = new Blob(["audio"], { type: "audio/mpeg" });
  assert.equal(
    await resolveTrackCachedBlob(
      { local_id: 11, youtube_id: "yt2" },
      {
        getTrackBlob: async () => null,
        getGlobalAudioBlob: async (id) => (id === "yt2" ? globalAudioBlob : null),
        getGlobalVideoBlob: async () => new Blob(["video"], { type: "video/mp4" }),
      },
    ),
    globalAudioBlob,
  );

  const globalVideoBlob = new Blob(["video"], { type: "video/mp4" });
  assert.equal(
    await resolveTrackCachedBlob(
      { youtube_id: "yt3" },
      {
        getGlobalAudioBlob: async () => null,
        getGlobalVideoBlob: async (id) => (id === "yt3" ? globalVideoBlob : null),
      },
    ),
    globalVideoBlob,
  );

  assert.equal(await resolveTrackCachedBlob({ youtube_id: "missing" }, {}), null);
});

test("triggerBlobDownload cria link com download, clica, remove e agenda revokeObjectURL", () => {
  const blob = new Blob(["audio-bytes"], { type: "audio/mpeg" });
  const events = [];
  const revoked = [];
  const fakeLink = {
    style: {},
    click() {
      events.push("click");
    },
  };
  const fakeDoc = {
    createElement(tag) {
      assert.equal(tag, "a");
      return fakeLink;
    },
    body: {
      appendChild(node) {
        assert.equal(node, fakeLink);
        events.push("append");
      },
      removeChild(node) {
        assert.equal(node, fakeLink);
        events.push("remove");
      },
    },
  };
  const fakeUrl = {
    createObjectURL(input) {
      assert.equal(input, blob);
      return "blob:kadem/123";
    },
    revokeObjectURL(url) {
      revoked.push(url);
    },
  };
  let scheduledDelay = null;
  let scheduledFn = null;

  triggerBlobDownload(blob, "faixa.mp3", {
    doc: fakeDoc,
    urlApi: fakeUrl,
    setTimeoutFn: (fn, delay) => {
      scheduledFn = fn;
      scheduledDelay = delay;
    },
  });

  assert.equal(fakeLink.href, "blob:kadem/123");
  assert.equal(fakeLink.download, "faixa.mp3");
  assert.equal(fakeLink.rel, "noopener");
  assert.equal(fakeLink.style.display, "none");
  assert.deepEqual(events, ["append", "click", "remove"]);
  assert.equal(scheduledDelay, 60000);
  scheduledFn();
  assert.deepEqual(revoked, ["blob:kadem/123"]);
});

test("TrackOptionsMenu contém opção 'Baixar no dispositivo' desabilitada sem hasAudio", () => {
  const menuSource = readFileSync(
    resolve("src/components/radio/TrackOptionsMenu.vue"),
    "utf8",
  );
  assert.match(menuSource, /<span>Baixar no dispositivo<\/span>/);
  assert.match(menuSource, /:disabled="!hasAudio"/);
  assert.match(menuSource, /@click="\$emit\('download-to-device'\)"/);
});
