<template>
  <span class="yt-badge-host">
    <button
      ref="triggerRef"
      type="button"
      class="yt-playback-badge"
      :class="{ 'is-compact': compact, 'is-open': isOpen }"
      :title="message"
      :aria-label="message"
      :aria-expanded="isOpen"
      @click.stop="togglePopover"
    >
      <svg
        class="yt-icon"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46A2.75 2.75 0 0 0 2.42 7.2 28.9 28.9 0 0 0 2 12a28.9 28.9 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95A28.9 28.9 0 0 0 22 12a28.9 28.9 0 0 0-.42-4.81ZM10 15.2V8.8l5.2 3.2L10 15.2Z"
        />
      </svg>
      <span v-if="!compact" class="yt-label">YT</span>
    </button>

    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="isOpen"
          ref="popoverRef"
          class="yt-badge-popover glass"
          role="tooltip"
          :style="popoverStyle"
          @click.stop
        >
          <span class="yt-popover-title">Reprodução via YouTube</span>
          <p class="yt-popover-text">{{ message }}</p>
        </div>
      </Transition>
    </Teleport>
  </span>
</template>

<script setup>
import { ref, onBeforeUnmount, nextTick } from "vue";

const props = defineProps({
  compact: {
    type: Boolean,
    default: false,
  },
  placement: {
    type: String,
    default: "top",
    validator: (v) => ["top", "bottom"].includes(v),
  },
  message: {
    type: String,
    default: "Mídia do YouTube online — pausa quando a tela do celular apaga. Baixe para ouvir em segundo plano.",
  },
});

const triggerRef = ref(null);
const popoverRef = ref(null);
const isOpen = ref(false);
const popoverStyle = ref({});
let autoCloseTimer = null;

function clearAutoClose() {
  if (autoCloseTimer) {
    clearTimeout(autoCloseTimer);
    autoCloseTimer = null;
  }
}

function closePopover() {
  isOpen.value = false;
  clearAutoClose();
  document.removeEventListener("pointerdown", handleOutsidePointer, true);
  document.removeEventListener("keydown", handleKeydown);
}

function handleOutsidePointer(event) {
  if (
    triggerRef.value?.contains(event.target)
    || popoverRef.value?.contains(event.target)
  ) {
    return;
  }
  closePopover();
}

function handleKeydown(event) {
  if (event.key === "Escape") closePopover();
}

function updatePosition() {
  const el = triggerRef.value;
  if (!el || typeof window === "undefined") return;
  const rect = el.getBoundingClientRect();
  const popoverWidth = 250;
  const margin = 12;
  const idealLeft = rect.left + rect.width / 2 - popoverWidth / 2;
  const left = Math.max(margin, Math.min(window.innerWidth - popoverWidth - margin, idealLeft));

  const placeTop = props.placement === "top"
    ? rect.top > 110
    : (window.innerHeight - rect.bottom) < 110;

  if (placeTop) {
    popoverStyle.value = {
      left: `${Math.round(left)}px`,
      bottom: `${Math.round(window.innerHeight - rect.top + 8)}px`,
      width: `${popoverWidth}px`,
    };
  } else {
    popoverStyle.value = {
      left: `${Math.round(left)}px`,
      top: `${Math.round(rect.bottom + 8)}px`,
      width: `${popoverWidth}px`,
    };
  }
}

async function togglePopover() {
  if (isOpen.value) {
    closePopover();
    return;
  }
  isOpen.value = true;
  await nextTick();
  updatePosition();
  document.addEventListener("pointerdown", handleOutsidePointer, true);
  document.addEventListener("keydown", handleKeydown);
  clearAutoClose();
  autoCloseTimer = setTimeout(closePopover, 5000);
}

onBeforeUnmount(() => {
  closePopover();
});
</script>

<style scoped>
.yt-badge-host {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.yt-playback-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: var(--radius-pill);
  border: none;
  background: rgba(214, 74, 46, 0.14);
  color: var(--red);
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.yt-playback-badge.is-compact {
  padding: 2px 4px;
}

.yt-playback-badge:hover,
.yt-playback-badge.is-open {
  background: rgba(214, 74, 46, 0.24);
}

.yt-playback-badge:active {
  transform: scale(0.94);
}

.yt-icon {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
}

.yt-label {
  line-height: 1;
}
</style>

<style>
.yt-badge-popover {
  position: fixed;
  z-index: 100020;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--surface-2);
  color: var(--text-primary);
  box-shadow: var(--shadow-float);
  border: 1px solid var(--glass-border);
  pointer-events: auto;
}

.yt-popover-title {
  display: block;
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--red);
  margin-bottom: 4px;
}

.yt-popover-text {
  margin: 0;
  font-size: 0.78rem;
  line-height: 1.4;
  color: var(--text-secondary);
}
</style>
