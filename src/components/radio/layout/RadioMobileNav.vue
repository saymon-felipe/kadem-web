<template>
  <nav class="radio-mobile-nav glass" aria-label="Navegação móvel do Rádio Flow">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      type="button"
      class="mobile-nav-btn"
      :class="{ 'is-active': activeSection === tab.id }"
      :aria-current="activeSection === tab.id ? 'page' : undefined"
      @click="$emit('navigate', tab.id)"
    >
      <span class="mobile-nav-icon-row">
        <font-awesome-icon :icon="tab.icon" />
        <span
          v-if="tab.id === 'podcasts' && unplayedCount > 0"
          class="mobile-badge"
          :aria-label="`${unplayedCount} não reproduzidos`"
        >
          {{ unplayedCount > 99 ? '99+' : unplayedCount }}
        </span>
      </span>
      <span class="mobile-nav-label">{{ tab.label }}</span>
    </button>
  </nav>
</template>

<script setup>
import {
  faCompass,
  faListUl,
  faMusic,
  faPodcast,
} from '@fortawesome/free-solid-svg-icons';

defineProps({
  activeSection: {
    type: String,
    default: 'discover',
    validator: (v) => ['discover', 'music', 'podcasts', 'queue'].includes(v),
  },
  unplayedCount: { type: Number, default: 0 },
});

defineEmits(['navigate']);

const tabs = [
  { id: 'discover', label: 'Descobrir', icon: faCompass },
  { id: 'music', label: 'Músicas', icon: faMusic },
  { id: 'podcasts', label: 'Podcasts', icon: faPodcast },
  { id: 'queue', label: 'Fila', icon: faListUl },
];
</script>

<style scoped>
.radio-mobile-nav {
  height: 58px;
  min-height: 58px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  align-items: stretch;
  padding: var(--space-1) var(--space-2);
  padding-bottom: max(var(--space-1), env(safe-area-inset-bottom, 0px));
  flex-shrink: 0;
  width: 100%;
  border: none;
  border-top: 1px solid var(--glass-border);
  border-radius: 0;
  box-shadow: none;
}

.mobile-nav-btn {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-muted);
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  padding: var(--space-1);
  transition:
    color var(--transition-fast),
    background var(--transition-fast),
    transform var(--transition-fast);
}

.mobile-nav-btn::after {
  content: '';
  position: absolute;
  bottom: 2px;
  left: 50%;
  width: 18px;
  height: 3px;
  border-radius: var(--radius-pill);
  background: var(--blue);
  opacity: 0;
  transform: translateX(-50%) scaleX(0.3);
  transition:
    opacity var(--transition-fast),
    transform var(--transition-spring);
}

.mobile-nav-btn:hover {
  color: var(--text-primary);
}

.mobile-nav-btn:active {
  transform: scale(0.94);
}

.mobile-nav-btn.is-active {
  color: var(--blue);
  background: transparent;
  font-weight: 700;
}

.mobile-nav-btn.is-active::after {
  opacity: 1;
  transform: translateX(-50%) scaleX(1);
}

.mobile-nav-icon-row {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 1rem;
}

.mobile-badge {
  padding: 1px 5px;
  border-radius: var(--radius-pill);
  background: var(--blue);
  color: #ffffff;
  font-size: 0.65rem;
  font-weight: 700;
  line-height: 1.2;
}

.mobile-nav-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
</style>
