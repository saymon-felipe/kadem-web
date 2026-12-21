<template>
  <aside
    class="radio-right-drawer glass"
    aria-label="Fila e detalhes de reprodução"
  >
    <header class="drawer-header">
      <KademTabs
        v-model="activeTab"
        :tabs="drawerTabs"
        aria-label="Abas do painel lateral"
        class="drawer-kadem-tabs"
      />

      <button
        type="button"
        class="drawer-close-btn"
        aria-label="Fechar painel lateral"
        title="Fechar"
        @click="$emit('close')"
      >
        <font-awesome-icon :icon="faXmark" />
      </button>
    </header>

    <Transition name="fade-switch" mode="out-in">
      <!-- ABA FILA -->
      <div v-if="activeTab === 'queue'" key="queue" class="drawer-body">
        <div class="context-segmented" role="tablist" aria-label="Contexto da fila">
          <button
            type="button"
            role="tab"
            :aria-selected="queueContext === 'music'"
            class="segment-btn"
            :class="{ 'is-active': queueContext === 'music' }"
            @click="queueContext = 'music'"
          >
            <span
              v-if="player.active_context === 'music'"
              class="active-context-dot"
              aria-label="Contexto ativo"
            ></span>
            <font-awesome-icon :icon="faMusic" />
            <span>Músicas ({{ player.queue.length }})</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="queueContext === 'podcast'"
            class="segment-btn"
            :class="{ 'is-active': queueContext === 'podcast' }"
            @click="queueContext = 'podcast'"
          >
            <span
              v-if="player.active_context === 'podcast'"
              class="active-context-dot"
              aria-label="Contexto ativo"
            ></span>
            <font-awesome-icon :icon="faPodcast" />
            <span>Podcasts ({{ player.podcast_queue.length }})</span>
          </button>
        </div>

        <button
          v-if="queueContext !== player.active_context"
          type="button"
          class="switch-context-banner"
          @click="switchToSelectedContext"
        >
          <font-awesome-icon :icon="faArrowsRotate" />
          <span>Alternar player para este contexto</span>
        </button>

        <div class="drawer-scroll custom-scrollbar">
          <Transition name="fade-switch" mode="out-in">
            <div :key="queueContext" class="context-pane">
              <div class="drawer-section">
                <div class="section-label">Tocando Agora</div>

                <Transition name="now-card-swap" mode="out-in">
                  <div
                    v-if="contextNowPlaying"
                    :key="contextNowPlayingKey"
                    class="now-card"
                    :class="{ 'is-playing': player.is_playing && player.active_context === queueContext }"
                  >
                    <img
                      :src="getMediaCover(contextNowPlaying)"
                      :alt="decode_html_entities(contextNowPlaying.title)"
                      class="now-card-cover"
                    />
                    <div class="now-card-info">
                      <strong class="now-card-title">
                        {{ decode_html_entities(contextNowPlaying.title) || 'Sem título' }}
                      </strong>
                      <small class="now-card-sub">
                        {{ getMediaSubtitle(contextNowPlaying, queueContext) }}
                      </small>
                    </div>
                    <font-awesome-icon
                      v-if="player.is_playing && player.active_context === queueContext"
                      :icon="faChartSimple"
                      class="playing-indicator"
                    />
                  </div>
                  <p v-else key="empty-now" class="empty-hint">
                    {{ queueContext === 'podcast' ? 'Nenhum episódio carregado.' : 'Nenhuma música carregada.' }}
                  </p>
                </Transition>
              </div>

              <div class="drawer-section is-last">
                <div class="section-label">Próximas</div>

                <template v-if="queueContext === 'music'">
                  <p v-if="player.queue.length === 0" class="empty-hint">
                    A fila de músicas está vazia.
                  </p>
                  <draggable
                    v-else
                    v-model="musicQueueModel"
                    :item-key="musicItemKey"
                    handle=".drag-handle"
                    class="queue-list"
                    ghost-class="queue-ghost"
                    animation="220"
                  >
                    <template #item="{ element: track, index }">
                      <div
                        class="queue-row"
                        :class="{ 'is-suggested': track.is_suggested }"
                        @click="player.play_from_queue(index)"
                      >
                        <span class="drag-handle" title="Arrastar para reordenar" @click.stop>
                          <font-awesome-icon :icon="faGripLines" />
                        </span>
                        <img
                          :src="getMediaCover(track)"
                          :alt="decode_html_entities(track.title)"
                          class="queue-cover"
                          loading="lazy"
                        />
                        <div class="queue-info">
                          <div class="queue-title-row">
                            <strong>{{ decode_html_entities(track.title) || 'Sem título' }}</strong>
                            <span
                              v-if="track.is_suggested"
                              class="queue-suggested-label"
                              title="Sugestão da Rádio / Músicas Semelhantes"
                            >
                              <font-awesome-icon :icon="faWandMagicSparkles" />
                              Sugestão
                            </span>
                          </div>
                          <small>{{ decode_html_entities(track.artist || track.channel) || 'Artista desconhecido' }}</small>
                        </div>
                        <button
                          type="button"
                          class="queue-remove-btn"
                          aria-label="Remover da fila"
                          title="Remover"
                          @click.stop="player.remove_from_queue(index)"
                        >
                          <font-awesome-icon :icon="faXmark" />
                        </button>
                      </div>
                    </template>
                  </draggable>
                </template>

                <template v-else>
                  <p v-if="player.podcast_queue.length === 0" class="empty-hint">
                    A fila de podcasts está vazia.
                  </p>
                  <draggable
                    v-else
                    v-model="podcastQueueModel"
                    :item-key="podcastItemKey"
                    handle=".drag-handle"
                    class="queue-list"
                    ghost-class="queue-ghost"
                    animation="220"
                  >
                    <template #item="{ element: ep, index }">
                      <div class="queue-row" @click="player.play_from_podcast_queue(index)">
                        <span class="drag-handle" title="Arrastar para reordenar" @click.stop>
                          <font-awesome-icon :icon="faGripLines" />
                        </span>
                        <img
                          :src="getMediaCover(ep)"
                          :alt="decode_html_entities(ep.title)"
                          class="queue-cover"
                          loading="lazy"
                        />
                        <div class="queue-info">
                          <strong>{{ decode_html_entities(ep.title) || 'Episódio' }}</strong>
                          <small>{{ decode_html_entities(ep.show_title || ep.show_author) || 'Podcast' }}</small>
                        </div>
                        <button
                          type="button"
                          class="queue-remove-btn"
                          aria-label="Remover da fila"
                          title="Remover"
                          @click.stop="player.remove_from_podcast_queue(index)"
                        >
                          <font-awesome-icon :icon="faXmark" />
                        </button>
                      </div>
                    </template>
                  </draggable>
                </template>
              </div>
            </div>
          </Transition>
        </div>

        <footer class="queue-footer">
          <Transition name="fade-switch" mode="out-in">
            <div v-if="queueContext === 'music'" key="music-footer" class="queue-footer-group">
              <button
                type="button"
                class="footer-action-btn is-danger"
                :disabled="player.queue.length === 0"
                @click="player.set_queue([])"
              >
                <font-awesome-icon :icon="faTrashCan" />
                <span>Limpar fila</span>
              </button>
            </div>

            <div v-else key="podcast-footer" class="queue-footer-group">
              <label class="toggle-line">
                <span class="toggle-line-label">
                  <font-awesome-icon :icon="faRss" class="accent-icon" />
                  <span>Autoplay da Inbox</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  class="kadem-toggle-input"
                  :checked="player.autoplay_podcast_inbox"
                  @change="player.set_autoplay_podcast_inbox($event.target.checked)"
                />
              </label>
              <button
                type="button"
                class="footer-action-btn is-danger"
                :disabled="player.podcast_queue.length === 0"
                @click="player.set_podcast_queue([])"
              >
                <font-awesome-icon :icon="faTrashCan" />
                <span>Limpar fila</span>
              </button>
            </div>
          </Transition>
        </footer>
      </div>

      <!-- ABA TOCANDO -->
      <div v-else key="now_playing" class="drawer-body drawer-scroll custom-scrollbar">
        <div v-if="!player.active_media" class="empty-now-playing">
          <font-awesome-icon :icon="faHeadphones" class="empty-icon" />
          <p>Nenhuma mídia tocando no momento.</p>
        </div>

        <div v-else class="now-playing-detail">
          <img
            :src="getMediaCover(player.active_media)"
            :alt="decode_html_entities(player.active_media.title)"
            class="detail-cover"
          />

          <div class="detail-meta">
            <h3 class="detail-title">
              {{ decode_html_entities(player.active_media.title) || 'Sem título' }}
            </h3>

            <button
              v-if="player.active_context === 'podcast'"
              type="button"
              class="detail-link-btn"
              @click="emitShow(player.active_media)"
            >
              <font-awesome-icon :icon="faPodcast" />
              <span>{{ getMediaSubtitle(player.active_media, 'podcast') }}</span>
            </button>
            <button
              v-else
              type="button"
              class="detail-link-btn"
              @click="emitCreator(player.active_media)"
            >
              <font-awesome-icon :icon="faUser" />
              <span>{{ getMediaSubtitle(player.active_media, 'music') }}</span>
            </button>
          </div>

          <!-- CONTEXTO PODCAST: CAPÍTULOS E NOTAS -->
          <template v-if="player.active_context === 'podcast'">
            <section v-if="player.active_chapters.length > 0" class="detail-section">
              <div class="section-label">Capítulos</div>
              <div class="chapters-list">
                <button
                  v-for="(ch, idx) in player.active_chapters"
                  :key="`${ch.start_seconds}-${idx}`"
                  type="button"
                  class="chapter-item"
                  :class="{ 'is-current': idx === currentChapterIndex }"
                  @click="player.seek_to(Number(ch.start_seconds))"
                >
                  <span class="chapter-time">{{ formatTime(ch.start_seconds) }}</span>
                  <span class="chapter-title">{{ decode_html_entities(ch.title) }}</span>
                </button>
              </div>
            </section>

            <section v-if="episodeNotesText" class="detail-section">
              <div class="section-label">Notas do Episódio</div>
              <div class="episode-notes">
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
            </section>
          </template>

          <!-- CONTEXTO MÚSICA: AÇÕES RÁPIDAS -->
          <template v-else>
            <div class="music-quick-actions">
              <button
                type="button"
                class="quick-action-btn"
                @click="$emit('open-lyrics')"
              >
                <font-awesome-icon :icon="faClosedCaptioning" />
                <span>Ver Letra</span>
              </button>

              <button
                v-if="radio.hasTrackVideo(player.current_music)"
                type="button"
                class="quick-action-btn"
                @click="$emit('open-video')"
              >
                <font-awesome-icon :icon="faFilm" />
                <span>Ver Vídeo offline</span>
              </button>

              <button
                type="button"
                class="quick-action-btn"
                @click="emitCreator(player.current_music)"
              >
                <font-awesome-icon :icon="faUser" />
                <span>Ver Perfil do Criador</span>
              </button>
            </div>
          </template>
        </div>
      </div>
    </Transition>
  </aside>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import draggable from 'vuedraggable';
import {
  faArrowsRotate,
  faChartSimple,
  faClosedCaptioning,
  faFilm,
  faGripLines,
  faHeadphones,
  faListUl,
  faMusic,
  faPodcast,
  faRss,
  faTrashCan,
  faUser,
  faWandMagicSparkles,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { usePlayerStore } from '@/stores/player';
import { useRadioStore } from '@/stores/radio';
import { decode_html_entities } from '@/utils/string_helpers';
import KademTabs from '@/components/ui/KademTabs.vue';
import defaultMusicCover from '@/assets/images/kadem-default-music.jpg';

const props = defineProps({
  open: { type: Boolean, default: false },
  initialTab: {
    type: String,
    default: 'queue',
    validator: (v) => ['queue', 'now_playing'].includes(v),
  },
});

const emit = defineEmits(['close', 'open-creator', 'open-show', 'open-video', 'open-lyrics']);

const player = usePlayerStore();
const radio = useRadioStore();

const activeTab = ref(props.initialTab);
const drawerTabs = [
  { id: 'queue', label: 'Fila', icon: faListUl },
  { id: 'now_playing', label: 'Tocando', icon: faHeadphones },
];
const queueContext = ref(player.active_context || 'music');
const liveTime = ref(0);
let tickerId = null;

watch(
  () => props.initialTab,
  (tab) => {
    if (tab === 'queue' || tab === 'now_playing') activeTab.value = tab;
  },
);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      activeTab.value = props.initialTab;
      queueContext.value = player.active_context || 'music';
      liveTime.value = player.get_current_time() || player.playback_position || 0;
    }
  },
);

watch(
  () => player.active_context,
  (ctx) => {
    if (ctx === 'music' || ctx === 'podcast') queueContext.value = ctx;
  },
);

onMounted(() => {
  tickerId = setInterval(() => {
    if (props.open && activeTab.value === 'now_playing' && player.active_context === 'podcast') {
      liveTime.value = player.get_current_time() || player.playback_position || 0;
    }
  }, 1000);
});

onBeforeUnmount(() => {
  if (tickerId) clearInterval(tickerId);
});

const musicQueueModel = computed({
  get: () => player.queue,
  set: (val) => player.set_queue(val),
});

const podcastQueueModel = computed({
  get: () => player.podcast_queue,
  set: (val) => player.set_podcast_queue(val),
});

const contextNowPlaying = computed(() =>
  queueContext.value === 'podcast' ? player.current_episode : player.current_music,
);

const contextNowPlayingKey = computed(() => {
  const m = contextNowPlaying.value;
  if (!m) return `empty-${queueContext.value}`;
  return `${queueContext.value}:${m.id || m.local_id || m.youtube_id || m.external_id || m.title || ''}`;
});

const currentChapterIndex = computed(() => {
  const chapters = player.active_chapters;
  if (!chapters.length) return -1;
  const pos = liveTime.value || player.playback_position || 0;
  let activeIdx = -1;
  for (let i = 0; i < chapters.length; i += 1) {
    if (Number(chapters[i].start_seconds) <= pos) activeIdx = i;
    else break;
  }
  return activeIdx;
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

function musicItemKey(track) {
  return track?.local_id || track?.id || track?.youtube_id || track?.title;
}

function podcastItemKey(ep) {
  return ep?.id || ep?.guid || ep?.title;
}

function getMediaCover(item) {
  return item?.thumbnail || item?.artwork_url || item?.show_artwork_url || defaultMusicCover;
}

function getMediaSubtitle(item, ctx) {
  if (ctx === 'podcast') {
    return decode_html_entities(item?.show_title || item?.show_author || item?.author || 'Podcast');
  }
  return decode_html_entities(item?.artist || item?.channel || 'Rádio Flow');
}

async function switchToSelectedContext() {
  await player.switch_context(queueContext.value, { auto_play: false });
}

function emitShow(ep) {
  const showId = ep?.show_id || ep?.show?.id;
  if (showId != null) emit('open-show', String(showId));
}

function emitCreator(track) {
  if (!track) return;
  emit('open-creator', {
    source_type: track.source_type || (track.source === 'upload' ? 'upload' : 'youtube'),
    external_id: track.creator_id || track.channel_id || track.channel || track.artist || '',
    id: track.creator_id || track.channel_id || null,
    name: decode_html_entities(track.artist || track.channel || ''),
    channel: decode_html_entities(track.channel || ''),
    channel_id: track.channel_id || null,
    creator_id: track.creator_id || null,
  });
}
</script>

<style scoped>
.radio-right-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: 0 var(--space-3);
  border-bottom: 1px solid var(--glass-border);
  flex-shrink: 0;
}

.drawer-kadem-tabs {
  flex: 1;
  min-width: 0;
  border-bottom: none;
}

.drawer-close-btn {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-pill);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.drawer-close-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.drawer-close-btn:active {
  transform: scale(0.97);
}

.drawer-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: var(--space-3);
  gap: var(--space-3);
}

.context-segmented {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
  padding: var(--space-2);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  flex-shrink: 0;
}

.segment-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  padding: 0 var(--space-2);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.segment-btn:active {
  transform: scale(0.97);
}

.segment-btn.is-active {
  background: var(--surface-2);
  color: var(--text-primary);
}

.active-context-dot {
  width: 7px;
  height: 7px;
  border-radius: var(--radius-pill);
  background: var(--green);
  flex-shrink: 0;
}

.switch-context-banner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  border: none;
  background: rgba(53, 90, 253, 0.12);
  color: var(--blue);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    transform var(--transition-fast);
}

.switch-context-banner:hover {
  background: rgba(53, 90, 253, 0.2);
}

.switch-context-banner:active {
  transform: scale(0.97);
}

.drawer-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.context-pane {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.drawer-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--glass-border);
}

.drawer-section.is-last {
  padding-bottom: 0;
  border-bottom: none;
}

.section-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.now-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  transition: background var(--transition-fast);
}

.now-card.is-playing {
  background: var(--surface-2);
}

.now-card.is-playing .now-card-title {
  color: var(--blue);
}

.now-card-cover,
.queue-cover {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-xs);
  object-fit: cover;
  flex-shrink: 0;
  background: var(--surface-3);
}

.now-card-info,
.queue-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.now-card-title,
.queue-info strong {
  font-size: 0.84rem;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.queue-title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.queue-suggested-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--ai-accent, var(--blue));
  font-size: 0.68rem;
  flex-shrink: 0;
}

.now-card-sub,
.queue-info small {
  font-size: 0.74rem;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.playing-indicator {
  color: var(--green);
  font-size: 0.85rem;
  flex-shrink: 0;
  animation: drawer-playing-pulse 1.6s ease-in-out infinite;
}

@keyframes drawer-playing-pulse {
  0%,
  100% {
    opacity: 0.75;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.12);
  }
}

.queue-list {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.now-card-swap-enter-active,
.now-card-swap-leave-active {
  transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.now-card-swap-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

.now-card-swap-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

.queue-item-anim-move {
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.queue-item-anim-enter-active,
.queue-item-anim-leave-active {
  transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.queue-item-anim-enter-from {
  opacity: 0;
  transform: translateX(12px);
}

.queue-item-anim-leave-to {
  opacity: 0;
  transform: translateX(-16px);
}

.queue-item-anim-leave-active {
  position: absolute;
  left: 0;
  right: 0;
}

.queue-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  cursor: pointer;
  animation: queue-row-enter 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  transition:
    background var(--transition-fast),
    transform var(--transition-fast);
}

@keyframes queue-row-enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.queue-row:hover {
  background: var(--surface-2);
}

.queue-row.is-suggested {
  background: color-mix(in srgb, var(--ai-accent, var(--blue)) 7%, transparent);
  box-shadow: inset 2px 0 0 var(--ai-accent, var(--blue));
}

.queue-row.is-suggested:hover {
  background: color-mix(in srgb, var(--ai-accent, var(--blue)) 13%, transparent);
}

.queue-row:active {
  transform: scale(0.985);
}

.drag-handle {
  color: var(--text-muted);
  cursor: grab;
  padding: 2px;
  flex-shrink: 0;
  font-size: 0.8rem;
}

.drag-handle:active {
  cursor: grabbing;
}

.queue-remove-btn {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--text-muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.queue-remove-btn:hover {
  background: var(--red-high);
  color: var(--red);
}

.queue-remove-btn:active {
  transform: scale(0.97);
}

:deep(.queue-ghost) {
  opacity: 0.45;
  background: var(--surface-3);
  border: 1px dashed var(--blue);
}

.empty-hint {
  font-size: 0.8rem;
  color: var(--text-muted);
  padding: var(--space-3) 0;
  text-align: center;
}

.queue-footer {
  padding-top: var(--space-3);
  border-top: 1px solid var(--glass-border);
  flex-shrink: 0;
}

.queue-footer-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.toggle-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  cursor: pointer;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text-primary);
}

.toggle-line-label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.accent-icon {
  color: var(--blue);
}

.kadem-toggle-input {
  appearance: none;
  -webkit-appearance: none;
  width: 36px;
  height: 20px;
  border-radius: var(--radius-pill);
  background: var(--surface-3);
  border: 1px solid var(--glass-border);
  position: relative;
  cursor: pointer;
  flex-shrink: 0;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}

.kadem-toggle-input::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: var(--radius-pill);
  background: #ffffff;
  transition: transform var(--transition-fast);
}

.kadem-toggle-input:checked {
  background: var(--blue);
  border-color: var(--blue);
}

.kadem-toggle-input:checked::after {
  transform: translateX(16px);
}

.footer-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  height: 34px;
  border-radius: var(--radius-sm);
  border: none;
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.footer-action-btn:hover:not(:disabled) {
  background: var(--surface-2);
}

.footer-action-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.footer-action-btn.is-danger:hover:not(:disabled) {
  background: var(--red-high);
  color: var(--red);
}

.footer-action-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.empty-now-playing {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  color: var(--text-muted);
  text-align: center;
  padding: var(--space-6);
}

.empty-icon {
  font-size: 2rem;
  opacity: 0.5;
}

.now-playing-detail {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.detail-cover {
  width: 100%;
  max-width: 220px;
  aspect-ratio: 1 / 1;
  border-radius: var(--radius-md);
  object-fit: cover;
  align-self: center;
  box-shadow: var(--shadow-card);
  background: var(--surface-2);
}

.detail-meta {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--glass-border);
}

.detail-title {
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.3;
  margin: 0;
}

.detail-link-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  align-self: flex-start;
  border: none;
  background: transparent;
  padding: 0;
  color: var(--blue);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  transition: transform var(--transition-fast);
}

.detail-link-btn:hover {
  text-decoration: underline;
}

.detail-link-btn:active {
  transform: scale(0.97);
}

.detail-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--glass-border);
}

.detail-section:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.chapters-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.chapter-item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  border: none;
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 0.8rem;
  text-align: left;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.chapter-item:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.chapter-item:active {
  transform: scale(0.97);
}

.chapter-item.is-current {
  background: var(--surface-2);
  color: var(--text-primary);
  font-weight: 600;
}

.chapter-time {
  font-variant-numeric: tabular-nums;
  color: var(--blue);
  font-weight: 600;
  flex-shrink: 0;
}

.chapter-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.episode-notes {
  font-size: 0.82rem;
  line-height: 1.5;
  color: var(--text-secondary);
  word-break: break-word;
}

.timestamp-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  margin: 0 2px;
  border-radius: var(--radius-xs);
  border: none;
  background: var(--surface-2);
  color: var(--blue);
  font-size: 0.78rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    transform var(--transition-fast);
}

.timestamp-chip:hover {
  background: var(--surface-3);
}

.timestamp-chip:active {
  transform: scale(0.97);
}

.music-quick-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.quick-action-btn {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  border: none;
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.quick-action-btn:hover:not(:disabled) {
  background: var(--surface-2);
  color: var(--blue);
}

.quick-action-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.quick-action-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
