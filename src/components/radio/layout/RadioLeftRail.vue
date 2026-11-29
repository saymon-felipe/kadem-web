<template>
  <aside
    class="radio-left-rail glass"
    :class="{ 'is-collapsed': collapsed }"
    aria-label="Navegação do Rádio Flow"
  >
    <div class="rail-header">
      <Transition name="fade">
        <div v-if="!collapsed" class="rail-brand">
          <span class="brand-badge" aria-hidden="true">
            <font-awesome-icon :icon="faRadio" />
          </span>
          <span class="brand-title">Rádio Flow</span>
        </div>
      </Transition>

      <button
        type="button"
        class="collapse-btn"
        :aria-label="collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'"
        :title="collapsed ? 'Expandir' : 'Recolher'"
        @click="$emit('toggle-collapse')"
      >
        <font-awesome-icon :icon="collapsed ? faChevronRight : faChevronLeft" />
      </button>
    </div>

    <nav class="rail-nav" aria-label="Seções principais">
      <button
        v-for="item in navItems"
        :key="item.id"
        type="button"
        class="nav-item"
        :class="{ 'is-active': activeSection === item.id }"
        :title="collapsed ? item.label : undefined"
        :aria-current="activeSection === item.id ? 'page' : undefined"
        @click="$emit('navigate', item.id)"
      >
        <span class="nav-icon">
          <font-awesome-icon :icon="item.icon" />
        </span>
        <span class="nav-label" :aria-hidden="collapsed || undefined">{{ item.label }}</span>
        <span
          v-if="item.id === 'podcasts' && unplayedCount > 0"
          class="nav-badge"
          :class="{ 'is-dot': collapsed }"
          :aria-label="`${unplayedCount} episódios não reproduzidos`"
        >
          {{ collapsed ? '' : unplayedCount > 99 ? '99+' : unplayedCount }}
        </span>
      </button>
    </nav>

    <hr class="rail-divider" />

    <section class="rail-library" aria-label="Biblioteca">
      <div v-if="!collapsed" class="library-header">
        <span class="library-title">Biblioteca</span>
        <button
          type="button"
          class="icon-action-btn"
          title="Gerenciar coleções"
          aria-label="Gerenciar coleções"
          @click="$emit('open-manage-collections')"
        >
          <font-awesome-icon :icon="faFolder" />
        </button>
      </div>

      <button
        type="button"
        class="library-shortcut"
        :class="{ 'is-active': isLikedSelected }"
        :title="collapsed ? 'Músicas Curtidas' : undefined"
        @click="$emit('select-liked')"
      >
        <span class="liked-thumb" aria-hidden="true">
          <font-awesome-icon :icon="faHeart" />
        </span>
        <span class="library-item-name" :aria-hidden="collapsed || undefined">Músicas Curtidas</span>
      </button>

      <div class="library-quick-actions" :class="{ 'is-stacked': collapsed }">
        <button
          type="button"
          class="compact-add-btn"
          title="Nova Playlist"
          aria-label="Nova Playlist"
          @click="$emit('create-playlist')"
        >
          <span class="add-icon-stack" aria-hidden="true">
            <font-awesome-icon :icon="faMusic" class="stack-base-icon" />
            <font-awesome-icon :icon="faPlus" class="stack-plus-badge" />
          </span>
          <span class="compact-btn-label" :aria-hidden="collapsed || undefined">Playlist</span>
        </button>
        <button
          type="button"
          class="compact-add-btn"
          title="Adicionar Podcast (RSS ou YouTube)"
          aria-label="Adicionar Podcast"
          @click="$emit('open-add-podcast')"
        >
          <span class="add-icon-stack is-podcast" aria-hidden="true">
            <font-awesome-icon :icon="faRss" class="stack-base-icon" />
            <font-awesome-icon :icon="faPlus" class="stack-plus-badge" />
          </span>
          <span class="compact-btn-label" :aria-hidden="collapsed || undefined">Podcast</span>
        </button>
      </div>

      <div class="library-scroll custom-scrollbar">
        <div v-if="!collapsed && playlists.length > 0" class="library-group-label">
          Playlists
        </div>
        <button
          v-for="pl in playlists"
          :key="`pl-${pl.local_id ?? pl.id}`"
          type="button"
          class="library-item"
          :class="{ 'is-active': isPlaylistSelected(pl) }"
          :title="collapsed ? decode_html_entities(pl.name) : undefined"
          @click="$emit('select-playlist', pl)"
        >
          <img
            :src="pl.cover || defaultPlaylistCover"
            :alt="decode_html_entities(pl.name) || 'Playlist'"
            class="item-cover"
            loading="lazy"
          />
          <span class="library-item-name" :aria-hidden="collapsed || undefined">
            {{ decode_html_entities(pl.name) || 'Sem título' }}
          </span>
          <span
            v-if="!collapsed && isPlaylistPlaying(pl)"
            class="playing-dot"
            aria-label="Tocando agora"
          ></span>
        </button>

        <div
          v-if="!collapsed && recentShows.length > 0"
          class="library-group-label"
        >
          Podcasts
        </div>
        <button
          v-for="sub in recentShows"
          :key="`show-${sub.show_id ?? sub.id}`"
          type="button"
          class="library-item"
          :class="{ 'is-active': isShowSelected(sub) }"
          :title="collapsed ? getShowTitle(sub) : undefined"
          @click="$emit('select-show', sub)"
        >
          <img
            :src="getShowCover(sub)"
            :alt="getShowTitle(sub)"
            class="item-cover"
            loading="lazy"
          />
          <span class="library-item-name" :aria-hidden="collapsed || undefined">
            {{ getShowTitle(sub) }}
          </span>
          <span
            v-if="!collapsed && isShowPlaying(sub)"
            class="playing-dot"
            aria-label="Tocando agora"
          ></span>
        </button>

        <p
          v-if="!collapsed && playlists.length === 0 && recentShows.length === 0"
          class="library-empty"
        >
          Sua biblioteca está vazia.
        </p>
      </div>
    </section>
  </aside>
</template>

<script setup>
import { computed } from 'vue';
import {
  faChartSimple,
  faChevronLeft,
  faChevronRight,
  faCompass,
  faFolder,
  faHeart,
  faMusic,
  faPlus,
  faPodcast,
  faRadio,
  faRss,
} from '@fortawesome/free-solid-svg-icons';
import { usePodcastsStore } from '@/stores/podcasts';
import { usePlayerStore } from '@/stores/player';
import { decode_html_entities } from '@/utils/string_helpers';
import defaultPlaylistCover from '@/assets/images/kadem-default-playlist.jpg';
import defaultMusicCover from '@/assets/images/kadem-default-music.jpg';

const props = defineProps({
  activeSection: {
    type: String,
    default: 'discover',
    validator: (v) => ['discover', 'music', 'podcasts', 'insights'].includes(v),
  },
  collapsed: { type: Boolean, default: false },
  playlists: { type: Array, default: () => [] },
  selectedPlaylistLocalId: { type: [String, Number], default: null },
  selectedShowId: { type: [String, Number], default: null },
});

defineEmits([
  'navigate',
  'toggle-collapse',
  'select-playlist',
  'select-liked',
  'select-show',
  'create-playlist',
  'open-add-podcast',
  'open-manage-collections',
]);

const podcasts = usePodcastsStore();
const player = usePlayerStore();

const navItems = [
  { id: 'discover', label: 'Descobrir', icon: faCompass },
  { id: 'music', label: 'Músicas', icon: faMusic },
  { id: 'podcasts', label: 'Podcasts', icon: faPodcast },
  { id: 'insights', label: 'Estatísticas', icon: faChartSimple },
];

const unplayedCount = computed(() => podcasts.inbox_unplayed_count || 0);
const recentShows = computed(() => podcasts.subscriptions || []);

const isLikedSelected = computed(
  () =>
    props.activeSection === 'music' &&
    (props.selectedPlaylistLocalId === 'liked' || props.selectedPlaylistLocalId === -1),
);

function isPlaylistSelected(pl) {
  if (props.selectedPlaylistLocalId == null || pl?.local_id == null) return false;
  return String(props.selectedPlaylistLocalId) === String(pl.local_id);
}

function isPlaylistPlaying(pl) {
  return (
    player.active_context === 'music' &&
    player.is_playing &&
    player.current_playlist?.local_id != null &&
    String(player.current_playlist.local_id) === String(pl?.local_id)
  );
}

function getShowId(sub) {
  return sub?.show_id ?? sub?.show?.id ?? sub?.id ?? null;
}

function getShowTitle(sub) {
  return decode_html_entities(sub?.title || sub?.show?.title || 'Podcast');
}

function getShowCover(sub) {
  return sub?.artwork_url || sub?.show?.artwork_url || defaultMusicCover;
}

function isShowSelected(sub) {
  const showId = getShowId(sub);
  if (props.selectedShowId == null || showId == null) return false;
  return String(props.selectedShowId) === String(showId);
}

function isShowPlaying(sub) {
  const showId = getShowId(sub);
  if (!showId || player.active_context !== 'podcast' || !player.is_playing) return false;
  return String(player.current_episode?.show_id) === String(showId);
}
</script>

<style scoped>
.radio-left-rail {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: var(--space-3);
  gap: var(--space-3);
  overflow: hidden;
  transition: width var(--transition-base), padding var(--transition-base);
}

.radio-left-rail.is-collapsed {
  padding: var(--space-3) var(--space-2);
  align-items: center;
}

.rail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-shrink: 0;
  min-height: 36px;
}

.is-collapsed .rail-header {
  justify-content: center;
  width: 100%;
}

.rail-brand {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.brand-badge {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  background: var(--deep-blue-gradient);
  color: var(--white);
  display: grid;
  place-items: center;
  font-size: 0.85rem;
  flex-shrink: 0;
}

[data-theme='dark'] .brand-badge {
  background: linear-gradient(135deg, var(--blue), var(--ai-accent));
  color: #ffffff;
}

.brand-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.collapse-btn {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-sm);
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

.collapse-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.collapse-btn:active {
  transform: scale(0.97);
}

.rail-nav {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  flex-shrink: 0;
  width: 100%;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  padding: var(--space-3);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.88rem;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.nav-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 20%;
  bottom: 20%;
  width: 3px;
  border-radius: 0 var(--radius-pill) var(--radius-pill) 0;
  background: var(--blue);
  opacity: 0;
  transform: scaleY(0.35);
  transition:
    opacity var(--transition-fast),
    transform var(--transition-spring);
}

.is-collapsed .nav-item {
  justify-content: center;
  gap: 0;
  padding: var(--space-3) var(--space-2);
}

.nav-item:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.nav-item:active {
  transform: scale(0.97);
}

.nav-item.is-active {
  background: var(--surface-2);
  color: var(--text-primary);
  font-weight: 700;
}

.nav-item.is-active::before {
  opacity: 1;
  transform: scaleY(1);
}

.nav-icon {
  width: 18px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  font-size: 0.95rem;
}

.nav-item.is-active .nav-icon {
  color: var(--blue);
}

.nav-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 1;
  transition: opacity var(--transition-fast);
}

.is-collapsed .nav-label {
  opacity: 0;
  flex: 0 0 0;
  width: 0;
  pointer-events: none;
}

.nav-badge {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--blue);
  color: #ffffff;
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1.2;
  flex-shrink: 0;
}

.nav-badge.is-dot {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 7px;
  height: 7px;
  padding: 0;
}

.rail-divider {
  border: none;
  border-top: 1px solid var(--glass-border);
  width: 100%;
  flex-shrink: 0;
}

.rail-library {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: var(--space-2);
  width: 100%;
}

.library-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--space-2);
  flex-shrink: 0;
}

.library-title {
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.icon-action-btn {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-secondary);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.icon-action-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.icon-action-btn:active {
  transform: scale(0.97);
}

.library-shortcut,
.library-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  padding: var(--space-2);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.library-shortcut::before,
.library-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 20%;
  bottom: 20%;
  width: 3px;
  border-radius: 0 var(--radius-pill) var(--radius-pill) 0;
  background: var(--blue);
  opacity: 0;
  transform: scaleY(0.35);
  transition:
    opacity var(--transition-fast),
    transform var(--transition-spring);
}

.is-collapsed .library-shortcut,
.is-collapsed .library-item {
  justify-content: center;
  gap: 0;
}

.library-shortcut:hover,
.library-item:hover {
  background: var(--surface-2);
  color: var(--text-primary);
}

.library-shortcut:active,
.library-item:active {
  transform: scale(0.97);
}

.library-shortcut.is-active,
.library-item.is-active {
  background: var(--surface-2);
  color: var(--text-primary);
  font-weight: 700;
}

.library-shortcut.is-active::before,
.library-item.is-active::before {
  opacity: 1;
  transform: scaleY(1);
}

.liked-thumb {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-xs);
  background: linear-gradient(135deg, var(--blue), var(--ai-accent));
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 0.78rem;
  flex-shrink: 0;
}

.item-cover {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-xs);
  object-fit: cover;
  flex-shrink: 0;
  background: var(--surface-2);
}

.library-item-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 1;
  transition: opacity var(--transition-fast);
}

.is-collapsed .library-item-name {
  opacity: 0;
  flex: 0 0 0;
  width: 0;
  pointer-events: none;
}

.playing-dot {
  width: 7px;
  height: 7px;
  border-radius: var(--radius-pill);
  background: var(--green);
  flex-shrink: 0;
}

.library-quick-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
}

.library-quick-actions.is-stacked {
  flex-direction: column;
}

.compact-add-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  height: 30px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    border-color var(--transition-fast),
    transform var(--transition-fast);
}

.compact-btn-label {
  opacity: 1;
  transition: opacity var(--transition-fast);
}

.is-collapsed .compact-btn-label {
  opacity: 0;
  width: 0;
  overflow: hidden;
  pointer-events: none;
}

.is-stacked .compact-add-btn {
  width: 34px;
  height: 30px;
  gap: 0;
  flex: none;
}

.compact-add-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
  border-color: var(--blue);
}

.compact-add-btn:active {
  transform: scale(0.97);
}

.add-icon-stack {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--blue);
}

.add-icon-stack.is-podcast {
  color: var(--ai-accent);
}

.stack-base-icon {
  font-size: 0.86rem;
}

.stack-plus-badge {
  position: absolute;
  right: -4px;
  bottom: -3px;
  font-size: 0.52rem;
  background: var(--surface-1);
  color: var(--text-primary);
  border-radius: var(--radius-full);
  padding: 1px;
}

.library-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 2px;
}

.library-group-label {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  padding: var(--space-2) var(--space-2) var(--space-1);
  margin-top: var(--space-2);
}

.library-empty {
  font-size: 0.78rem;
  color: var(--text-muted);
  padding: var(--space-3) var(--space-2);
  text-align: center;
}
</style>
