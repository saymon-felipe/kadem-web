<template>
  <div class="radio-player-dock-root">
    <!-- MODO PHONE: MINI-PLAYER COMPACTO (64px) -->
    <div
      v-if="isPhone"
      class="mini-player glass"
      role="region"
      aria-label="Mini player"
    >
      <div class="mini-progress-track" aria-hidden="true">
        <div
          class="mini-progress-fill"
          :style="{ width: `${progressPercent}%` }"
        ></div>
      </div>

      <div class="mini-player-row">
        <div
          class="mini-media-trigger"
          role="button"
          tabindex="0"
          aria-label="Abrir tela Tocando Agora"
          @click="$emit('open-now-playing')"
          @keydown.enter.prevent="$emit('open-now-playing')"
          @keydown.space.prevent="$emit('open-now-playing')"
        >
          <Transition name="cover-swap" mode="out-in">
            <img
              :key="activeMediaKey"
              :src="coverUrl"
              :alt="mediaTitle"
              class="mini-cover"
            />
          </Transition>
          <Transition name="track-meta-swap" mode="out-in">
            <div :key="activeMediaKey" class="mini-meta">
              <div class="mini-title-row">
                <strong class="mini-title">{{ mediaTitle }}</strong>
                <YoutubePlaybackBadge
                  v-if="hasMedia && player.player_mode === 'youtube'"
                  compact
                  placement="top"
                />
              </div>
              <small class="mini-subtitle">{{ mediaSubtitle }}</small>
            </div>
          </Transition>
        </div>

        <div class="mini-controls">
          <template v-if="isPodcast">
            <button
              type="button"
              class="dock-icon-btn"
              :disabled="!hasMedia"
              aria-label="Voltar 15 segundos"
              title="Voltar 15s"
              @click.stop="player.skip_relative(-15)"
            >
              <font-awesome-icon :icon="faRotateLeft" />
            </button>
            <button
              type="button"
              class="dock-play-btn is-compact"
              :disabled="!hasMedia || player.is_loading"
              :aria-label="player.is_playing ? 'Pausar' : 'Reproduzir'"
              @click.stop="togglePlay"
            >
              <font-awesome-icon
                :icon="player.is_loading ? faSpinner : player.is_playing ? faPause : faPlay"
                :spin="player.is_loading"
              />
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              class="dock-play-btn is-compact"
              :disabled="!hasMedia || player.is_loading"
              :aria-label="player.is_playing ? 'Pausar' : 'Reproduzir'"
              @click.stop="togglePlay"
            >
              <font-awesome-icon
                :icon="player.is_loading ? faSpinner : player.is_playing ? faPause : faPlay"
                :spin="player.is_loading"
              />
            </button>
            <button
              type="button"
              class="dock-icon-btn"
              :disabled="!hasMedia"
              aria-label="Próxima faixa"
              title="Próxima"
              @click.stop="player.next()"
            >
              <font-awesome-icon :icon="faForwardStep" />
            </button>
          </template>
        </div>
      </div>
    </div>

    <!-- MODO DESKTOP / COMPACT: DOCK COMPLETO (84px) -->
    <div
      v-else
      class="desktop-dock glass"
      role="region"
      aria-label="Controles de reprodução"
    >
      <!-- ESQUERDA: MÍDIA + CONTEXTO + REAÇÃO/SALVAR -->
      <div class="dock-left">
        <Transition name="cover-swap" mode="out-in">
          <img
            :key="activeMediaKey"
            :src="coverUrl"
            :alt="mediaTitle"
            class="dock-cover"
          />
        </Transition>

        <div class="dock-meta">
          <Transition name="track-meta-swap" mode="out-in">
            <div :key="activeMediaKey" class="dock-text-swap">
              <strong class="dock-title" :title="mediaTitle">{{ mediaTitle }}</strong>

              <button
                type="button"
                class="dock-subtitle-btn"
                :disabled="!hasMedia"
                :title="mediaSubtitle"
                @click="handleSubtitleClick"
              >
                {{ mediaSubtitle }}
              </button>
            </div>
          </Transition>

          <div class="dock-badges-row">
            <button
              type="button"
              class="context-badge"
              :class="{ 'is-podcast': isPodcast, 'is-switchable': canSwitchContext }"
              :title="contextBadgeTitle"
              @click="handleContextBadgeClick"
            >
              <font-awesome-icon :icon="isPodcast ? faPodcast : faMusic" />
              <span>{{ isPodcast ? 'Podcast' : 'Música' }}</span>
            </button>
            <button
              v-if="isPodcast && player.current_episode"
              type="button"
              class="save-episode-btn"
              :class="{ 'is-saved': isEpisodeSaved }"
              :title="isEpisodeSaved ? 'Remover dos salvos' : 'Salvar episódio'"
              :aria-pressed="isEpisodeSaved"
              @click="podcasts.toggleSaveEpisode(player.current_episode)"
            >
              <font-awesome-icon :icon="faBookmark" />
              <span>{{ isEpisodeSaved ? 'Salvo' : 'Salvar' }}</span>
            </button>
            <YoutubePlaybackBadge
              v-if="hasMedia && player.player_mode === 'youtube'"
              placement="top"
            />
          </div>
        </div>

        <div v-if="!isPodcast && player.current_music" class="dock-inline-action">
          <TrackReaction :track="player.current_music" />
        </div>
      </div>

      <!-- CENTRO: CONTROLES ADAPTATIVOS + PROGRESSO -->
      <div class="dock-center">
        <Transition name="fade-switch" mode="out-in">
          <div v-if="!isPodcast" key="music-controls" class="transport-row">
            <button
              type="button"
              class="dock-icon-btn"
              :class="{ 'is-active': player.is_shuffle }"
              :disabled="!hasMedia"
              aria-label="Ordem aleatória"
              title="Aleatório"
              @click="player.toggle_shuffle()"
            >
              <font-awesome-icon :icon="faShuffle" />
            </button>

            <button
              type="button"
              class="dock-icon-btn"
              :disabled="!hasMedia"
              aria-label="Anterior"
              title="Anterior"
              @click="player.prev()"
            >
              <font-awesome-icon :icon="faBackwardStep" />
            </button>

            <button
              type="button"
              class="dock-play-btn"
              :disabled="!hasMedia || player.is_loading"
              :aria-label="player.is_playing ? 'Pausar' : 'Reproduzir'"
              @click="togglePlay"
            >
              <font-awesome-icon
                :icon="player.is_loading ? faSpinner : player.is_playing ? faPause : faPlay"
                :spin="player.is_loading"
              />
            </button>

            <button
              type="button"
              class="dock-icon-btn"
              :disabled="!hasMedia"
              aria-label="Próxima"
              title="Próxima"
              @click="player.next()"
            >
              <font-awesome-icon :icon="faForwardStep" />
            </button>

            <button
              type="button"
              class="dock-icon-btn"
              :class="{ 'is-active': player.autoplay_music_radio }"
              :disabled="!hasMedia || startingRadio"
              :aria-pressed="player.autoplay_music_radio"
              aria-label="Alternar Rádio Infinita"
              :title="player.autoplay_music_radio ? 'Rádio Infinita ativada (clique para desativar)' : 'Ativar Rádio Infinita'"
              @click="handleStartMusicRadio"
            >
              <font-awesome-icon
                :icon="startingRadio ? faSpinner : faInfinity"
                :spin="startingRadio"
              />
            </button>
          </div>

          <div v-else key="podcast-controls" class="transport-row">
            <!-- Velocidade -->
            <div ref="speedPopoverWrap" class="popover-anchor">
              <button
                type="button"
                class="speed-pill-btn"
                :class="{ 'is-active': showSpeedPopover || isCustomPlaybackRate }"
                :disabled="!hasMedia"
                :title="`Velocidade de reprodução (${formatRate(player.podcast_playback_rate)}x)`"
                @click.stop="togglePopover('speed')"
              >
                <font-awesome-icon :icon="faGaugeHigh" />
                <span v-if="isCustomPlaybackRate">{{ formatRate(player.podcast_playback_rate) }}x</span>
              </button>

              <div class="popover-positioner is-centered">
                <Transition name="popup-anim">
                  <div v-if="showSpeedPopover" class="dock-popover speed-popover glass" role="menu">
                    <button
                      v-for="rate in playbackRates"
                      :key="rate"
                      type="button"
                      class="popover-option"
                      :class="{ 'is-selected': Number(player.podcast_playback_rate) === rate }"
                      @click="selectRate(rate)"
                    >
                      <span>{{ rate }}x</span>
                      <font-awesome-icon v-if="Number(player.podcast_playback_rate) === rate" :icon="faCheck" />
                    </button>
                  </div>
                </Transition>
              </div>
            </div>

            <button
              type="button"
              class="dock-icon-btn"
              :disabled="!hasMedia"
              aria-label="Voltar 15 segundos"
              title="Voltar 15s"
              @click="player.skip_relative(-15)"
            >
              <font-awesome-icon :icon="faRotateLeft" />
            </button>

            <button
              type="button"
              class="dock-play-btn"
              :disabled="!hasMedia || player.is_loading"
              :aria-label="player.is_playing ? 'Pausar' : 'Reproduzir'"
              @click="togglePlay"
            >
              <font-awesome-icon
                :icon="player.is_loading ? faSpinner : player.is_playing ? faPause : faPlay"
                :spin="player.is_loading"
              />
            </button>

            <button
              type="button"
              class="dock-icon-btn"
              :disabled="!hasMedia"
              aria-label="Avançar 15 segundos"
              title="Avançar 15s"
              @click="player.skip_relative(15)"
            >
              <font-awesome-icon :icon="faRotateRight" />
            </button>

            <!-- Sleep Timer -->
            <div ref="sleepPopoverWrap" class="popover-anchor">
              <button
                type="button"
                class="dock-icon-btn sleep-btn"
                :class="{ 'is-active': !!player.sleep_timer_mode || showSleepPopover }"
                :disabled="!hasMedia"
                aria-label="Sleep Timer"
                :title="sleepTimerLabel"
                @click.stop="togglePopover('sleep')"
              >
                <font-awesome-icon :icon="faMoon" />
              </button>

              <div class="popover-positioner is-centered">
                <Transition name="popup-anim">
                  <div v-if="showSleepPopover" class="dock-popover sleep-popover glass" role="menu">
                    <div class="popover-header">Sleep Timer</div>
                    <button
                      v-for="opt in sleepOptions"
                      :key="String(opt.value)"
                      type="button"
                      class="popover-option"
                      :class="{ 'is-selected': isSleepSelected(opt.value) }"
                      @click="selectSleepTimer(opt.value)"
                    >
                      <span>{{ opt.label }}</span>
                      <font-awesome-icon v-if="isSleepSelected(opt.value)" :icon="faCheck" />
                    </button>
                  </div>
                </Transition>
              </div>
            </div>
          </div>
        </Transition>

        <!-- Barra de progresso -->
        <div class="progress-row">
          <span class="time-label">{{ formattedCurrentTime }}</span>

          <div class="progress-slider-col">
            <input
              type="range"
              min="0"
              :max="duration || 0"
              step="1"
              :value="uiCurrentTime"
              :disabled="!hasMedia || player.is_loading"
              class="dock-range"
              :style="progressStyle"
              aria-label="Progresso da reprodução"
              @input="onSeekInput"
              @change="onSeekChange"
            />
            <div
              v-if="isPodcast && chapterMarkers.length > 0"
              class="chapter-markers-bar"
              aria-label="Marcadores de capítulos"
            >
              <button
                v-for="(ch, idx) in chapterMarkers"
                :key="`${ch.start_seconds}-${idx}`"
                type="button"
                class="chapter-dot"
                :style="{ left: `${ch.pct}%` }"
                :title="`${formatTime(ch.start_seconds)} — ${decode_html_entities(ch.title)}`"
                @click="player.seek_to(Number(ch.start_seconds))"
              ></button>
            </div>
          </div>

          <span class="time-label">{{ formattedDuration }}</span>
        </div>
      </div>

      <!-- DIREITA: FERRAMENTAS + VOLUME -->
      <div class="dock-right">
        <button
          type="button"
          class="dock-icon-btn"
          :disabled="!hasMedia"
          :title="isPodcast ? 'Capítulos e notas do episódio' : 'Ver letra'"
          :aria-label="isPodcast ? 'Capítulos e notas' : 'Ver letra'"
          @click="handleLyricsOrChaptersClick"
        >
          <font-awesome-icon :icon="isPodcast ? faListUl : faClosedCaptioning" />
        </button>

        <button
          v-if="!isPodcast && radio.hasTrackVideo(player.current_music)"
          type="button"
          class="dock-icon-btn"
          title="Ver vídeo offline"
          aria-label="Ver vídeo offline"
          @click="$emit('open-video')"
        >
          <font-awesome-icon :icon="faFilm" />
        </button>

        <!-- Áudio / EQ popover -->
        <div ref="audioPopoverWrap" class="popover-anchor">
          <button
            type="button"
            class="dock-icon-btn"
            :class="{
              'is-active':
                showAudioPopover ||
                player.audio_settings.enabled ||
                player.normalization_enabled,
            }"
            aria-label="Áudio e equalizador"
            title="Áudio / EQ"
            @click.stop="togglePopover('audio')"
          >
            <font-awesome-icon :icon="faSliders" />
          </button>

          <div class="popover-positioner is-right">
            <Transition name="popup-anim">
              <div v-if="showAudioPopover" class="dock-popover audio-popover glass" @click.stop>
                <div class="popover-header">Áudio e Equalização</div>

                <div class="audio-popover-row">
                  <div class="audio-popover-label">
                    <strong>Normalizar volume</strong>
                    <small>{{ normalizationStatusText }}</small>
                  </div>
                  <NormalizationToggle
                    :enabled="player.normalization_enabled"
                    :status="player.normalization_status"
                    :detail="player.normalization_detail"
                    @toggle="player.set_normalization_enabled"
                  />
                </div>

                <div class="audio-popover-row">
                  <div class="audio-popover-label">
                    <strong>Equalizador</strong>
                    <small>{{ eqStatusText }}</small>
                  </div>
                  <button
                    type="button"
                    class="open-eq-btn"
                    @click="openFullAudioSettings"
                  >
                    Abrir EQ
                  </button>
                </div>
              </div>
            </Transition>
          </div>
        </div>

        <button
          type="button"
          class="dock-icon-btn"
          :class="{ 'is-active': pipIsActive }"
          :disabled="!player.is_playing || !hasMedia"
          :title="pipIsActive ? 'Fechar Mini Player (PiP)' : 'Abrir Mini Player (PiP)'"
          aria-label="Picture-in-Picture"
          @click="handlePipToggle"
        >
          <font-awesome-icon :icon="faUpRightFromSquare" />
        </button>

        <button
          type="button"
          class="dock-icon-btn"
          :class="{ 'is-active': drawerOpen }"
          title="Fila e detalhes"
          aria-label="Alternar painel lateral de fila"
          @click="$emit('toggle-drawer')"
        >
          <font-awesome-icon :icon="faBars" />
        </button>

        <div class="volume-group">
          <button
            type="button"
            class="dock-icon-btn"
            :aria-label="uiVolume === 0 ? 'Desmutar' : 'Mutar'"
            :title="uiVolume === 0 ? 'Desmutar' : 'Mutar'"
            @click="toggleMute"
          >
            <font-awesome-icon :icon="volumeIcon" />
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            :value="uiVolume"
            class="dock-range volume-range"
            :style="volumeStyle"
            aria-label="Volume"
            @input="onVolumeInput"
          />
        </div>
      </div>
    </div>

    <AudioSettingsPanel
      v-model="showAudioSettings"
      :settings="player.audio_settings"
      :volume="player.volume"
      :status="player.audio_settings_status"
      :detail="player.audio_settings_detail"
      :normalization-enabled="player.normalization_enabled"
      :normalization-status="player.normalization_status"
      :normalization-detail="player.normalization_detail"
      @settings="player.set_audio_settings"
      @preset="player.set_audio_preset"
      @normalization="player.set_normalization_enabled"
      @volume="handleVolumeChange"
      @reset="player.reset_audio_settings"
      @save="saveAudioSettings"
    />

    <PipManager
      ref="pipManager"
      :current_music="pipMedia"
      :current_playlist="pipPlaylist"
      :is_playing="player.is_playing"
      :current_time="uiCurrentTime"
      :duration="duration"
      :volume="uiVolume"
      @toggle-play="handlePipPlayToggle"
      @set-volume="handleVolumeChange"
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  faBackwardStep,
  faBars,
  faBookmark,
  faCheck,
  faClosedCaptioning,
  faFilm,
  faForwardStep,
  faGaugeHigh,
  faInfinity,
  faListUl,
  faMoon,
  faMusic,
  faPause,
  faPlay,
  faPodcast,
  faRotateLeft,
  faRotateRight,
  faShuffle,
  faSliders,
  faSpinner,
  faUpRightFromSquare,
  faVolumeHigh,
  faVolumeLow,
  faVolumeXmark,
} from '@fortawesome/free-solid-svg-icons';
import { usePlayerStore } from '@/stores/player';
import { useRadioStore } from '@/stores/radio';
import { usePodcastsStore } from '@/stores/podcasts';
import { radioFlowApi } from '@/services/radioFlowApi';
import { decode_html_entities } from '@/utils/string_helpers';
import kademDefaultMusic from '@/assets/images/kadem-default-music.jpg';
import AudioSettingsPanel from '../AudioSettingsPanel.vue';
import YoutubePlaybackBadge from './YoutubePlaybackBadge.vue';
import NormalizationToggle from '../NormalizationToggle.vue';
import TrackReaction from '../TrackReaction.vue';
import PipManager from '../PipManager.vue';

defineProps({
  isPhone: { type: Boolean, default: false },
  drawerOpen: { type: Boolean, default: false },
});

const emit = defineEmits([
  'open-now-playing',
  'toggle-drawer',
  'open-creator',
  'open-show',
  'open-video',
  'open-lyrics',
]);

const player = usePlayerStore();
const radio = useRadioStore();
const podcasts = usePodcastsStore();

const uiCurrentTime = ref(0);
const duration = ref(0);
const uiVolume = ref(player.volume ?? 1);
const lastNonZeroVolume = ref(player.volume > 0 ? player.volume : 0.7);
const isDragging = ref(false);
const startingRadio = ref(false);
const pipIsActive = ref(false);
const showAudioSettings = ref(false);

const showAudioPopover = ref(false);
const showSpeedPopover = ref(false);
const showSleepPopover = ref(false);

const pipManager = ref(null);
const audioPopoverWrap = ref(null);
const speedPopoverWrap = ref(null);
const sleepPopoverWrap = ref(null);

let tickerId = null;

const playbackRates = [0.75, 1, 1.25, 1.5, 1.75, 2];
const sleepOptions = [
  { value: null, label: 'Desligar' },
  { value: 15, label: '15 minutos' },
  { value: 30, label: '30 minutos' },
  { value: 60, label: '60 minutos' },
  { value: 'end_of_episode', label: 'Fim do episódio' },
];

const isPodcast = computed(() => player.active_context === 'podcast');
const activeMedia = computed(() => player.active_media);
const hasMedia = computed(() => Boolean(activeMedia.value));
const activeMediaKey = computed(() => {
  const m = activeMedia.value;
  if (!m) return `empty-${player.active_context}`;
  return `${player.active_context}:${m.id || m.local_id || m.youtube_id || m.external_id || m.title || ''}`;
});

const canSwitchContext = computed(() =>
  isPodcast.value ? Boolean(player.current_music) : Boolean(player.current_episode),
);

const contextBadgeTitle = computed(() => {
  if (!canSwitchContext.value) {
    return isPodcast.value ? 'Modo Podcast' : 'Modo Música';
  }
  return isPodcast.value
    ? 'Alternar para Música'
    : 'Alternar para Podcast';
});

const coverUrl = computed(
  () =>
    activeMedia.value?.thumbnail ||
    activeMedia.value?.artwork_url ||
    activeMedia.value?.show_artwork_url ||
    kademDefaultMusic,
);

const mediaTitle = computed(() => {
  if (!activeMedia.value) {
    return isPodcast.value ? 'Nenhum episódio' : 'Aguardando música';
  }
  return decode_html_entities(activeMedia.value.title) || 'Sem título';
});

const mediaSubtitle = computed(() => {
  if (!activeMedia.value) return 'Rádio Flow';
  if (isPodcast.value) {
    return (
      decode_html_entities(
        activeMedia.value.show_title ||
          activeMedia.value.show_author ||
          activeMedia.value.author,
      ) || 'Podcast'
    );
  }
  return (
    decode_html_entities(activeMedia.value.artist || activeMedia.value.channel) ||
    'Rádio Flow'
  );
});

const isEpisodeSaved = computed(() => {
  const epId = player.current_episode?.id;
  if (!epId) return false;
  return Boolean(podcasts.progressFor(epId)?.is_saved);
});

const progressPercent = computed(() => {
  if (!duration.value || duration.value <= 0) return 0;
  return Math.min(100, Math.max(0, (uiCurrentTime.value / duration.value) * 100));
});

const progressStyle = computed(() => ({
  background: `linear-gradient(to right, var(--blue) 0%, var(--blue) ${progressPercent.value}%, var(--surface-3) ${progressPercent.value}%, var(--surface-3) 100%)`,
}));

const volumeStyle = computed(() => {
  const pct = Math.round(Math.min(1, Math.max(0, uiVolume.value)) * 100);
  return {
    background: `linear-gradient(to right, var(--blue) 0%, var(--blue) ${pct}%, var(--surface-3) ${pct}%, var(--surface-3) 100%)`,
  };
});

const volumeIcon = computed(() => {
  if (uiVolume.value <= 0.01) return faVolumeXmark;
  if (uiVolume.value < 0.5) return faVolumeLow;
  return faVolumeHigh;
});

const formattedCurrentTime = computed(() => formatTime(uiCurrentTime.value));
const formattedDuration = computed(() => formatTime(duration.value));

const chapterMarkers = computed(() => {
  if (!isPodcast.value || !duration.value || duration.value <= 0) return [];
  return (player.active_chapters || [])
    .map((ch) => ({
      ...ch,
      pct: Math.min(100, Math.max(0, (Number(ch.start_seconds) / duration.value) * 100)),
    }))
    .filter((ch) => Number.isFinite(ch.pct));
});

const sleepTimerLabel = computed(() => {
  if (!player.sleep_timer_mode) return 'Sleep Timer';
  if (player.sleep_timer_mode === 'end_of_episode') return 'Sleep: Fim do episódio';
  if (player.sleep_timer_ends_at) {
    const mins = Math.max(1, Math.ceil((player.sleep_timer_ends_at - Date.now()) / 60000));
    return `Sleep: ${mins} min`;
  }
  return 'Sleep Timer ativo';
});

const normalizationStatusText = computed(() => {
  if (player.normalization_status === 'unavailable') return 'Indisponível nesta faixa';
  if (!player.normalization_enabled) return 'Desativada';
  if (player.normalization_status === 'measuring') return 'Analisando volume...';
  return 'Ativa';
});

const eqStatusText = computed(() => {
  if (player.audio_settings_status === 'unavailable') return 'Indisponível (YouTube online)';
  if (!player.audio_settings.enabled) return 'Desativado';
  return player.audio_settings.preset || 'Personalizado';
});

const pipMedia = computed(() => {
  if (isPodcast.value && player.current_episode) {
    return {
      title: player.current_episode.title,
      thumbnail:
        player.current_episode.artwork_url ||
        player.current_episode.show_artwork_url ||
        kademDefaultMusic,
      artist:
        player.current_episode.show_author ||
        player.current_episode.show_title ||
        '',
    };
  }
  return player.current_music || {};
});

const pipPlaylist = computed(() => {
  if (isPodcast.value && player.current_episode) {
    return { name: player.current_episode.show_title || 'Podcast' };
  }
  return player.current_playlist || {};
});

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatRate(rate) {
  const n = Number(rate) || 1;
  return Number.isInteger(n) ? `${n}.0` : String(n);
}

function syncFromPlayer() {
  if (!isDragging.value) {
    const t = player.get_current_time();
    if (Number.isFinite(t) && (player.is_playing || t > 0)) {
      uiCurrentTime.value = t;
    } else if (Number.isFinite(Number(player.playback_position))) {
      uiCurrentTime.value = Number(player.playback_position);
    }
  }
  const d = player.get_duration();
  if (Number.isFinite(d) && d > 0) {
    duration.value = d;
  } else if (activeMedia.value?.duration_seconds) {
    duration.value = Number(activeMedia.value.duration_seconds) || 0;
  }
}

watch(
  () => [activeMedia.value, player.active_context],
  () => {
    uiCurrentTime.value = Number(player.playback_position) || 0;
    duration.value = Number(activeMedia.value?.duration_seconds) || player.get_duration() || 0;
    closeAllPopovers();
  },
  { immediate: true },
);

watch(
  () => player.volume,
  (val) => {
    if (Number.isFinite(Number(val))) {
      uiVolume.value = Number(val);
    }
  },
  { immediate: true },
);

watch(
  () => player.playback_position,
  (pos) => {
    if (!isDragging.value && Number.isFinite(Number(pos))) {
      uiCurrentTime.value = Number(pos);
    }
  },
);

function togglePlay() {
  if (!hasMedia.value || player.is_loading) return;
  return radioFlowApi.toggle();
}

function onSeekInput(event) {
  isDragging.value = true;
  uiCurrentTime.value = Number(event.target.value) || 0;
}

function onSeekChange(event) {
  const target = Number(event.target.value) || 0;
  uiCurrentTime.value = target;
  player.seek_to(target);
  setTimeout(() => {
    isDragging.value = false;
  }, 50);
}

function onVolumeInput(event) {
  const vol = Number(event.target.value);
  handleVolumeChange(vol);
}

function handleVolumeChange(vol) {
  const clamped = Math.min(1, Math.max(0, Number(vol) || 0));
  uiVolume.value = clamped;
  if (clamped > 0) lastNonZeroVolume.value = clamped;
  player.set_volume(clamped);
}

function toggleMute() {
  if (uiVolume.value > 0.01) {
    lastNonZeroVolume.value = uiVolume.value;
    handleVolumeChange(0);
  } else {
    handleVolumeChange(lastNonZeroVolume.value || 0.7);
  }
}

function saveAudioSettings() {
  player.set_audio_settings({});
}

function togglePopover(kind) {
  const nextAudio = kind === 'audio' ? !showAudioPopover.value : false;
  const nextSpeed = kind === 'speed' ? !showSpeedPopover.value : false;
  const nextSleep = kind === 'sleep' ? !showSleepPopover.value : false;
  showAudioPopover.value = nextAudio;
  showSpeedPopover.value = nextSpeed;
  showSleepPopover.value = nextSleep;
}

function closeAllPopovers() {
  showAudioPopover.value = false;
  showSpeedPopover.value = false;
  showSleepPopover.value = false;
}

function openFullAudioSettings() {
  closeAllPopovers();
  showAudioSettings.value = true;
}

function selectRate(rate) {
  player.set_playback_rate(rate);
  showSpeedPopover.value = false;
}

function isSleepSelected(val) {
  if (val === null) return !player.sleep_timer_mode;
  if (val === 'end_of_episode') return player.sleep_timer_mode === 'end_of_episode';
  return false;
}

function selectSleepTimer(val) {
  player.set_sleep_timer(val);
  showSleepPopover.value = false;
}

async function handleContextBadgeClick() {
  if (!canSwitchContext.value) return;
  const target = isPodcast.value ? 'music' : 'podcast';
  await player.switch_context(target, { auto_play: false });
}

function handleSubtitleClick() {
  if (!activeMedia.value) return;
  if (isPodcast.value) {
    const showId = activeMedia.value.show_id || activeMedia.value.show?.id;
    if (showId != null) emit('open-show', String(showId));
    return;
  }
  emit('open-creator', {
    source_type:
      activeMedia.value.source_type ||
      (activeMedia.value.source === 'upload' ? 'upload' : 'youtube'),
    external_id:
      activeMedia.value.creator_id ||
      activeMedia.value.channel_id ||
      activeMedia.value.channel ||
      activeMedia.value.artist ||
      '',
    id: activeMedia.value.creator_id || activeMedia.value.channel_id || null,
    name: decode_html_entities(
      activeMedia.value.artist || activeMedia.value.channel || '',
    ),
    channel: decode_html_entities(activeMedia.value.channel || ''),
    channel_id: activeMedia.value.channel_id || null,
    creator_id: activeMedia.value.creator_id || null,
  });
}

function handleLyricsOrChaptersClick() {
  if (isPodcast.value) {
    emit('toggle-drawer', 'now_playing');
  } else {
    emit('open-lyrics');
  }
}

const isCustomPlaybackRate = computed(() => Math.abs((Number(player.podcast_playback_rate) || 1) - 1) >= 0.01);

async function handleStartMusicRadio() {
  if (startingRadio.value) return;
  startingRadio.value = true;
  try {
    await player.toggle_music_radio();
  } finally {
    startingRadio.value = false;
  }
}

async function handlePipToggle() {
  if (!pipManager.value) return;
  pipIsActive.value = await pipManager.value.toggle_pip();
}

function handlePipPlayToggle(shouldPlay) {
  if (shouldPlay !== player.is_playing) {
    void togglePlay();
  }
}

function handleDocumentClick(event) {
  const target = event.target;
  if (
    audioPopoverWrap.value?.contains(target) ||
    speedPopoverWrap.value?.contains(target) ||
    sleepPopoverWrap.value?.contains(target)
  ) {
    return;
  }
  closeAllPopovers();
}

function handleDocumentKeydown(event) {
  if (event.key === 'Escape') closeAllPopovers();
}

onMounted(() => {
  syncFromPlayer();
  tickerId = setInterval(() => {
    if (!isDragging.value && player.is_playing) {
      const current = player.get_current_time();
      if (Number.isFinite(current)) {
        uiCurrentTime.value = current;
        player.update_playback_position(current);
      }
      const dur = player.get_duration();
      if (Number.isFinite(dur) && dur > 0) {
        duration.value = dur;
      }
    }
  }, 500);

  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleDocumentKeydown);
});

onBeforeUnmount(() => {
  if (tickerId) clearInterval(tickerId);
  document.removeEventListener('click', handleDocumentClick);
  document.removeEventListener('keydown', handleDocumentKeydown);
});
</script>

<style scoped>
.radio-player-dock-root {
  width: 100%;
  flex-shrink: 0;
}

/* ---------------- PHONE MINI-PLAYER (64px) ---------------- */
.mini-player {
  display: flex;
  flex-direction: column;
  min-height: 64px;
  width: 100%;
  overflow: hidden;
  border-radius: var(--radius-md);
}

.mini-progress-track {
  width: 100%;
  height: 3px;
  background: var(--surface-3);
  flex-shrink: 0;
}

.mini-progress-fill {
  height: 100%;
  background: var(--blue);
  transition: width 0.25s linear;
}

.mini-player-row {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  min-width: 0;
}

.mini-media-trigger {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  cursor: pointer;
  border-radius: var(--radius-sm);
  transition: transform var(--transition-fast);
}

.mini-media-trigger:active {
  transform: scale(0.985);
}

.mini-cover {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-xs);
  object-fit: cover;
  flex-shrink: 0;
  background: var(--surface-2);
}

.mini-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mini-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.mini-title {
  font-size: 0.86rem;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-subtitle {
  font-size: 0.74rem;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-controls {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
}

/* ---------------- DESKTOP DOCK (84px) ---------------- */
.desktop-dock {
  display: grid;
  grid-template-columns: minmax(220px, 1fr) minmax(300px, 2fr) minmax(220px, 1fr);
  align-items: center;
  gap: var(--space-4);
  min-height: 84px;
  padding: var(--space-2) var(--space-4);
  width: 100%;
}

.dock-left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}

.dock-cover {
  width: 52px;
  height: 52px;
  border-radius: var(--radius-sm);
  object-fit: cover;
  flex-shrink: 0;
  background: var(--surface-2);
  box-shadow: var(--shadow-xs);
}

.dock-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dock-text-swap {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.cover-swap-enter-active,
.cover-swap-leave-active {
  transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.cover-swap-enter-from {
  opacity: 0;
  transform: scale(0.88);
}

.cover-swap-leave-to {
  opacity: 0;
  transform: scale(1.06);
}

.track-meta-swap-enter-active,
.track-meta-swap-leave-active {
  transition: opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.track-meta-swap-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.track-meta-swap-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.dock-title-line {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.dock-title {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.context-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--surface-2);
  color: var(--blue);
  font-size: 0.68rem;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: default;
  transition:
    background var(--transition-fast),
    transform var(--transition-fast);
}

.context-badge.is-podcast {
  color: var(--ai-accent);
}

.context-badge.is-switchable {
  cursor: pointer;
}

.context-badge.is-switchable:hover {
  background: var(--surface-3);
}

.context-badge.is-switchable:active {
  transform: scale(0.94);
}

.dock-subtitle-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--text-muted);
  font-size: 0.76rem;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.dock-subtitle-btn:hover:not(:disabled) {
  color: var(--text-primary);
  text-decoration: underline;
}

.dock-subtitle-btn:disabled {
  cursor: default;
}

.dock-badges-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  min-width: 0;
}

.dock-inline-action {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.dock-inline-action :deep(.track-reaction) {
  opacity: 1;
  pointer-events: auto;
}

.save-episode-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 0.68rem;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.save-episode-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.save-episode-btn:active {
  transform: scale(0.94);
}

.save-episode-btn.is-saved {
  color: var(--amber);
  background: var(--amber-high);
}

/* ---------------- CENTRO ---------------- */
.dock-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-width: 0;
}

.transport-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
}

.dock-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-pill);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  display: grid;
  place-items: center;
  font-size: 0.92rem;
  cursor: pointer;
  flex-shrink: 0;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.dock-icon-btn:hover:not(:disabled) {
  background: var(--surface-2);
  color: var(--text-primary);
}

.dock-icon-btn:active:not(:disabled) {
  transform: scale(0.94);
}

.dock-icon-btn.is-active {
  color: var(--blue);
}

.dock-icon-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.dock-play-btn {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--deep-blue);
  color: var(--white);
  display: grid;
  place-items: center;
  font-size: 0.95rem;
  cursor: pointer;
  flex-shrink: 0;
  box-shadow: var(--shadow-card);
  transition: transform var(--transition-fast), filter var(--transition-fast);
}

[data-theme='dark'] .dock-play-btn {
  background: var(--blue);
  color: #ffffff;
}

.dock-play-btn.is-compact {
  width: 36px;
  height: 36px;
}

.dock-play-btn:hover:not(:disabled) {
  transform: scale(1.06);
  filter: brightness(1.08);
}

.dock-play-btn:active:not(:disabled) {
  transform: scale(0.94);
}

.dock-play-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.speed-pill-btn,
.skip-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 32px;
  height: 32px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-pill);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.88rem;
  font-weight: 700;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.skip-btn {
  width: 32px;
  padding: 0;
  font-size: 0.92rem;
}

.speed-pill-btn span {
  font-size: 0.74rem;
}

.speed-pill-btn:hover:not(:disabled),
.skip-btn:hover:not(:disabled) {
  background: var(--surface-2);
  color: var(--text-primary);
}

.speed-pill-btn:active:not(:disabled),
.skip-btn:active:not(:disabled) {
  transform: scale(0.94);
}

.speed-pill-btn.is-active {
  color: var(--blue);
  background: var(--surface-2);
}

.speed-pill-btn:disabled,
.skip-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.progress-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.time-label {
  font-size: 0.72rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  min-width: 36px;
  text-align: center;
  flex-shrink: 0;
}

.progress-slider-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dock-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 5px;
  border-radius: var(--radius-pill);
  cursor: pointer;
  outline: none;
}

.dock-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: var(--radius-pill);
  background: var(--blue);
  border: 2px solid var(--surface-0);
  box-shadow: var(--shadow-xs);
  cursor: pointer;
}

.dock-range::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: var(--radius-pill);
  background: var(--blue);
  border: 2px solid var(--surface-0);
  box-shadow: var(--shadow-xs);
  cursor: pointer;
}

.dock-range:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.chapter-markers-bar {
  position: relative;
  width: 100%;
  height: 6px;
}

.chapter-dot {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  width: 6px;
  height: 6px;
  padding: 0;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--ai-accent);
  opacity: 0.7;
  cursor: pointer;
}

.chapter-dot:hover {
  opacity: 1;
  transform: translateX(-50%) scale(1.3);
}

/* ---------------- DIREITA ---------------- */
.dock-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  min-width: 0;
}

.volume-group {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.volume-range {
  width: 72px;
}

/* ---------------- POPOVERS ---------------- */
.popover-anchor {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.popover-positioner {
  position: absolute;
  bottom: calc(100% + 10px);
  z-index: 60;
  pointer-events: none;
}

.popover-positioner.is-centered {
  left: 50%;
  transform: translateX(-50%);
}

.popover-positioner.is-right {
  right: 0;
}

.dock-popover {
  position: relative;
  pointer-events: auto;
  min-width: 170px;
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--surface-0);
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-elevated);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.speed-popover,
.sleep-popover {
  min-width: 150px;
}

.audio-popover {
  min-width: 260px;
}

.popover-header {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  padding-bottom: var(--space-1);
  border-bottom: 1px solid var(--glass-border);
}

.popover-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-2);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.popover-option:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.popover-option:active {
  transform: scale(0.96);
}

.popover-option.is-selected {
  background: var(--surface-3);
  color: var(--blue);
}

.audio-popover-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-1) 0;
}

.audio-popover-label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.audio-popover-label strong {
  font-size: 0.82rem;
  color: var(--text-primary);
}

.audio-popover-label small {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.open-eq-btn {
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--blue);
  background: rgba(53, 90, 253, 0.12);
  color: var(--blue);
  font-size: 0.76rem;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background var(--transition-fast),
    transform var(--transition-fast);
}

.open-eq-btn:hover {
  background: rgba(53, 90, 253, 0.22);
}

.open-eq-btn:active {
  transform: scale(0.94);
}

@media (max-width: 900px) {
  .desktop-dock {
    grid-template-columns: minmax(160px, 1fr) minmax(240px, 1.5fr) auto;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
  }

  .volume-range {
    width: 54px;
  }
}
</style>
