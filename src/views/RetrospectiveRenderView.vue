<template>
  <div class="retro-render-page">
    <RadioRetrospective
      v-if="active && payload"
      ref="retro"
      render-mode
      :year="payload.year"
      :statistics="payload.statistics"
      :user-name="payload.userName || ''"
      :user-avatar="payload.userAvatar || ''"
      :cover-for-track="coverForTrack"
      :can-play-track="() => false"
      :track-palette="payload.trackPalette || resolvedPalette"
      :clip-available="Boolean(payload.clipAvailable)"
      :beat-sampler="beatSampler"
    />
  </div>
</template>

<script>
import RadioRetrospective from '@/components/radio/RadioRetrospective.vue';
import kadem_default_music from '@/assets/images/kadem-default-music.jpg';
import kadem_default_account from '@/assets/images/kadem-default-account.jpg';
import kademLogo from '@/assets/images/kadem-logo-branco.png';
import { extractClientCoverPalette } from '@/utils/retrospectiveAudio';

function preloadImage(src) {
  if (!src) return Promise.resolve();
  const img = new Image();
  img.src = src;
  return img.decode().catch(() => {});
}

export default {
  name: 'RetrospectiveRenderView',
  components: { RadioRetrospective },
  data() {
    return {
      active: false,
      payload: null,
      resolvedPalette: null,
      ready: null,
    };
  },
  created() {
    window.__retroRender = {
      preloaded: false,
      error: null,
      mount: () => this.mount(),
    };
  },
  mounted() {
    this.ready = this.prepare();
  },
  methods: {
    waitForPayload() {
      return new Promise((resolve) => {
        const check = () => {
          if (window.__KADEM_RETRO_RENDER__) resolve(window.__KADEM_RETRO_RENDER__);
          else setTimeout(check, 50);
        };
        check();
      });
    },
    async prepare() {
      try {
        const payload = await this.waitForPayload();
        this.payload = payload;

        const tracks = Array.isArray(payload.statistics?.tracks) ? payload.statistics.tracks : [];
        const topCover = tracks[0] ? this.coverForTrack(tracks[0]) : '';
        if (!payload.trackPalette && topCover) {
          this.resolvedPalette = await extractClientCoverPalette(topCover).catch(() => null);
        }

        const urls = [payload.userAvatar, kadem_default_account, kadem_default_music, kademLogo, topCover];
        await Promise.all([...new Set(urls.filter(Boolean))].map(preloadImage));
        await Promise.all([...document.fonts].map((font) => font.load().catch(() => {})));
        await document.fonts.ready;
        window.__retroRender.preloaded = true;
      } catch (error) {
        window.__retroRender.error = String(error?.message || error);
      }
    },
    async mount() {
      try {
        await this.ready;
        if (!this.payload) throw new Error('Payload de renderização indisponível.');
        this.active = true;
        await this.$nextTick();
        await Promise.all(Array.from(document.images, (img) => img.decode().catch(() => {})));
        await document.fonts.ready;
        const retro = this.$refs.retro;
        if (!retro) throw new Error('RadioRetrospective não foi montado.');
        return retro.getRenderTimeline();
      } catch (error) {
        window.__retroRender.error = String(error?.message || error);
        throw error;
      }
    },
    coverForTrack(track) {
      return track.thumbnail || (track.source === 'youtube' && track.youtube_id
        ? `https://img.youtube.com/vi/${track.youtube_id}/mqdefault.jpg`
        : kadem_default_music);
    },
    beatSampler(timestamp) {
      if (typeof window.__retroBeat === 'function') return window.__retroBeat(timestamp);
      return 0.22 + 0.14 * Math.sin(timestamp * 0.0042);
    },
  },
};
</script>

<style scoped>
.retro-render-page {
  position: fixed;
  inset: 0;
  background: #000;
  overflow: hidden;
}
</style>
