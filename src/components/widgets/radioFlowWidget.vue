<template>
  <div class="radio-flow-widget glass">
    <div class="widget-header">
      <div class="widget-cover">
        <img :src="active_cover" alt="Capa" />
      </div>

      <div class="radio-info">
        <span class="music-title" :title="decode_html_entities(active_media?.title)">
          {{ decode_html_entities(active_media?.title) || (is_podcast ? "Nenhum podcast tocando" : "Nenhuma música tocando") }}
        </span>

        <div class="tags-container">
          <span class="context-pill" :class="{ podcast: is_podcast }">
            <font-awesome-icon :icon="is_podcast ? 'podcast' : 'music'" />
            {{ is_podcast ? 'Podcast' : 'Música' }}
          </span>
          <span
            class="playlist-tag"
            v-if="active_subtitle"
            :title="decode_html_entities(active_subtitle)"
          >
            {{ decode_html_entities(active_subtitle) }}
          </span>
          <button
            v-if="can_switch_context"
            type="button"
            class="switch-context-btn"
            @click="switch_context"
            :title="is_podcast ? 'Alternar para Músicas' : 'Alternar para Podcasts'"
          >
            <font-awesome-icon :icon="is_podcast ? 'music' : 'podcast'" />
            {{ is_podcast ? 'Músicas' : 'Podcasts' }}
          </button>
        </div>

        <button
          type="button"
          class="open-radio-link"
          @click="focus_radio_flow"
          title="Abrir e focar o Radio Flow"
        >
          <font-awesome-icon icon="up-right-from-square" />
          Abrir Radio Flow
        </button>
      </div>
    </div>

    <div class="progress-section">
      <input
        type="range"
        min="0"
        :max="duration"
        v-model="ui_current_time"
        @input="on_seek_input"
        @change="on_seek_change"
        class="slider widget-progress-slider"
        :style="progress_style"
        step="0.1"
        :disabled="is_seek_disabled"
      />
      <div class="time-display">
        <span class="time-text">{{ formatted_current_time }}</span>
        <span class="time-text">{{ formatted_duration }}</span>
      </div>
    </div>

    <div class="controls">
      <button
        type="button"
        class="control-btn prev"
        @click="is_podcast ? skip_relative(-15) : prev()"
        :title="is_podcast ? 'Voltar 15s' : 'Anterior'"
        :disabled="is_disabled_controls"
      >
        <font-awesome-icon :icon="is_podcast ? 'rotate-left' : 'backward-step'" />
      </button>

      <button
        type="button"
        class="play-btn"
        @click="handle_play_interaction"
        :title="is_playing ? 'Pausar' : 'Tocar'"
        :disabled="is_disabled_controls"
      >
        <font-awesome-icon :icon="is_playing ? 'pause' : 'play'" />
      </button>

      <button
        type="button"
        class="control-btn next"
        @click="is_podcast ? skip_relative(15) : next()"
        :title="is_podcast ? 'Avançar 15s' : 'Próxima'"
        :disabled="is_disabled_controls"
      >
        <font-awesome-icon :icon="is_podcast ? 'rotate-right' : 'forward-step'" />
      </button>
    </div>
  </div>
</template>

<script>
import { mapState } from "pinia";
import { usePlayerStore } from "@/stores/player";
import defaultMusicCover from "@/assets/images/kadem-default-music.jpg";
import { decode_html_entities } from "@/utils/string_helpers";
import { radioFlowApi } from "@/services/radioFlowApi";

export default {
  data() {
    return {
      ui_current_time: 0,
      timer_interval: null,
      is_dragging: false,
      is_starting_playback: false,
      defaultMusicCover: defaultMusicCover,
      duration: 0,
    };
  },
  beforeUnmount() {
    if (this.timer_interval) clearInterval(this.timer_interval);
  },
  computed: {
    ...mapState(usePlayerStore, [
      "active_context",
      "active_media",
      "current_music",
      "current_episode",
      "current_playlist",
      "is_playing",
      "is_loading",
      "playback_position",
    ]),
    is_podcast() {
      return this.active_context === "podcast";
    },
    active_cover() {
      return this.active_media?.thumbnail_url || this.active_media?.thumbnail || this.defaultMusicCover;
    },
    active_subtitle() {
      if (this.is_podcast) return this.current_episode?.show_title || this.current_episode?.channel || "Podcast";
      return this.current_playlist?.name || this.current_music?.channel || "";
    },
    can_switch_context() {
      return this.is_podcast ? !!this.current_music : !!this.current_episode;
    },
    is_disabled_controls() {
      return !this.active_media || this.is_loading || this.is_starting_playback;
    },
    is_seek_disabled() {
      return this.is_disabled_controls || this.duration <= 0;
    },
    is_disabled() {
      return !this.active_media;
    },
    progress_style() {
      const percent =
        this.duration > 0 ? (this.ui_current_time / this.duration) * 100 : 0;
      return { backgroundSize: `${percent}% 100%` };
    },
    formatted_current_time() {
      return this.format_seconds_to_time(this.ui_current_time);
    },
    formatted_duration() {
      return this.format_seconds_to_time(this.duration);
    },
  },
  watch: {
    active_media: {
      handler(newVal) {
        if (newVal) {
          this.ui_current_time = Number(this.playback_position) || 0;
          this.duration = newVal.duration_seconds || 0;
        } else {
          this.ui_current_time = 0;
          this.duration = 0;
        }
      },
      immediate: true,
    },
    playback_position: {
      handler(position) {
        if (!this.is_dragging && Number.isFinite(Number(position))) {
          this.ui_current_time = Number(position);
        }
      },
      immediate: true,
    },
  },
  mounted: function () {
    this.start_ticker();
  },
  methods: {
    decode_html_entities,
    focus_radio_flow() {
      radioFlowApi.focus();
    },
    async handle_play_interaction() {
      if (this.is_loading) return;

      this.is_starting_playback = true;
      try {
        await radioFlowApi.toggle();
      } finally {
        this.is_starting_playback = false;
      }
    },

    handle_seek(event) {
      radioFlowApi.seek(Number(event.target.value));
    },
    on_seek_input() {
      this.is_dragging = true;
    },
    on_seek_change() {
      radioFlowApi.seek(this.ui_current_time);
      this.is_dragging = false;
    },
    next() {
      return radioFlowApi.next();
    },
    prev() {
      return radioFlowApi.previous();
    },
    skip_relative(seconds) {
      return radioFlowApi.skip_relative(seconds);
    },
    switch_context() {
      return radioFlowApi.resume_context(this.is_podcast ? "music" : "podcast");
    },

    start_ticker() {
      this.timer_interval = setInterval(() => {
        if (!this.is_dragging && this.is_playing) {
          this.ui_current_time = radioFlowApi.get_current_time();
          if (this.duration === 0 || isNaN(this.duration)) {
            this.duration = radioFlowApi.get_duration();
          }
        }
      }, 500);
    },
  },
};
</script>

<style scoped>
.radio-flow-widget {
  width: 100%;
  max-width: 800px;
  padding: var(--space-7);
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  position: relative;
  overflow: hidden;
  color: var(--deep-blue);
}

.radio-flow-widget::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.2);
  pointer-events: none;
  z-index: 0;
}

.radio-flow-widget > * {
  position: relative;
  z-index: 1;
}

.widget-header {
  display: flex;
  gap: var(--space-5);
  align-items: center;
}

.widget-cover {
  width: 100px;
  height: 100px;
  flex-shrink: 0;
  border-radius: var(--radius-md);
  overflow: hidden;
  box-shadow: 0 5px 15px rgba(0, 0, 0, 0.3);
}

.widget-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.radio-info {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--space-2);
  flex-grow: 1;
  overflow: hidden;
}

.open-radio-link {
  align-items: center;
  align-self: flex-start;
  background: none;
  border: 0;
  color: var(--deep-blue);
  cursor: pointer;
  display: inline-flex;
  font-size: 0.8rem;
  font-weight: 600;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.open-radio-link:hover,
.open-radio-link:focus-visible {
  color: var(--color-info);
}

.music-title {
  font-size: var(--fontsize-md);
  font-weight: 700;
  color: var(--white);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
  color: var(--deep-blue);
}

.tags-container {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.context-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 0.72rem;
  font-weight: 700;
  background: var(--blue);
  color: #fff;
}

.context-pill.podcast {
  background: var(--ai-accent);
}

.switch-context-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 0.72rem;
  font-weight: 600;
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-primary);
  cursor: pointer;
}

.switch-context-btn:hover {
  background: var(--surface-3);
}

.playlist-tag {
  background-color: var(--gray-700);
  color: var(--gray-100);
  padding: 4px var(--space-3);
  border-radius: var(--radius-sm);
  font-size: 0.75rem;
  font-weight: 500;
  white-space: nowrap;
  backdrop-filter: blur(4px);
}

.progress-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-top: var(--space-2);
}

.widget-progress-slider {
  box-sizing: border-box;
  margin: 0;
  touch-action: pan-y;
  width: 100%;
}

.time-text {
  font-size: 0.75rem;
  color: var(--deep-blue);
  min-width: 35px;
  font-weight: 500;

  &:last-child {
    text-align: right;
  }
}

.time-display {
  display: flex;
  justify-content: space-between;
}

.controls {
  display: grid;
  grid-template-columns: minmax(48px, 1fr) 60px minmax(48px, 1fr);
  align-items: center;
  margin-top: var(--space-2);
  padding: 0;
}

.control-btn {
  background: none;
  border: none;
  color: var(--deep-blue);
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 1.2rem;
  width: 48px;
  height: 48px;
  padding: 0;
  display: grid;
  place-items: center;
  opacity: 1;
}

.control-btn.prev {
  grid-column: 1;
  justify-self: start;
}

.control-btn.next {
  grid-column: 3;
  justify-self: end;
}

.control-btn.secondary {
  color: var(--gray-300);
  font-size: 1rem;
  opacity: 0.6;
}

.control-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.control-btn:hover:not(:disabled) {
  transform: scale(1.1);
}

.play-btn {
  grid-column: 2;
  justify-self: center;
  width: 60px;
  height: 60px;
  border-radius: var(--radius-full);
  background: var(--deep-blue);
  color: var(--white);
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.6rem;
  cursor: pointer;
  box-shadow: 0 0 20px rgba(255, 255, 255, 0.2);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.play-btn svg {
  margin-left: 2px;
}

.play-btn:hover:not(:disabled) {
  transform: scale(1.05);
  box-shadow: 0 0 25px rgba(255, 255, 255, 0.3);
}

.play-btn:active {
  transform: scale(0.95);
}

@media (max-width: 400px) {
  .radio-flow-widget {
    padding: var(--space-5);
  }

  .widget-cover {
    width: 80px;
    height: 80px;
  }

  .play-btn {
    width: 50px;
    height: 50px;
    font-size: 1.3rem;
  }
}
</style>
