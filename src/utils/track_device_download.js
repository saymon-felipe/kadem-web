import { decode_html_entities } from "./string_helpers.js";

const MIME_TO_EXTENSION = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "application/ogg": "ogg",
  "audio/opus": "opus",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
  "audio/webm": "webm",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

const INVALID_FILENAME_CHARS = /[<>:"/\\|?*]+/g;

function stripControlChars(value) {
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    result += code < 32 || code === 127 ? " " : value[i];
  }
  return result;
}

/**
 * Resolve the file extension for a cached track blob based on its MIME type.
 */
export function resolveTrackBlobExtension(blob) {
  const mime = String(blob?.type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();

  if (MIME_TO_EXTENSION[mime]) {
    return MIME_TO_EXTENSION[mime];
  }

  return mime.startsWith("video/") ? "mp4" : "mp3";
}

/**
 * Build a safe filename for saving a cached track onto the user's device.
 */
export function buildTrackDeviceFilename(track, blob) {
  const rawTitle = String(track?.title || "");
  const decodedTitle =
    typeof DOMParser !== "undefined" ? decode_html_entities(rawTitle) : rawTitle;

  const cleanedTitle = stripControlChars(decodedTitle)
    .replace(INVALID_FILENAME_CHARS, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 180);

  const baseName = cleanedTitle || "musica";
  const ext = resolveTrackBlobExtension(blob);

  if (baseName.toLowerCase().endsWith(`.${ext}`)) {
    return baseName;
  }

  return `${baseName}.${ext}`;
}

/**
 * Resolve the cached media blob for a track from local repository caches.
 */
export async function resolveTrackCachedBlob(track, repository) {
  if (!track || !repository) return null;

  if (track.audio_blob) {
    return track.audio_blob;
  }

  if (track.local_id && typeof repository.getTrackBlob === "function") {
    const localBlob = await repository.getTrackBlob(track.local_id);
    if (localBlob) return localBlob;
  }

  if (track.youtube_id) {
    if (typeof repository.getGlobalAudioBlob === "function") {
      const audioBlob = await repository.getGlobalAudioBlob(track.youtube_id);
      if (audioBlob) return audioBlob;
    }

    if (typeof repository.getGlobalVideoBlob === "function") {
      const videoBlob = await repository.getGlobalVideoBlob(track.youtube_id);
      if (videoBlob) return videoBlob;
    }
  }

  return null;
}

/**
 * Trigger a browser download for an in-memory Blob or File.
 */
export function triggerBlobDownload(
  blob,
  fileName,
  { doc = document, urlApi = URL, setTimeoutFn = window.setTimeout } = {},
) {
  const objectUrl = urlApi.createObjectURL(blob);
  const link = doc.createElement("a");
  link.href = objectUrl;
  link.download = fileName;
  link.rel = "noopener";
  link.style.display = "none";
  doc.body.appendChild(link);
  link.click();
  doc.body.removeChild(link);
  setTimeoutFn(() => urlApi.revokeObjectURL(objectUrl), 60000);
}
