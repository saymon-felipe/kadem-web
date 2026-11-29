<template>
  <span class="download-progress-ring-wrap" aria-hidden="true">
    <svg
      class="download-progress-ring"
      :class="{ 'is-indeterminate': isIndeterminate }"
      :width="size"
      :height="size"
      viewBox="0 0 20 20"
    >
      <circle
        class="download-progress-ring__bg"
        stroke="currentColor"
        stroke-width="2"
        fill="transparent"
        r="8"
        cx="10"
        cy="10"
      />
      <circle
        class="download-progress-ring__fill"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        fill="transparent"
        r="8"
        cx="10"
        cy="10"
        :stroke-dasharray="CIRCUMFERENCE"
        :stroke-dashoffset="dashOffset"
      />
    </svg>
  </span>
</template>

<script setup>
import { computed } from 'vue';

const CIRCUMFERENCE = 2 * Math.PI * 8;

const props = defineProps({
  progress: {
    type: Number,
    default: 0,
  },
  size: {
    type: Number,
    default: 20,
  },
});

const clampedProgress = computed(() => {
  const value = Number(props.progress);
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
});

const isIndeterminate = computed(() => clampedProgress.value <= 0);

const dashOffset = computed(() => {
  if (isIndeterminate.value) {
    return CIRCUMFERENCE * 0.75;
  }
  return CIRCUMFERENCE - (clampedProgress.value / 100) * CIRCUMFERENCE;
});
</script>

<style scoped>
.download-progress-ring-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--blue);
  line-height: 0;
}

.download-progress-ring {
  display: block;
  transform-origin: center;
}

.download-progress-ring.is-indeterminate {
  animation: download-ring-spin 1s linear infinite;
}

.download-progress-ring__bg {
  opacity: 0.22;
}

.download-progress-ring__fill {
  transition: stroke-dashoffset 0.28s ease;
  transform: rotate(-90deg);
  transform-origin: 50% 50%;
}

@keyframes download-ring-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
