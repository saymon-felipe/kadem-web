export const DEFAULT_RETRO_PALETTE = Object.freeze({
  bgDeep: '#070612',
  bgMid: '#151234',
  primary: '#8b5cf6',
  secondary: '#38bdf8',
  accent: '#f0abfc',
});

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h / 6) * 360, s, l };
}

function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s / 100));
  const lig = Math.max(0, Math.min(1, l / 100));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = v => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function lerpHex(hexA, hexB, t, alpha = 1) {
  const k = Math.max(0, Math.min(1, t));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * k);
  const g = Math.round(a.g + (b.g - a.g) * k);
  const bl = Math.round(a.b + (b.b - a.b) * k);
  return alpha >= 1 ? `rgb(${r}, ${g}, ${bl})` : `rgba(${r}, ${g}, ${bl}, ${alpha.toFixed(3)})`;
}

export async function extractClientCoverPalette(imageSrc) {
  if (!imageSrc || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 32, 32);
        const { data } = ctx.getImageData(0, 0, 32, 32);
        const buckets = Array.from({ length: 12 }, () => ({ hueSum: 0, weight: 0 }));
        let total = 0;
        for (let i = 0; i < data.length; i += 4) {
          const { h, s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
          if (l < 0.08 || l > 0.92 || s < 0.14) continue;
          const weight = s * Math.max(0.1, 1 - Math.abs(l - 0.52) * 1.4);
          const idx = Math.min(11, Math.floor(h / 30));
          buckets[idx].hueSum += h * weight;
          buckets[idx].weight += weight;
          total += weight;
        }
        if (total <= 0.4) return resolve(null);
        const sorted = buckets.filter(b => b.weight > 0).sort((a, b) => b.weight - a.weight);
        const primaryHue = sorted[0].hueSum / sorted[0].weight;
        const sec = sorted.find((b) => {
          const h = b.hueSum / b.weight;
          const diff = Math.abs(h - primaryHue);
          return Math.min(diff, 360 - diff) >= 35;
        });
        const secondaryHue = sec ? sec.hueSum / sec.weight : (primaryHue + 46) % 360;
        resolve({
          primary: hslToHex(primaryHue, 78, 58),
          secondary: hslToHex(secondaryHue, 74, 56),
          accent: hslToHex(primaryHue, 82, 72),
          bgDeep: hslToHex(primaryHue, 44, 8),
          bgMid: hslToHex(primaryHue, 48, 16),
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = imageSrc;
  });
}

export function createRetrospectiveAudioController({ themeUrl, clipBlobUrl = null, initialVolume = 0.8 } = {}) {
  const bgAudio = new Audio(themeUrl);
  bgAudio.loop = true;
  bgAudio.preload = 'auto';

  let clipAudio = null;
  let clipConnected = false;

  let ctx = null;
  let analyser = null;
  let bgGain = null;
  let clipGain = null;
  let masterGain = null;
  let freqData = null;
  let destroyed = false;
  let muted = false;
  let volume = Math.min(1, Math.max(0, Number(initialVolume) || 0.8));
  let paused = false;
  let inTrackChapter = false;
  let trackChapterDurationMs = 9000;
  let clipFadeTimer = null;
  let smoothedBeat = 0;

  const effectiveMaster = () => (muted ? 0 : volume);

  function attachClipElement(blobUrl) {
    if (!blobUrl || destroyed) return;
    if (clipAudio) {
      clipAudio.pause();
      clipAudio.src = '';
    }
    clipAudio = new Audio(blobUrl);
    clipAudio.loop = false;
    clipAudio.preload = 'auto';
    clipConnected = false;
    wireClipToGraph();
  }

  function wireClipToGraph() {
    if (!clipAudio || clipConnected || !ctx || !clipGain) return;
    try {
      const clipSource = ctx.createMediaElementSource(clipAudio);
      clipSource.connect(clipGain);
      clipConnected = true;
    } catch {
      // ignore if already wired
    }
  }

  if (clipBlobUrl) {
    attachClipElement(clipBlobUrl);
  }

  function ensureGraph() {
    if (ctx || destroyed || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      freqData = new Uint8Array(analyser.frequencyBinCount);

      masterGain = ctx.createGain();
      masterGain.gain.value = effectiveMaster();

      bgGain = ctx.createGain();
      bgGain.gain.value = 0;

      clipGain = ctx.createGain();
      clipGain.gain.value = 0;

      const bgSource = ctx.createMediaElementSource(bgAudio);
      bgSource.connect(bgGain);
      bgGain.connect(analyser);

      clipGain.connect(analyser);
      wireClipToGraph();

      analyser.connect(masterGain);
      masterGain.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }

  function rampGain(gainNode, audioEl, target, durationSec) {
    if (gainNode && ctx) {
      const now = ctx.currentTime;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(gainNode.gain.value, now);
      gainNode.gain.linearRampToValueAtTime(target, now + durationSec);
      return;
    }
    if (audioEl) {
      audioEl.volume = Math.min(1, Math.max(0, target * effectiveMaster()));
    }
  }

  async function playClipNow(durationMs) {
    if (!clipAudio || destroyed || !inTrackChapter) return;
    ensureGraph();
    if (ctx?.state === 'suspended') await ctx.resume().catch(() => {});
    wireClipToGraph();

    rampGain(bgGain, bgAudio, 0, 0.85);
    clipAudio.currentTime = 0;
    if (!paused) {
      await clipAudio.play().catch(() => {});
    }
    rampGain(clipGain, clipAudio, 0.92, 0.85);

    const fadeOutDelay = Math.max(800, durationMs - 1000);
    window.clearTimeout(clipFadeTimer);
    clipFadeTimer = window.setTimeout(() => {
      if (!destroyed && inTrackChapter) {
        rampGain(clipGain, clipAudio, 0, 0.95);
      }
    }, fadeOutDelay);
  }

  return {
    async start() {
      if (destroyed) return;
      ensureGraph();
      if (ctx?.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      bgAudio.currentTime = 0;
      await bgAudio.play().catch(() => {});
      rampGain(bgGain, bgAudio, 0.65, 1.3);
    },

    setClipBlobUrl(blobUrl) {
      if (!blobUrl || destroyed) return;
      attachClipElement(blobUrl);
      if (inTrackChapter && !paused) {
        void playClipNow(trackChapterDurationMs);
      }
    },

    async enterTrackChapter(durationMs = 9000) {
      if (destroyed) return;
      inTrackChapter = true;
      trackChapterDurationMs = durationMs;
      window.clearTimeout(clipFadeTimer);
      if (!clipAudio) return;
      await playClipNow(durationMs);
    },

    leaveTrackChapter() {
      if (destroyed || !inTrackChapter) return;
      inTrackChapter = false;
      window.clearTimeout(clipFadeTimer);
      if (clipAudio) {
        rampGain(clipGain, clipAudio, 0, 0.45);
        window.setTimeout(() => {
          if (!inTrackChapter && !destroyed && clipAudio) clipAudio.pause();
        }, 480);
      }
      if (!paused) {
        bgAudio.play().catch(() => {});
        rampGain(bgGain, bgAudio, 0.65, 0.85);
      }
    },

    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (destroyed) return;
      if (paused) {
        bgAudio.pause();
        clipAudio?.pause();
        if (ctx?.state === 'running') ctx.suspend().catch(() => {});
      } else {
        if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
        if (inTrackChapter && clipAudio) {
          clipAudio.play().catch(() => {});
        } else {
          bgAudio.play().catch(() => {});
        }
      }
    },

    setVolume(nextVolume) {
      const clamped = Math.min(1, Math.max(0, Number(nextVolume) || 0));
      volume = clamped;
      muted = clamped <= 0.001;
      if (destroyed) return;
      if (masterGain && ctx) {
        rampGain(masterGain, null, effectiveMaster(), 0.08);
      } else {
        bgAudio.muted = muted;
        bgAudio.volume = 0.65 * effectiveMaster();
        if (clipAudio) {
          clipAudio.muted = muted;
          clipAudio.volume = 0.92 * effectiveMaster();
        }
      }
    },

    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      if (destroyed) return;
      if (masterGain && ctx) {
        rampGain(masterGain, null, effectiveMaster(), 0.2);
      } else {
        bgAudio.muted = muted;
        if (clipAudio) clipAudio.muted = muted;
      }
    },

    isMuted() {
      return muted;
    },

    sampleBeatEnergy(timeMs = performance.now()) {
      if (paused || muted || !analyser || !freqData) {
        const gentle = 0.22 + 0.14 * Math.sin(timeMs * 0.0042);
        smoothedBeat += (gentle - smoothedBeat) * 0.12;
        return smoothedBeat;
      }
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      const bins = Math.min(10, freqData.length);
      for (let i = 1; i < bins; i += 1) sum += freqData[i];
      const avg = sum / Math.max(1, bins - 1) / 255;
      const normalized = Math.min(1, Math.max(0, (avg - 0.16) / 0.62));
      const coeff = normalized > smoothedBeat ? 0.38 : 0.15;
      smoothedBeat += (normalized - smoothedBeat) * coeff;
      return smoothedBeat;
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      window.clearTimeout(clipFadeTimer);
      bgAudio.pause();
      bgAudio.src = '';
      if (clipAudio) {
        clipAudio.pause();
        clipAudio.src = '';
      }
      ctx?.close().catch(() => {});
      ctx = null;
    },
  };
}
