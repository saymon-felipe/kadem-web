<template>
  <header class="radio-top-bar" :class="{ 'is-compact': compact }">
    <div class="topbar-history">
      <button
        type="button"
        class="circle-btn"
        :disabled="!canGoBack"
        aria-label="Voltar"
        title="Voltar"
        @click="$emit('back')"
      >
        <font-awesome-icon :icon="faChevronLeft" />
      </button>
      <button
        type="button"
        class="circle-btn"
        :disabled="!canGoForward"
        aria-label="Avançar"
        title="Avançar"
        @click="$emit('forward')"
      >
        <font-awesome-icon :icon="faChevronRight" />
      </button>
    </div>

    <div class="topbar-search-wrap">
      <div class="search-box">
        <font-awesome-icon :icon="faMagnifyingGlass" class="search-icon" aria-hidden="true" />
        <input
          ref="searchInput"
          v-model="localQuery"
          type="search"
          class="search-input"
          placeholder="Buscar músicas, podcasts, episódios ou criadores..."
          aria-label="Buscar músicas, podcasts, episódios ou criadores"
          @input="onSearchInput"
          @keydown.enter.prevent="submitSearchNow"
        />
        <Transition name="scale-btn">
          <button
            v-if="localQuery"
            type="button"
            class="clear-search-btn"
            aria-label="Limpar busca"
            title="Limpar busca"
            @click="handleClear"
          >
            <font-awesome-icon :icon="faXmark" />
          </button>
        </Transition>
      </div>
    </div>

    <div class="topbar-actions">
      <button
        type="button"
        class="action-pill-btn"
        title="Adicionar Podcast"
        aria-label="Adicionar Podcast"
        @click="$emit('open-add-podcast')"
      >
        <font-awesome-icon :icon="faPlus" />
        <span v-if="!compact">Podcast</span>
      </button>

      <button
        type="button"
        class="circle-btn"
        :disabled="isSyncing"
        :title="isSyncing ? 'Sincronizando feeds...' : 'Sincronizar feeds de podcasts'"
        aria-label="Sincronizar feeds de podcasts"
        @click="$emit('sync-podcasts')"
      >
        <font-awesome-icon :icon="faArrowsRotate" :spin="isSyncing" />
      </button>

      <button
        type="button"
        class="circle-btn"
        title="Abrir fila e tocando agora"
        aria-label="Alternar painel lateral de fila"
        @click="$emit('toggle-drawer')"
      >
        <font-awesome-icon :icon="faBars" />
      </button>
    </div>
  </header>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue';
import {
  faArrowsRotate,
  faBars,
  faChevronLeft,
  faChevronRight,
  faMagnifyingGlass,
  faPlus,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';

const props = defineProps({
  canGoBack: { type: Boolean, default: false },
  canGoForward: { type: Boolean, default: false },
  searchQuery: { type: String, default: '' },
  isSyncing: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
});

const emit = defineEmits([
  'back',
  'forward',
  'search',
  'clear-search',
  'open-add-podcast',
  'sync-podcasts',
  'toggle-drawer',
]);

const searchInput = ref(null);
const localQuery = ref(props.searchQuery || '');
let debounceTimer = null;

watch(
  () => props.searchQuery,
  (nextVal) => {
    const normalized = nextVal || '';
    if (normalized !== localQuery.value) {
      localQuery.value = normalized;
    }
  },
);

function clearDebounce() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

function onSearchInput() {
  clearDebounce();
  const value = localQuery.value;
  if (!value.trim()) {
    emit('clear-search');
    return;
  }
  debounceTimer = setTimeout(() => {
    emit('search', value.trim());
  }, 450);
}

function submitSearchNow() {
  clearDebounce();
  const trimmed = localQuery.value.trim();
  if (!trimmed) {
    emit('clear-search');
    return;
  }
  emit('search', trimmed);
}

function handleClear() {
  clearDebounce();
  localQuery.value = '';
  emit('clear-search');
  searchInput.value?.focus();
}

onBeforeUnmount(clearDebounce);
</script>

<style scoped>
.radio-top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-5);
  min-height: 54px;
  flex-shrink: 0;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--glass-border);
  border-radius: 0;
  box-shadow: none;
}

.radio-top-bar.is-compact {
  padding: var(--space-2) var(--space-3);
  gap: var(--space-2);
}

.topbar-history,
.topbar-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
}

.circle-btn {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-pill);
  border: none;
  background: transparent;
  color: var(--text-primary);
  display: grid;
  place-items: center;
  cursor: pointer;
  font-size: 0.85rem;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.circle-btn:hover:not(:disabled) {
  background: var(--surface-2);
  color: var(--blue);
}

.circle-btn:active:not(:disabled) {
  transform: scale(0.95);
}

.circle-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.topbar-search-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  justify-content: center;
}

.search-box {
  width: 100%;
  max-width: 560px;
  height: 38px;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  background: var(--surface-1);
  border: 1px solid var(--glass-border);
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.search-box:focus-within {
  border-color: var(--blue);
  box-shadow: 0 0 0 3px rgba(53, 90, 253, 0.12);
}

.search-icon {
  color: var(--text-muted);
  font-size: 0.85rem;
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  min-width: 0;
  height: 100% !important;
  min-height: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  border: none !important;
  outline: none !important;
  box-shadow: none !important;
  background: transparent !important;
  color: var(--text-primary);
  font-size: 0.88rem !important;
}

.search-input::placeholder {
  color: var(--text-muted);
}

.search-input::-webkit-search-cancel-button {
  -webkit-appearance: none;
  appearance: none;
}

.clear-search-btn {
  width: 24px;
  height: 24px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--surface-2);
  color: var(--text-secondary);
  display: grid;
  place-items: center;
  cursor: pointer;
  font-size: 0.78rem;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.clear-search-btn:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.clear-search-btn:active {
  transform: scale(0.95);
}

.action-pill-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  height: 34px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-pill);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition:
    background var(--transition-fast),
    color var(--transition-fast),
    transform var(--transition-fast);
}

.is-compact .action-pill-btn {
  width: 34px;
  padding: 0;
}

.action-pill-btn:hover {
  background: var(--surface-2);
  color: var(--blue);
}

.action-pill-btn:active {
  transform: scale(0.95);
}
</style>
