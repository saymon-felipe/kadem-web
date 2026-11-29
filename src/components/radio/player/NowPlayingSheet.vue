<template>
  <Teleport to="body">
    <Transition name="now-playing-sheet">
      <section
        v-if="show"
        class="now-playing-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Tocando agora"
      >
        <!-- FUNDO AMBIENTAL TRANSLÚCIDO (CAPA DESFOCADA + GLASS SCRIM) -->
        <div
          class="sheet-backdrop-art"
          :style="{ backgroundImage: `url(${coverUrl})` }"
          aria-hidden="true"
        ></div>
        <div class="sheet-backdrop-scrim" aria-hidden="true"></div>

        <!-- HEADER -->
        <header class="sheet-header">
          <button
            type="button"
            class="sheet-header-btn"
            aria-label="Fechar tocando agora"
            title="Fechar"
            @click="$emit('close')"
          >
            <font-awesome-icon :icon="faChevronDown" />
          </button>

          <div class="sheet-context-group">
            <span class="sheet-context-badge" :class="{ 'is-podcast': isPodcast }">
              <font-awesome-icon :icon="isPodcast ? faPodcast : faMusic" />
              <span>{{ isPodcast ? 'Podcast' : 'Música' }}</span>
            </span>
            <YoutubePlaybackBadge
              v-if="hasMedia && player.player_mode === 'youtube'"
              placement="bottom"
            />
            <button
              v-if="canSwitchContext"
              type="button"
              class="sheet-switch-btn"
              :title="isPodcast ? 'Alternar para Música' : 'Alternar para Podcast'"
              @click="switchContext"
            >
              <font-awesome-icon :icon="faArrowsRotate" />
              <span>{{ isPodcast ? 'Música' : 'Podcast' }}</span>
            </button>
          </div>

          <button
            type="button"
            class="sheet-header-btn"
            aria-label="Abrir fila"
            title="Fila"
            @click="$emit('open-queue')"
          >
            <font-awesome-icon :icon="faBars" />
          </button>
        </header>

        <!-- CORPO PRINCIPAL -->
        <div class="sheet-main custom-scrollbar">
          <div class="sheet-stage">
            <div class="sheet-cover-wrap">
              <Transition name="cover-swap" mode="out-in">
                <img
                  :key="activeMediaKey"
                  :src="coverUrl"
                  :alt="mediaTitle"
                  class="sheet-cover"
                />
              </Transition>
            </div>

            <div class="sheet-meta-row">
              <Transition name="track-meta-swap" mode="out-in">
                <div :key="activeMediaKey" class="sheet-meta-text">
                  <h2 class="sheet-title">{{ mediaTitle }}</h2>
                  <button
                    type="button"
                    class="sheet-subtitle-btn"
                    :disabled="!hasMedia"
                    @click="handleSubtitleClick"
                  >
                    {{ mediaSubtitle }}
                  </button>
                </div>
              </Transition>

            <div class="sheet-meta-action">
              <TrackReaction
                v-if="!isPodcast && player.current_music"
                :track="player.current_music"
              />
              <button
                v-else-if="isPodcast && player.current_episode"
                type="button"
                class="sheet-save-btn"
                :class="{ 'is-saved': isEpisodeSaved }"
                :aria-pressed="isEpisodeSaved"
                @click="podcasts.toggleSaveEpisode(player.current_episode)"
              >
                <font-awesome-icon :icon="faBookmark" />
                <span>{{ isEpisodeSaved ? 'Salvo' : 'Salvar' }}</span>
              </button>
            </div>
          </div>

          <!-- SLIDER + TIMESTAMPS + CAPÍTULO ATUAL -->
          <div class="sheet-progress-block">
            <input
              type="range"
              min="0"
              :max="duration || 0"
              step="1"
              :value="uiCurrentTime"
              :disabled="!hasMedia || player.is_loading"
              class="sheet-range"
              :style="progressStyle"
              aria-label="Progresso da reprodução"
              @input="onSeekInput"
              @change="onSeekChange"
            />

            <div class="sheet-timestamps">
              <span>{{ formattedCurrentTime }}</span>
              <span>{{ formattedDuration }}</span>
            </div>

            <div v-if="currentChapter" class="sheet-chapter-pill">
              <font-awesome-icon :icon="faClock" />
              <span>{{ decode_html_entities(currentChapter.title) }}</span>
            </div>
          </div>

          <!-- CONTROLES PRINCIPAIS -->
          <div class="sheet-controls">
            <template v-if="isPodcast">
              <button
                type="button"
                class="sheet-secondary-btn"
                :class="{ 'is-active': isCustomPlaybackRate }"
                :disabled="!hasMedia"
                aria-label="Alternar velocidade"
                :title="`Velocidade (${formatRate(player.podcast_playback_rate)}x)`"
                @click="cyclePlaybackRate"
              >
                <font-awesome-icon :icon="faGaugeHigh" />
                <span v-if="isCustomPlaybackRate">{{ formatRate(player.podcast_playback_rate) }}x</span>
              </button>

              <button
                type="button"
                class="sheet-icon-btn"
                :disabled="!hasMedia"
                aria-label="Voltar 15 segundos"
                title="Voltar 15s"
                @click="player.skip_relative(-15)"
              >
                <font-awesome-icon :icon="faRotateLeft" />
              </button>

              <button
                type="button"
                class="sheet-play-btn"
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
                class="sheet-icon-btn"
                :disabled="!hasMedia"
                aria-label="Avançar 15 segundos"
                title="Avançar 15s"
                @click="player.skip_relative(15)"
              >
                <font-awesome-icon :icon="faRotateRight" />
              </button>

              <button
                type="button"
                class="sheet-secondary-btn"
                :class="{ 'is-active': !!player.sleep_timer_mode || activePanel === 'sleep' }"
                :disabled="!hasMedia"
                aria-label="Sleep Timer"
                :title="player.sleep_timer_mode ? `Sleep Timer: ${sleepShortLabel}` : 'Sleep Timer'"
                @click="toggleToolPanel('sleep')"
              >
                <font-awesome-icon :icon="faMoon" />
                <span v-if="player.sleep_timer_mode">{{ sleepShortLabel }}</span>
              </button>
            </template>

            <template v-else>
              <button
                type="button"
                class="sheet-icon-btn"
                :class="{ 'is-active': player.is_shuffle }"
                :disabled="!hasMedia"
                aria-label="Ordem aleatória"
                @click="player.toggle_shuffle()"
              >
                <font-awesome-icon :icon="faShuffle" />
              </button>

              <button
                type="button"
                class="sheet-icon-btn"
                :disabled="!hasMedia"
                aria-label="Anterior"
                @click="player.prev()"
              >
                <font-awesome-icon :icon="faBackwardStep" />
              </button>

              <button
                type="button"
                class="sheet-play-btn"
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
                class="sheet-icon-btn"
                :disabled="!hasMedia"
                aria-label="Próxima"
                @click="player.next()"
              >
                <font-awesome-icon :icon="faForwardStep" />
              </button>

              <button
                type="button"
                class="sheet-icon-btn"
                :class="{ 'is-active': player.autoplay_music_radio }"
                :disabled="!hasMedia || startingRadio"
                :aria-pressed="player.autoplay_music_radio"
                aria-label="Alternar Rádio Infinita"
                :title="player.autoplay_music_radio ? 'Rádio Infinita ativada' : 'Ativar Rádio Infinita'"
                @click="handleStartMusicRadio"
              >
                <font-awesome-icon
                  :icon="startingRadio ? faSpinner : faInfinity"
                  :spin="startingRadio"
                />
              </button>
            </template>
          </div>
          </div>

          <!-- PAINEL EXPANDIDO INLINE (CAPÍTULOS/NOTAS, ÁUDIO/EQ, SLEEP) -->
          <Transition name="fade-switch" mode="out-in">
            <div v-if="activePanel === 'chapters' && isPodcast" key="chapters" class="sheet-inline-panel">
              <div class="inline-panel-header">
                <strong>Capítulos e Notas</strong>
                <button
                  type="button"
                  class="inline-close-btn"
                  aria-label="Fechar painel"
                  @click="activePanel = null"
                >
                  <font-awesome-icon :icon="faXmark" />
                </button>
              </div>

              <div v-if="player.active_chapters.length > 0" class="inline-chapters">
                <button
                  v-for="(ch, idx) in player.active_chapters"
                  :key="`${ch.start_seconds}-${idx}`"
                  type="button"
                  class="inline-chapter-btn"
                  :class="{ 'is-current': idx === currentChapterIndex }"
                  @click="player.seek_to(Number(ch.start_seconds))"
                >
                  <span class="chapter-time">{{ formatTime(ch.start_seconds) }}</span>
                  <span class="chapter-title">{{ decode_html_entities(ch.title) }}</span>
                </button>
              </div>

              <div v-if="episodeNotesText" class="inline-notes">
                <template v-for="(seg, idx) in noteSegments" :key="idx">
                  <button
                    v-if="seg.seconds !== null"
                    type="button"
                    class="timestamp-chip"
                    @click="player.seek_to(seg.seconds)"
                  >
                    {{ seg.text }}
                  </button>
                  <span v-else>{{ seg.text }}</span>
                </template>
              </div>

              <p
                v-if="player.active_chapters.length === 0 && !episodeNotesText"
                class="inline-empty"
              >
                Sem capítulos ou notas disponíveis para este episódio.
              </p>
            </div>

            <div v-else-if="activePanel === 'audio'" key="audio" class="sheet-inline-panel">
              <div class="inline-panel-header">
                <strong>Áudio e Equalizador</strong>
                <button
                  type="button"
                  class="inline-close-btn"
                  aria-label="Fechar painel"
                  @click="activePanel = null"
                >
                  <font-awesome-icon :icon="faXmark" />
                </button>
              </div>

              <div class="inline-audio-row">
                <div class="inline-audio-text">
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

              <div class="inline-audio-row">
                <div class="inline-audio-text">
                  <strong>Equalizador e Balanço</strong>
                  <small>{{ eqStatusText }}</small>
                </div>
                <button
                  type="button"
                  class="inline-eq-btn"
                  @click="showAudioSettings = true"
                >
                  <font-awesome-icon :icon="faSliders" />
                  <span>Configurar</span>
                </button>
              </div>
            </div>

            <div v-else-if="activePanel === 'sleep' && isPodcast" key="sleep" class="sheet-inline-panel">
              <div class="inline-panel-header">
                <strong>Sleep Timer</strong>
                <button
                  type="button"
                  class="inline-close-btn"
                  aria-label="Fechar painel"
                  @click="activePanel = null"
                >
                  <font-awesome-icon :icon="faXmark" />
                </button>
              </div>

              <div class="sleep-chips">
                <button
                  v-for="opt in sleepOptions"
                  :key="String(opt.value)"
                  type="button"
                  class="sleep-chip"
                  :class="{ 'is-selected': isSleepSelected(opt.value) }"
                  @click="selectSleepTimer(opt.value)"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>
          </Transition>
        </div>

        <!-- BARRA INFERIOR DE FERRAMENTAS -->
        <footer class="sheet-toolbar">
          <button
            v-if="isPodcast"
            type="button"
            class="toolbar-btn"
            :class="{ 'is-active': activePanel === 'chapters' }"
            @click="toggleToolPanel('chapters')"
          >
            <font-awesome-icon :icon="faListUl" />
            <span>Capítulos/Notas</span>
          </button>

          <button
            type="button"
            class="toolbar-btn"
            :class="{ 'is-active': activePanel === 'audio' }"
            @click="toggleToolPanel('audio')"
          >
            <font-awesome-icon :icon="faSliders" />
            <span>Áudio/EQ</span>
          </button>

          <button
            v-if="!isPodcast"
            type="button"
            class="toolbar-btn"
            @click="$emit('open-lyrics')"
          >
            <font-awesome-icon :icon="faClosedCaptioning" />
            <span>Letra</span>
          </button>

          <button
            v-if="!isPodcast && radio.hasTrackVideo(player.current_music)"
            type="button"
            class="toolbar-btn"
            @click="$emit('open-video')"
          >
            <font-awesome-icon :icon="faFilm" />
            <span>Vídeo</span>
          </button>

          <button
            type="button"
            class="toolbar-btn"
            @click="$emit('open-queue')"
          >
            <font-awesome-icon :icon="faBars" />
            <span>Fila</span>
          </button>
        </footer>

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
      </section>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  faArrowsRotate,
  faBackwardStep,
  faBars,
  faBookmark,
  faChevronDown,
  faClock,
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
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { usePlayerStore } from '@/stores/player';
import { useRadioStore } from '@/stores/radio';
import { usePodcastsStore } from '@/stores/podcasts';
import { radioFlowApi } from '@/services/radioFlowApi';
import { decode_html_entities } from '@/utils/string_helpers';
import kademDefaultMusic from '@/assets/images/kadem-default-music.jpg';
import YoutubePlaybackBadge from './YoutubePlaybackBadge.vue';
import AudioSettingsPanel from '../AudioSettingsPanel.vue';
import NormalizationToggle from '../NormalizationToggle.vue';
import TrackReaction from '../TrackReaction.vue';

const props = defineProps({
  show: { type: Boolean, default: false },
});

const emit = defineEmits([
  'close',
  'open-creator',
  'open-show',
  'open-video',
  'open-lyrics',
  'open-queue',
]);

const player = usePlayerStore();
const radio = useRadioStore();
const podcasts = usePodcastsStore();

const uiCurrentTime = ref(0);
const duration = ref(0);
const isDragging = ref(false);
const activePanel = ref(null);
const showAudioSettings = ref(false);
const startingRadio = ref(false);
let tickerId = null;

const playbackRates = [0.75, 1, 1.25, 1.5, 1.75, 2];
const sleepOptions = [
  { value: null, label: 'Desligar' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '60 min' },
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

const isCustomPlaybackRate = computed(
  () => Math.abs((Number(player.podcast_playback_rate) || 1) - 1) >= 0.01,
);

const progressPercent = computed(() => {
  if (!duration.value || duration.value <= 0) return 0;
  return Math.min(100, Math.max(0, (uiCurrentTime.value / duration.value) * 100));
});

const progressStyle = computed(() => ({
  background: `linear-gradient(to right, var(--blue) 0%, var(--blue) ${progressPercent.value}%, var(--surface-3) ${progressPercent.value}%, var(--surface-3) 100%)`,
}));

const formattedCurrentTime = computed(() => formatTime(uiCurrentTime.value));
const formattedDuration = computed(() => formatTime(duration.value));

const currentChapterIndex = computed(() => {
  const chapters = player.active_chapters;
  if (!chapters.length) return -1;
  const pos = uiCurrentTime.value || 0;
  let idx = -1;
  for (let i = 0; i < chapters.length; i += 1) {
    if (Number(chapters[i].start_seconds) <= pos) idx = i;
    else break;
  }
  return idx;
});

const currentChapter = computed(() => {
  if (!isPodcast.value || currentChapterIndex.value < 0) return null;
  return player.active_chapters[currentChapterIndex.value] || null;
});

const episodeNotesText = computed(() => {
  const ep = player.current_episode;
  const raw = ep?.description || ep?.summary || ep?.show_notes || '';
  if (!raw) return '';
  return decode_html_entities(String(raw).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
});

const noteSegments = computed(() => {
  const text = episodeNotesText.value;
  if (!text) return [];
  const regex = /\b((?:\d{1,2}:)?\d{1,2}:\d{2})\b/g;
  const segments = [];
  let lastIndex = 0;
  let match = regex.exec(text);
  while (match) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), seconds: null });
    }
    const seconds = parseTimestampToSeconds(match[1]);
    segments.push({ text: match[1], seconds });
    lastIndex = match.index + match[0].length;
    match = regex.exec(text);
  }
  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), seconds: null });
  }
  return segments;
});

const sleepShortLabel = computed(() => {
  if (!player.sleep_timer_mode) return 'Timer';
  if (player.sleep_timer_mode === 'end_of_episode') return 'Fim';
  if (player.sleep_timer_ends_at) {
    const mins = Math.max(1, Math.ceil((player.sleep_timer_ends_at - Date.now()) / 60000));
    return `${mins}m`;
  }
  return 'Ativo';
});

const normalizationStatusText = computed(() => {
  if (player.normalization_status === 'unavailable') return 'Indisponível nesta faixa';
  if (!player.normalization_enabled) return 'Desativada';
  if (player.normalization_status === 'measuring') return 'Analisando...';
  return 'Ativa';
});

const eqStatusText = computed(() => {
  if (player.audio_settings_status === 'unavailable') return 'Indisponível (YouTube online)';
  if (!player.audio_settings.enabled) return 'Desativado';
  return player.audio_settings.preset || 'Personalizado';
});

function parseTimestampToSeconds(str) {
  const parts = String(str).split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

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
  () => [props.show, activeMedia.value, player.active_context],
  ([visible]) => {
    if (visible) {
      syncFromPlayer();
    } else {
      activePanel.value = null;
    }
  },
  { immediate: true },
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

function cyclePlaybackRate() {
  const current = Number(player.podcast_playback_rate) || 1;
  const idx = playbackRates.findIndex((r) => Math.abs(r - current) < 0.05);
  const next = playbackRates[(idx + 1) % playbackRates.length];
  player.set_playback_rate(next);
}

function isSleepSelected(val) {
  if (val === null) return !player.sleep_timer_mode;
  if (val === 'end_of_episode') return player.sleep_timer_mode === 'end_of_episode';
  return false;
}

function selectSleepTimer(val) {
  player.set_sleep_timer(val);
  activePanel.value = null;
}

function toggleToolPanel(panel) {
  activePanel.value = activePanel.value === panel ? null : panel;
}

async function switchContext() {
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

async function handleStartMusicRadio() {
  if (startingRadio.value) return;
  startingRadio.value = true;
  try {
    await player.toggle_music_radio();
  } finally {
    startingRadio.value = false;
  }
}

function handleVolumeChange(vol) {
  player.set_volume(vol);
}

function saveAudioSettings() {
  player.set_audio_settings({});
}

function onKeydown(event) {
  if (event.key === 'Escape' && props.show && !showAudioSettings.value) {
    emit('close');
  }
}

onMounted(() => {
  tickerId = setInterval(() => {
    if (props.show && !isDragging.value && player.is_playing) {
      syncFromPlayer();
    }
  }, 500);
  document.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  if (tickerId) clearInterval(tickerId);
  document.removeEventListener('keydown', onKeydown);
});
</script>

<style scoped>
.now-playing-sheet {
  position: fixed;
  inset: 0;
  z-index: 99995;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: var(--space-3);
  background: transparent;
  border-radius: 0;
  padding: var(--space-4) var(--space-5);
  padding-top: max(var(--space-4), env(safe-area-inset-top, 16px));
  padding-bottom: max(var(--space-4), env(safe-area-inset-bottom, 16px));
  overflow: hidden;
  isolation: isolate;
}

.sheet-backdrop-art {
  position: absolute;
  inset: -48px;
  background-size: cover;
  background-position: center;
  filter: blur(54px) saturate(1.35);
  opacity: 0.38;
  transform: scale(1.18);
  z-index: -2;
  pointer-events: none;
  transition: background-image 0.45s ease;
}

.sheet-backdrop-scrim {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    rgba(244, 247, 252, 0.78) 0%,
    rgba(238, 242, 250, 0.86) 55%,
    rgba(232, 237, 247, 0.92) 100%
  );
  backdrop-filter: blur(28px);
  -webkit-backdrop-filter: blur(28px);
}

[data-theme='dark'] .sheet-backdrop-scrim {
  background: linear-gradient(
    180deg,
    rgba(11, 15, 28, 0.64) 0%,
    rgba(11, 15, 28, 0.78) 55%,
    rgba(9, 12, 22, 0.9) 100%
  );
}

.sheet-header {
  width: 100%;
  max-width: 440px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-shrink: 0;
}

.sheet-header-btn {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--surface-1);
  color: var(--text-primary);
  display: grid;
  place-items: center;
  font-size: 1rem;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    transform var(--transition-fast);
}

.sheet-header-btn:hover {
  background: var(--surface-2);
}

.sheet-header-btn:active {
  transform: scale(0.95);
}

.sheet-context-group {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.sheet-context-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  border: 1px solid var(--glass-border);
  color: var(--blue);
  font-size: 0.78rem;
  font-weight: 700;
}

.sheet-context-badge.is-podcast {
  color: var(--ai-accent);
}

.sheet-switch-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.sheet-switch-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.sheet-switch-btn:active {
  transform: scale(0.95);
}

.sheet-main {
  flex: 1;
  min-height: 0;
  width: 100%;
  max-width: 440px;
  margin: 0 auto;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-2) 0;
}

.sheet-stage {
  margin: auto 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.sheet-cover-wrap {
  display: flex;
  justify-content: center;
  width: 100%;
}

.sheet-cover {
  width: min(76vw, 310px);
  max-height: 38vh;
  aspect-ratio: 1 / 1;
  border-radius: var(--radius-xl, 20px);
  object-fit: cover;
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.42);
  background: var(--surface-2);
}

.cover-swap-enter-active,
.cover-swap-leave-active {
  transition: opacity 0.24s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.cover-swap-enter-from {
  opacity: 0;
  transform: scale(0.92);
}

.cover-swap-leave-to {
  opacity: 0;
  transform: scale(1.04);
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

.sheet-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.sheet-meta-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.sheet-title {
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.sheet-subtitle-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--text-secondary);
  font-size: 0.92rem;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.sheet-meta-action {
  flex-shrink: 0;
}

.sheet-meta-action :deep(.track-reaction) {
  opacity: 1;
  pointer-events: auto;
}

.sheet-save-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast),
    transform var(--transition-fast);
}

.sheet-save-btn:active {
  transform: scale(0.95);
}

.sheet-save-btn.is-saved {
  border-color: var(--amber);
  color: var(--amber);
  background: var(--amber-high);
}

.sheet-progress-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.sheet-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 6px;
  border-radius: var(--radius-pill);
  cursor: pointer;
  outline: none;
}

.sheet-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: var(--radius-pill);
  background: var(--blue);
  border: 2px solid var(--surface-0);
  box-shadow: var(--shadow-card);
  cursor: pointer;
}

.sheet-range::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: var(--radius-pill);
  background: var(--blue);
  border: 2px solid var(--surface-0);
  box-shadow: var(--shadow-card);
  cursor: pointer;
}

.sheet-timestamps {
  display: flex;
  justify-content: space-between;
  font-size: 0.78rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.sheet-chapter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  border: 1px solid var(--glass-border);
  color: var(--ai-accent);
  font-size: 0.78rem;
  font-weight: 600;
  max-width: 100%;
}

.sheet-chapter-pill span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sheet-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) 0;
}

.sheet-icon-btn {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-pill);
  border: none;
  background: transparent;
  color: var(--text-primary);
  display: grid;
  place-items: center;
  font-size: 1.2rem;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.sheet-icon-btn:hover:not(:disabled) {
  background: var(--surface-2);
}

.sheet-icon-btn:active:not(:disabled) {
  transform: scale(0.95);
}

.sheet-icon-btn.is-active {
  color: var(--blue);
}

.sheet-icon-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.sheet-secondary-btn,
.sheet-skip-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 40px;
  height: 40px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 0.84rem;
  font-weight: 700;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast),
    transform var(--transition-fast);
}

.sheet-skip-btn {
  width: 40px;
  padding: 0;
  font-size: 1rem;
}

.sheet-secondary-btn:hover:not(:disabled),
.sheet-skip-btn:hover:not(:disabled) {
  background: var(--surface-2);
}

.sheet-secondary-btn:active:not(:disabled),
.sheet-skip-btn:active:not(:disabled) {
  transform: scale(0.95);
}

.sheet-secondary-btn.is-active {
  border-color: var(--blue);
  color: var(--blue);
}

.sheet-secondary-btn:disabled,
.sheet-skip-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.sheet-play-btn {
  width: 60px;
  height: 60px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--deep-blue);
  color: var(--white);
  display: grid;
  place-items: center;
  font-size: 1.4rem;
  cursor: pointer;
  flex-shrink: 0;
  box-shadow: var(--shadow-elevated);
  transition:
    transform var(--transition-fast),
    filter var(--transition-fast);
}

[data-theme='dark'] .sheet-play-btn {
  background: var(--blue);
  color: #ffffff;
}

.sheet-play-btn:hover:not(:disabled) {
  filter: brightness(1.06);
}

.sheet-play-btn:active:not(:disabled) {
  transform: scale(0.95);
}

.sheet-play-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* ---------------- PAINEL INLINE ---------------- */
.sheet-inline-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  border: 1px solid var(--glass-border);
}

.inline-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.88rem;
  color: var(--text-primary);
}

.inline-close-btn {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--surface-2);
  color: var(--text-secondary);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.inline-close-btn:active {
  transform: scale(0.95);
}

.inline-chapters {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.inline-chapter-btn {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 0.82rem;
  text-align: left;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.inline-chapter-btn:active {
  transform: scale(0.95);
}

.inline-chapter-btn.is-current {
  border-color: var(--blue);
  color: var(--text-primary);
  font-weight: 600;
}

.chapter-time {
  color: var(--blue);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.chapter-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.inline-notes {
  font-size: 0.82rem;
  line-height: 1.5;
  color: var(--text-secondary);
}

.timestamp-chip {
  display: inline-flex;
  padding: 1px 6px;
  margin: 0 2px;
  border-radius: var(--radius-xs);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--blue);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    transform var(--transition-fast);
}

.timestamp-chip:active {
  transform: scale(0.95);
}

.inline-empty {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.inline-audio-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.inline-audio-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.inline-audio-text strong {
  font-size: 0.84rem;
  color: var(--text-primary);
}

.inline-audio-text small {
  font-size: 0.74rem;
  color: var(--text-muted);
}

.inline-eq-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--blue);
  background: rgba(53, 90, 253, 0.12);
  color: var(--blue);
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    transform var(--transition-fast);
}

.inline-eq-btn:active {
  transform: scale(0.95);
}

.sleep-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.sleep-chip {
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast),
    transform var(--transition-fast);
}

.sleep-chip:active {
  transform: scale(0.95);
}

.sleep-chip.is-selected {
  border-color: var(--blue);
  background: var(--blue);
  color: #ffffff;
}

/* ---------------- TOOLBAR INFERIOR ---------------- */
.sheet-toolbar {
  width: 100%;
  max-width: 440px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-around;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--surface-1) 72%, transparent);
  border: 1px solid var(--glass-border);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  flex-shrink: 0;
}

.toolbar-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast),
    transform var(--transition-fast);
}

.toolbar-btn:active {
  transform: scale(0.95);
}

.toolbar-btn.is-active {
  background: var(--surface-2);
  border-color: var(--glass-border);
  color: var(--blue);
}

/* ---------------- TRANSITION ---------------- */
.now-playing-sheet-enter-active,
.now-playing-sheet-leave-active {
  transition: transform var(--transition-spring), opacity var(--transition-base);
}

.now-playing-sheet-enter-from,
.now-playing-sheet-leave-to {
  transform: translateY(100%);
  opacity: 0.85;
}
</style>
