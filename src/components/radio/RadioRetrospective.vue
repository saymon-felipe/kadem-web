<template>
  <BaseModal
    :model-value="true"
    title="Retrospectiva Kadem"
    :show-header="false"
    size="full"
    mobile-variant="center"
    custom-class="retrospective-modal"
    body-class="retrospective-body"
    @close="$emit('close')"
  >
    <section
      class="retrospective"
      :class="{ 'is-paused': paused, 'is-reduced': reducedMotion }"
      :data-chapter="chapter.id"
      :data-direction="direction"
      @keydown.left.prevent="previous"
      @keydown.right.prevent="next"
      @keydown.space.prevent="togglePauseOnKey"
      @keydown.tab="keepFocus"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <!-- Palco Cinematográfico: Luzes + Ondas SVG + Morphing Frame que acompanha a alternância esquerda/direita -->
      <div class="cinema-backdrop" aria-hidden="true">
        <div class="light-key"></div>
        <div class="light-fill"></div>
        <div class="light-accent"></div>

        <svg class="sound-ribbons" viewBox="0 0 1200 700" preserveAspectRatio="none">
          <defs>
            <linearGradient id="recap-wave-a" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0" />
              <stop offset="30%" stop-color="#8b5cf6" stop-opacity="0.52" />
              <stop offset="68%" stop-color="#38bdf8" stop-opacity="0.6" />
              <stop offset="100%" stop-color="#f0abfc" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="recap-wave-b" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#355AFD" stop-opacity="0" />
              <stop offset="40%" stop-color="#22d3ee" stop-opacity="0.42" />
              <stop offset="75%" stop-color="#c084fc" stop-opacity="0.46" />
              <stop offset="100%" stop-color="#355AFD" stop-opacity="0" />
            </linearGradient>
          </defs>
          <path
            class="ribbon-path ribbon-1"
            d="M-60,470 C220,340 420,585 720,425 C940,305 1080,455 1260,355"
            fill="none"
            stroke="url(#recap-wave-a)"
            stroke-width="2"
          />
          <path
            class="ribbon-path ribbon-2"
            d="M-60,520 C260,400 460,615 760,460 C960,355 1100,495 1260,415"
            fill="none"
            stroke="url(#recap-wave-b)"
            stroke-width="1.4"
          />
          <path
            class="ribbon-path ribbon-3"
            d="M-60,205 C240,115 480,285 780,165 C980,90 1120,210 1260,145"
            fill="none"
            stroke="url(#recap-wave-b)"
            stroke-width="1.2"
          />
        </svg>

        <!-- Ator geométrico que desliza de um lado para o outro e muda de forma entre cenas -->
        <div class="morph-frame">
          <span class="morph-inner-ring"></span>
        </div>
        <div class="morph-beam"></div>
      </div>

      <!-- Barra superior -->
      <header class="topbar">
        <div class="brand-lockup">
          <img src="@/assets/images/kadem-logo-branco.png" alt="Kadem" class="logo" />
          <span class="brand-divider" aria-hidden="true">/</span>
          <span class="brand-tag">RÁDIO FLOW · RETROSPECTIVA {{ year }}</span>
        </div>
        <button
          ref="closeButton"
          type="button"
          class="icon-button close-btn"
          aria-label="Fechar retrospectiva"
          @click="$emit('close')"
        >
          <font-awesome-icon icon="xmark" />
        </button>
      </header>

      <!-- Barra de progresso por capítulo -->
      <div class="progress" role="group" aria-label="Capítulos da retrospectiva">
        <button
          v-for="(item, i) in chapters"
          :key="item.id"
          type="button"
          :aria-label="`Ir para capítulo ${i + 1}: ${item.label}`"
          :aria-current="i === index ? 'step' : undefined"
          @click="goTo(i)"
        >
          <span
            :class="{ complete: i < index, current: i === index }"
            :style="i === index ? { transform: `scaleX(${progress / 100})` } : {}"
          ></span>
        </button>
      </div>

      <!-- Palco das Cenas (type="transition" impede o dolly-in de atrasar a troca de slide!) -->
      <div class="stage-viewport" @click="onStageTap">
        <Transition :name="`lens-${direction}`" mode="out-in" type="transition">
          <div :key="chapter.id" class="scene-transition-shell" aria-live="polite">
            <div class="dolly-layer">
              <!-- 1. INTRO: TEXTO À ESQUERDA + FOTO GRANDONA DO USUÁRIO À DIREITA -->
              <div v-if="chapter.id === 'intro'" class="split-scene intro-scene">
                <div class="scene-copy">
                  <span class="eyebrow-pill kinetic-item" style="--d: 0">
                    <font-awesome-icon icon="wand-magic-sparkles" />
                    <span>{{ firstName ? `RETROSPECTIVA DE ${firstName.toUpperCase()}` : `EDIÇÃO ${year}` }}</span>
                  </span>
                  <h1 class="hero-display">
                    <span class="kinetic-line" style="--d: 1"><span>O som do</span></span>
                    <span class="kinetic-line" style="--d: 2"><span><em>seu {{ year }}.</em></span></span>
                  </h1>
                  <div class="meta-pills kinetic-item" style="--d: 3">
                    <span class="glass-pill">1º de janeiro — 30 de novembro de {{ year }}</span>
                    <span v-if="cachedAt" class="glass-pill muted">Salvo em {{ cachedAt }}</span>
                  </div>
                </div>

                <div class="hero-portrait-card kinetic-item" style="--d: 1">
                  <img
                    :src="resolvedAvatar"
                    alt=""
                    class="portrait-bloom"
                    aria-hidden="true"
                    @error="avatarFallback"
                  />
                  <div class="portrait-frame">
                    <img
                      :src="resolvedAvatar"
                      :alt="userName || 'Seu perfil'"
                      class="portrait-img"
                      @error="avatarFallback"
                    />
                    <div class="portrait-caption">
                      <strong>{{ firstName || 'Você' }}</strong>
                      <span>Rádio Flow {{ year }}</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 2. TEMPO: DIAL À ESQUERDA + NÚMERO GIGANTE E MINI CARDS À DIREITA -->
              <div v-else-if="chapter.id === 'time'" class="split-scene split-reverse time-scene">
                <div class="time-dial-card kinetic-item" style="--d: 1" aria-hidden="true">
                  <svg viewBox="0 0 180 180" class="dial-svg">
                    <circle cx="90" cy="90" r="74" class="dial-track" />
                    <circle
                      cx="90"
                      cy="90"
                      r="74"
                      class="dial-fill"
                      :style="{ strokeDashoffset: dialDashOffset }"
                    />
                  </svg>
                  <div class="dial-center">
                    <font-awesome-icon icon="headphones" />
                    <strong>{{ yearHoursLabel }}</strong>
                    <span>de música</span>
                  </div>
                </div>

                <div class="scene-copy">
                  <span class="eyebrow-pill kinetic-item" style="--d: 0">
                    <font-awesome-icon icon="clock" />
                    <span>TEMPO DE ESCUTA</span>
                  </span>
                  <h1 class="hero-display">
                    <span class="sr-only">{{ number(timeValue) }}</span>
                    <span class="kinetic-line" style="--d: 1">
                      <span class="counter-mega" aria-hidden="true">{{ number(displayTime) }}</span>
                    </span>
                    <span class="kinetic-line" style="--d: 2">
                      <span><em>{{ timeLabel }} de música.</em></span>
                    </span>
                  </h1>
                  <div class="stat-cards-row kinetic-item" style="--d: 3">
                    <div class="mini-glass-stat">
                      <strong>{{ number(totals.active_days) }}</strong>
                      <span>dias com escuta</span>
                    </div>
                    <div v-if="averageDailyLabel" class="mini-glass-stat">
                      <strong>{{ averageDailyLabel }}</strong>
                      <span>média por dia ativo</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 3. MÊS PICO: TÍTULO À ESQUERDA + GRÁFICO EM CARD À DIREITA/ABAIXO -->
              <div v-else-if="chapter.id === 'peak'" class="peak-scene">
                <div class="peak-header">
                  <span class="eyebrow-pill cyan kinetic-item" style="--d: 0">
                    <font-awesome-icon icon="fire" />
                    <span>SEU AUGE NO ANO</span>
                  </span>
                  <h1 class="hero-display">
                    <span class="kinetic-line" style="--d: 1"><span class="capitalize">{{ peakMonth.name }}</span></span>
                    <span class="kinetic-line" style="--d: 2"><span><em>teve mais música.</em></span></span>
                  </h1>
                  <p class="description kinetic-item" style="--d: 3">
                    {{ number(Math.round(peakMonth.value / 60000)) }} minutos de reprodução só nesse mês.
                  </p>
                </div>

                <div class="recap-chart-card kinetic-item" style="--d: 3" aria-hidden="true">
                  <div class="recap-month-bars">
                    <div
                      v-for="(m, idx) in monthlySeries"
                      :key="m.key"
                      class="recap-bar-col"
                      :class="{ peak: m.key === peakMonth.key }"
                      :style="{ '--bar-delay': `${idx * 28}ms` }"
                    >
                      <span v-if="m.key === peakMonth.key" class="peak-badge">PICO</span>
                      <span class="recap-bar-track">
                        <span
                          class="recap-bar-fill"
                          :style="{ height: `${m.value > 0 ? Math.max(10, (m.value / peakMonth.value) * 100) : 5}%` }"
                        ></span>
                      </span>
                      <span class="recap-bar-label">{{ m.label }}</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 4. VARIEDADE: TEXTO À ESQUERDA + CARDS QUADRADOS EM LEQUE À DIREITA -->
              <div v-else-if="chapter.id === 'variety'" class="split-scene variety-scene">
                <div class="scene-copy">
                  <span class="eyebrow-pill kinetic-item" style="--d: 0">
                    <font-awesome-icon icon="music" />
                    <span>REPERTÓRIO &amp; RITMO</span>
                  </span>
                  <h1 class="hero-display">
                    <span class="kinetic-line" style="--d: 1">
                      <span class="counter-mega">{{ number(displaySongs) }}</span>
                      <span> <em>músicas</em></span>
                    </span>
                    <span class="kinetic-line" style="--d: 2"><span>diferentes.</span></span>
                  </h1>
                  <p class="description kinetic-item" style="--d: 3">
                    {{ number(totals.play_count || 0) }} reproduções fizeram parte da sua trilha sonora ao longo do ano.
                  </p>
                </div>

                <div class="variety-stack kinetic-item" style="--d: 1" aria-hidden="true">
                  <div class="stack-card back">
                    <span>FAIXAS ÚNICAS</span>
                    <strong>{{ number(totals.unique_songs || 0) }}</strong>
                  </div>
                  <div class="stack-card mid">
                    <span>CONCLUÍDAS</span>
                    <strong>{{ number(totals.completed_count || 0) }}</strong>
                  </div>
                  <div class="stack-card front">
                    <span>PLAYS NO ANO</span>
                    <strong>{{ number(totals.play_count || 0) }}</strong>
                  </div>
                </div>
              </div>

              <!-- 5. MÚSICA Nº 1: CARD QUADRADO DA CAPA À ESQUERDA (SEM BOLINHA PRETA!) + TEXTO À DIREITA -->
              <div v-else-if="chapter.id === 'track'" class="split-scene split-reverse track-scene">
                <div class="track-artwork-card kinetic-item" style="--d: 0">
                  <img
                    v-if="coverForTrack(topTrack)"
                    :src="coverForTrack(topTrack)"
                    alt=""
                    class="cover-bloom"
                    aria-hidden="true"
                    @error="coverFallback"
                  />
                  <div class="cover-frame">
                    <img
                      v-if="coverForTrack(topTrack)"
                      :src="coverForTrack(topTrack)"
                      alt=""
                      class="cover"
                      @error="coverFallback"
                    />
                    <span class="cover-rank-tag">
                      <font-awesome-icon icon="crown" />
                      <span>Nº 1</span>
                    </span>
                  </div>
                </div>

                <div class="scene-copy">
                  <span class="eyebrow-pill amber kinetic-item" style="--d: 1">
                    <font-awesome-icon icon="star" />
                    <span>NO TOPO DA SUA LISTA</span>
                  </span>
                  <h1 class="track-title kinetic-item" style="--d: 2">
                    {{ decode(topTrack.title) || 'Sua música mais tocada' }}
                  </h1>
                  <p v-if="topTrack.channel" class="description kinetic-item" style="--d: 3">
                    {{ decode(topTrack.channel) }}
                  </p>
                  <div class="meta-pills kinetic-item" style="--d: 4">
                    <span class="glass-pill highlight">{{ number(topTrack.play_count || 0) }} reproduções</span>
                    <span v-if="topTrack.listened_ms" class="glass-pill">
                      {{ formatMinutesLabel(topTrack.listened_ms) }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- 6. GÊNERO Nº 1: TEXTO À ESQUERDA + CARD QUADRADO DE RANKING À DIREITA -->
              <div v-else-if="chapter.id === 'genre'" class="split-scene genre-scene">
                <div class="scene-copy">
                  <span class="eyebrow-pill emerald kinetic-item" style="--d: 0">
                    <font-awesome-icon icon="tags" />
                    <span>SUA IDENTIDADE MUSICAL</span>
                  </span>
                  <h1 class="hero-display">
                    <span class="kinetic-line" style="--d: 1"><span>Seu gênero nº 1</span></span>
                    <span class="kinetic-line" style="--d: 2"><span><em>{{ topGenre.genre }}</em></span></span>
                  </h1>
                  <p class="description kinetic-item" style="--d: 3">
                    {{ number(topGenre.play_count) }} reproduções entre as faixas classificadas.
                  </p>
                </div>

                <div class="genre-square-card kinetic-item" style="--d: 1">
                  <div class="square-card-head">
                    <span>TOP ESTILOS</span>
                    <font-awesome-icon icon="chart-simple" />
                  </div>
                  <div class="recap-genre-bars">
                    <div v-for="(g, idx) in topGenres" :key="g.genre" class="recap-genre-row">
                      <div class="recap-genre-head">
                        <span>#{{ idx + 1 }} {{ g.genre }}</span>
                        <span>{{ number(g.play_count) }}</span>
                      </div>
                      <div class="recap-genre-track">
                        <span
                          class="recap-genre-fill"
                          :class="`tone-${idx}`"
                          :style="{ width: `${Math.max(14, (g.play_count / topGenre.play_count) * 100)}%` }"
                        ></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 7. ENCERRAMENTO: AÇÕES À ESQUERDA + POSTER 3D COM AVATAR À DIREITA -->
              <div v-else class="split-scene end-scene">
                <div class="scene-copy">
                  <span class="eyebrow-pill kinetic-item" style="--d: 0">
                    <font-awesome-icon icon="wand-magic-sparkles" />
                    <span>RESUMO {{ year }}</span>
                  </span>
                  <h1 class="hero-display">
                    <span class="kinetic-line" style="--d: 1"><span>Seu {{ year }}</span></span>
                    <span class="kinetic-line" style="--d: 2"><span><em>no Rádio Flow.</em></span></span>
                  </h1>
                  <p class="description kinetic-item" style="--d: 3">
                    {{ number(timeValue) }} {{ usesSeconds ? 's' : 'min' }} · {{ number(totals.active_days) }} dias com escuta · {{ number(totals.unique_songs || 0) }} faixas
                  </p>

                  <div class="end-actions kinetic-item" style="--d: 4">
                    <button type="button" class="share-button" :disabled="sharing" @click.stop="shareRetrospective">
                      <font-awesome-icon :icon="sharing ? 'spinner' : 'arrow-up-right-from-square'" :spin="sharing" />
                      <span>{{ sharing ? 'Preparando imagem…' : 'Compartilhar retrospectiva' }}</span>
                    </button>
                    <button v-if="playableCount" type="button" class="play-button" @click.stop="$emit('play-top')">
                      <font-awesome-icon icon="play" />
                      <span>{{ playableCount === 10 ? 'Ouvir meu Top 10' : 'Ouvir minhas mais tocadas' }}</span>
                    </button>
                  </div>

                  <p class="share-hint kinetic-item" style="--d: 4">
                    Compartilhe a imagem em stories ou status, ou salve no aparelho.
                  </p>
                  <p v-if="shareMessage" class="share-message" role="status">{{ shareMessage }}</p>
                </div>

                <div
                  class="poster-preview kinetic-item"
                  style="--d: 1"
                  :style="posterTiltStyle"
                  @mousemove="onPosterMove"
                  @mouseleave="resetPosterTilt"
                >
                  <div class="poster-head">
                    <div class="poster-user">
                      <img :src="resolvedAvatar" :alt="userName || 'Perfil'" @error="avatarFallback" />
                      <span>{{ firstName ? `${firstName} · ${year}` : `RETROSPECTIVA ${year}` }}</span>
                    </div>
                    <font-awesome-icon icon="music" />
                  </div>
                  <div class="poster-stat-big">
                    <strong>{{ number(timeValue) }}</strong>
                    <span>{{ timeLabel }} de música</span>
                  </div>
                  <div class="poster-meta-grid">
                    <div>
                      <small>Dias ativos</small>
                      <strong>{{ number(totals.active_days) }}</strong>
                    </div>
                    <div>
                      <small>Músicas</small>
                      <strong>{{ number(totals.unique_songs || 0) }}</strong>
                    </div>
                  </div>
                  <div v-if="topTrack" class="poster-top-track">
                    <img
                      v-if="coverForTrack(topTrack)"
                      :src="coverForTrack(topTrack)"
                      alt=""
                      @error="coverFallback"
                    />
                    <div>
                      <small>FAIXA Nº 1</small>
                      <strong>{{ decode(topTrack.title) || 'Mais tocada' }}</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Transition>
      </div>

      <!-- Controles de Rodapé -->
      <footer class="controls">
        <span class="chapter-counter">
          {{ String(index + 1).padStart(2, '0') }} <b>/</b> {{ String(chapters.length).padStart(2, '0') }}
          <em class="chapter-name-hud">· {{ chapter.label }}</em>
        </span>
        <div class="control-buttons">
          <button
            type="button"
            class="icon-button"
            :disabled="index === 0"
            aria-label="Capítulo anterior"
            @click="previous"
          >
            <font-awesome-icon icon="chevron-left" />
          </button>
          <button
            type="button"
            class="icon-button pause-button"
            :aria-label="paused ? 'Continuar retrospectiva' : 'Pausar retrospectiva'"
            @click="togglePause"
          >
            <font-awesome-icon :icon="paused ? 'play' : 'pause'" />
          </button>
          <button
            type="button"
            class="icon-button"
            :aria-label="index === chapters.length - 1 ? 'Recomeçar retrospectiva' : 'Próximo capítulo'"
            @click="next"
          >
            <font-awesome-icon :icon="index === chapters.length - 1 ? 'rotate-left' : 'chevron-right'" />
          </button>
        </div>
      </footer>
    </section>
  </BaseModal>
</template>

<script>
import BaseModal from '@/components/BaseModal.vue';
import kadem_default_music from '@/assets/images/kadem-default-music.jpg';
import kadem_default_account from '@/assets/images/kadem-default-account.jpg';
import kademLogo from '@/assets/images/kadem-logo-branco.png';
import './radioRetrospectiveMotion.css';
import { decode_html_entities } from '@/utils/string_helpers';
import { getRadioInsightsBuckets } from '@/utils/radioInsightsDates';

const numbers = new Intl.NumberFormat('pt-BR');
const CHAPTER_DURATION_MS = 7200;

export default {
  name: 'RadioRetrospective',
  components: { BaseModal },
  props: {
    year: { type: Number, required: true },
    statistics: { type: Object, required: true },
    cachedAt: { type: String, default: '' },
    userAvatar: { type: String, default: '' },
    userName: { type: String, default: '' },
    coverForTrack: { type: Function, default: () => '' },
    canPlayTrack: { type: Function, default: () => false },
  },
  emits: ['close', 'play-top'],
  data() {
    return {
      index: 0,
      progress: 0,
      paused: false,
      reducedMotion: false,
      direction: 'forward',
      rafId: null,
      lastFrameTime: null,
      motionQuery: null,
      sharing: false,
      shareMessage: '',
      touchStartX: null,
      avatarError: false,
      posterTilt: { rx: 0, ry: 0 },
    };
  },
  computed: {
    resolvedAvatar() {
      if (this.avatarError || !this.userAvatar) return kadem_default_account;
      return this.userAvatar;
    },
    firstName() {
      return (this.userName || '').trim().split(/\s+/)[0] || '';
    },
    totals() { return this.statistics?.totals || {}; },
    tracks() { return Array.isArray(this.statistics?.tracks) ? this.statistics.tracks : []; },
    topTrack() { return this.tracks[0]; },
    topGenres() { return (this.statistics?.genres || []).filter(item => item.genre).slice(0, 3); },
    topGenre() { return this.topGenres[0]; },
    playableCount() { return this.tracks.slice(0, 10).filter(track => this.canPlayTrack(track)).length; },
    monthlySeries() {
      return getRadioInsightsBuckets(this.statistics?.daily || [], { year: this.year }).slice(0, 11);
    },
    peakMonth() {
      return this.monthlySeries.filter(month => month.value >= 60000).reduce(
        (best, month) => month.value > (best?.value || 0) ? month : best, null,
      );
    },
    chapters() {
      const chapters = [{ id: 'intro', label: 'Introdução' }, { id: 'time', label: 'Tempo de reprodução' }];
      if (this.peakMonth) chapters.push({ id: 'peak', label: 'Mês mais ouvido' });
      if (this.totals.unique_songs > 1) chapters.push({ id: 'variety', label: 'Suas músicas' });
      if (this.topTrack) chapters.push({ id: 'track', label: 'Música mais ouvida' });
      if (this.topGenre) chapters.push({ id: 'genre', label: 'Seu estilo' });
      chapters.push({ id: 'end', label: 'Encerramento' });
      return chapters;
    },
    chapter() { return this.chapters[this.index] || this.chapters[0]; },
    usesSeconds() { return this.totals.listened_ms > 0 && this.totals.listened_ms < 60000; },
    timeValue() { return Math.floor((Number(this.totals.listened_ms) || 0) / (this.usesSeconds ? 1000 : 60000)); },
    timeLabel() {
      if (this.usesSeconds) return this.timeValue === 1 ? 'segundo' : 'segundos';
      return this.timeValue === 1 ? 'minuto' : 'minutos';
    },
    displayTime() {
      if (this.paused || this.reducedMotion) return this.timeValue;
      const fraction = Math.min(this.progress / 14, 1);
      return Math.round(this.timeValue * (1 - (1 - fraction) ** 3));
    },
    displaySongs() {
      const target = Number(this.totals.unique_songs) || 0;
      if (this.paused || this.reducedMotion) return target;
      const fraction = Math.min(this.progress / 14, 1);
      return Math.round(target * (1 - (1 - fraction) ** 3));
    },
    averageDailyLabel() {
      const days = Number(this.totals.active_days) || 0;
      const totalMs = Number(this.totals.listened_ms) || 0;
      if (!days || !totalMs) return '';
      const avgMin = Math.round(totalMs / days / 60000);
      if (avgMin >= 1) return `${this.number(avgMin)} min`;
      return `${Math.max(1, Math.round(totalMs / days / 1000))} s`;
    },
    yearHoursLabel() {
      const mins = Math.floor((Number(this.totals.listened_ms) || 0) / 60000);
      if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
      return `${mins} min`;
    },
    dialDashOffset() {
      const circumference = 2 * Math.PI * 74;
      if (this.reducedMotion || this.paused) return circumference * 0.16;
      const fill = Math.min(1, this.progress / 18);
      return circumference * (1 - fill * 0.84);
    },
    posterTiltStyle() {
      if (this.reducedMotion) return {};
      return {
        transform: `perspective(900px) rotateX(${this.posterTilt.rx}deg) rotateY(${this.posterTilt.ry}deg)`,
      };
    },
  },
  watch: {
    userAvatar() {
      this.avatarError = false;
    },
  },
  mounted() {
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.paused = this.motionQuery.matches;
    this.motionQuery.addEventListener('change', this.onMotionChange);
    this.$refs.closeButton?.focus();
    this.startLoop();
  },
  beforeUnmount() {
    this.motionQuery?.removeEventListener('change', this.onMotionChange);
    if (this.rafId) window.cancelAnimationFrame(this.rafId);
  },
  methods: {
    startLoop() {
      const step = (timestamp) => {
        const dt = this.lastFrameTime === null ? 0 : Math.min(64, timestamp - this.lastFrameTime);
        this.lastFrameTime = timestamp;
        if (!this.paused && !document.hidden && this.index < this.chapters.length - 1) {
          this.progress += (dt / CHAPTER_DURATION_MS) * 100;
          if (this.progress >= 100) {
            this.goTo(this.index + 1);
          }
        }
        this.rafId = window.requestAnimationFrame(step);
      };
      this.rafId = window.requestAnimationFrame(step);
    },
    formatMinutesLabel(ms) {
      const mins = Math.floor((Number(ms) || 0) / 60000);
      if (mins >= 60) return `${Math.floor(mins / 60)} h ${mins % 60} min`;
      if (mins > 0 || !ms) return `${mins} min`;
      return `${Math.ceil(ms / 1000)} s`;
    },
    onPosterMove(event) {
      if (this.reducedMotion) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      this.posterTilt = { rx: Number((-ny * 8).toFixed(2)), ry: Number((nx * 10).toFixed(2)) };
    },
    resetPosterTilt() {
      this.posterTilt = { rx: 0, ry: 0 };
    },
    onStageTap(event) {
      if (event.target.closest('button, a, input, select')) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      if (x < rect.width * 0.28) this.previous();
      else if (x > rect.width * 0.72 && this.index < this.chapters.length - 1) this.next();
    },
    onTouchStart(event) {
      this.touchStartX = event.changedTouches?.[0]?.clientX ?? null;
    },
    onTouchEnd(event) {
      if (this.touchStartX === null) return;
      const endX = event.changedTouches?.[0]?.clientX;
      if (typeof endX !== 'number') return;
      const delta = endX - this.touchStartX;
      this.touchStartX = null;
      if (Math.abs(delta) < 42) return;
      if (delta < 0 && this.index < this.chapters.length - 1) this.next();
      else if (delta > 0) this.previous();
    },
    togglePauseOnKey(event) {
      if (event.target.tagName === 'BUTTON') return;
      this.togglePause();
    },
    async shareRetrospective() {
      if (this.sharing) return;
      this.sharing = true;
      this.shareMessage = '';
      try {
        const logo = new Image();
        logo.src = kademLogo;
        await logo.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 1920;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas indisponível');

        const gradient = ctx.createLinearGradient(0, 0, 1080, 1920);
        gradient.addColorStop(0, '#090914');
        gradient.addColorStop(0.55, '#18143b');
        gradient.addColorStop(1, '#1d2258');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 1080, 1920);

        const glow = ctx.createRadialGradient(840, 420, 40, 840, 420, 620);
        glow.addColorStop(0, 'rgba(124, 58, 237, 0.34)');
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, 1080, 1920);

        ctx.drawImage(logo, 90, 100, 210, 210 * logo.height / logo.width);
        ctx.fillStyle = '#9deef3';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText(`RÁDIO FLOW  /  RETROSPECTIVA ${this.year}`, 90, 260);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 104px sans-serif';
        ctx.fillText(`Seu ${this.year}`, 90, 425);
        ctx.fillStyle = '#c8b6ff';
        ctx.fillText('em música.', 90, 540);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 88px sans-serif';
        ctx.fillText(this.number(this.timeValue), 90, 745);
        ctx.fillStyle = '#d2cdea';
        ctx.font = '36px sans-serif';
        ctx.fillText(`${this.timeLabel} de música`, 90, 805);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 88px sans-serif';
        ctx.fillText(this.number(this.totals.active_days), 90, 975);
        ctx.fillStyle = '#d2cdea';
        ctx.font = '36px sans-serif';
        ctx.fillText('dias com escuta registrada', 90, 1035);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 88px sans-serif';
        ctx.fillText(this.number(this.totals.unique_songs), 90, 1205);
        ctx.fillStyle = '#d2cdea';
        ctx.font = '36px sans-serif';
        ctx.fillText('músicas diferentes', 90, 1265);

        if (this.topTrack) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.beginPath();
          ctx.roundRect(90, 1380, 900, 210, 28);
          ctx.fill();
          ctx.fillStyle = '#9deef3';
          ctx.font = 'bold 24px sans-serif';
          ctx.fillText('FAIXA Nº 1 DO ANO', 130, 1440);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 42px sans-serif';
          const title = (this.decode(this.topTrack.title) || 'Mais tocada').slice(0, 34);
          ctx.fillText(title, 130, 1502);
          ctx.fillStyle = '#c9c2e8';
          ctx.font = '28px sans-serif';
          const detail = `${this.number(this.topTrack.play_count || 0)} reproduções${this.topGenre ? ` · Gênero nº 1: ${this.topGenre.genre}` : ''}`;
          ctx.fillText(detail, 130, 1554);
        }

        ctx.fillStyle = '#c1bde1';
        ctx.font = '28px sans-serif';
        ctx.fillText(`1º de janeiro a 30 de novembro de ${this.year}`, 90, 1770);

        const blob = await new Promise((resolve, reject) => canvas.toBlob(
          result => result ? resolve(result) : reject(new Error('Falha ao gerar imagem')), 'image/png',
        ));
        const file = new File([blob], `retrospectiva-kadem-${this.year}.png`, { type: 'image/png' });
        let shared = false;
        if (navigator.share && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: `Retrospectiva Kadem ${this.year}` });
            shared = true;
          } catch (error) {
            if (error.name === 'AbortError') return;
          }
        }
        if (!shared) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = file.name;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 60000);
          this.shareMessage = 'Imagem preparada para download. Depois, escolha-a no aplicativo desejado.';
        }
      } catch (error) {
        if (error.name !== 'AbortError') this.shareMessage = 'Não foi possível preparar ou compartilhar a imagem. Tente novamente.';
      } finally {
        this.sharing = false;
      }
    },
    decode: decode_html_entities,
    number(value) { return numbers.format(value || 0); },
    coverFallback(event) {
      if (event.target.getAttribute('src') !== kadem_default_music) event.target.src = kadem_default_music;
    },
    avatarFallback() {
      this.avatarError = true;
    },
    onMotionChange({ matches }) {
      this.reducedMotion = matches;
      if (matches) this.paused = true;
      this.lastFrameTime = null;
    },
    keepFocus(event) {
      const buttons = event.currentTarget.querySelectorAll('button:not(:disabled)');
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey ? event.target !== first : event.target !== last) return;
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    },
    goTo(targetIndex) {
      if (targetIndex === this.index) {
        this.progress = 0;
        return;
      }
      this.direction = targetIndex >= this.index ? 'forward' : 'backward';
      this.index = targetIndex;
      this.progress = 0;
      this.lastFrameTime = null;
      this.resetPosterTilt();
    },
    previous() {
      if (this.index > 0) this.goTo(this.index - 1);
    },
    next() {
      this.goTo(this.index === this.chapters.length - 1 ? 0 : this.index + 1);
    },
    togglePause() {
      this.paused = !this.paused;
      this.lastFrameTime = null;
    },
  },
};
</script>

<style scoped>
:global(.retrospective-modal) {
  width: min(1140px, 95vw);
  max-width: none;
  padding: 0;
  overflow: hidden;
  background: #080814;
  border: 1px solid rgba(167, 139, 250, 0.3);
  box-shadow: 0 32px 96px rgba(0, 0, 0, 0.8);
}

:global(.retrospective-body) {
  padding: 0;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.capitalize {
  text-transform: capitalize;
}

.retrospective {
  position: relative;
  isolation: isolate;
  min-height: min(700px, 90vh);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: #f8f7ff;
  background: radial-gradient(ellipse at 50% 42%, #151234 0%, #0a0918 65%, #060610 100%);
}

/* ---- Topbar & Progress ---- */
.topbar,
.controls {
  position: relative;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 34px;
}

.brand-lockup {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}

.logo {
  width: 72px;
  max-height: 26px;
  object-fit: contain;
  object-position: left center;
}

.brand-divider {
  color: rgba(255, 255, 255, 0.3);
  font-weight: 700;
}

.brand-tag {
  font-size: 10.5px;
  letter-spacing: 0.18em;
  font-weight: 700;
  color: rgba(226, 222, 255, 0.72);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.close-btn {
  margin-left: auto;
}

.icon-button {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(8px);
  color: #ffffff;
  font-size: 14px;
  cursor: pointer;
}

.icon-button:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.2);
}

.icon-button:focus-visible {
  outline: 2px solid #a9e9ff;
  outline-offset: 2px;
}

.icon-button:disabled {
  opacity: 0.32;
  cursor: default;
}

.progress {
  position: relative;
  z-index: 4;
  display: flex;
  gap: 6px;
  padding: 0 34px;
}

.progress button {
  flex: 1;
  height: 20px;
  padding: 8px 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.progress button::before {
  content: '';
  display: block;
  height: 3px;
  background: rgba(255, 255, 255, 0.2);
  border-radius: 4px;
}

.progress button span {
  display: block;
  width: 100%;
  height: 3px;
  margin-top: -3px;
  background: linear-gradient(90deg, #a78bfa, #67e8f9);
  border-radius: 4px;
  transform: scaleX(0);
  transform-origin: left center;
}

.progress button span.complete {
  transform: scaleX(1);
}

/* ---- Palco & Split Layouts Alternados ---- */
.stage-viewport {
  position: relative;
  z-index: 2;
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  padding: 20px clamp(24px, 6vw, 74px);
  cursor: pointer;
}

.scene-transition-shell {
  width: 100%;
  max-width: 980px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: default;
}

.dolly-layer {
  width: 100%;
}

.split-scene {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.9fr);
  align-items: center;
  gap: clamp(26px, 4.5vw, 60px);
  width: 100%;
}

.split-scene.split-reverse {
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.2fr);
}

.scene-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  text-align: left;
}

/* Tipografia & Badges */
.eyebrow-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(139, 92, 246, 0.18);
  border: 1px solid rgba(196, 181, 253, 0.34);
  backdrop-filter: blur(8px);
  color: #dff7ff;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.eyebrow-pill.cyan {
  background: rgba(6, 182, 212, 0.18);
  border-color: rgba(103, 232, 249, 0.42);
  color: #a5f3fc;
}

.eyebrow-pill.amber {
  background: rgba(245, 158, 11, 0.18);
  border-color: rgba(251, 191, 36, 0.44);
  color: #fde68a;
}

.eyebrow-pill.emerald {
  background: rgba(16, 185, 129, 0.18);
  border-color: rgba(52, 211, 153, 0.44);
  color: #a7f3d0;
}

.hero-display {
  margin: 16px 0 16px;
  font-size: clamp(2.4rem, 5.4vw, 4.6rem);
  font-weight: 850;
  line-height: 1.02;
  letter-spacing: -0.055em;
  color: #ffffff;
  overflow-wrap: anywhere;
}

.hero-display em {
  background: linear-gradient(115deg, #e0d4ff 0%, #7dd3fc 55%, #f0abfc 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  font-style: normal;
}

.counter-mega {
  font-variant-numeric: tabular-nums;
}

.description {
  max-width: 480px;
  margin: 0;
  color: rgba(232, 228, 252, 0.8);
  font-size: clamp(15px, 1.45vw, 18px);
  line-height: 1.5;
}

.meta-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}

.glass-pill {
  display: inline-flex;
  align-items: center;
  padding: 7px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(10px);
  color: #f3f0ff;
  font-size: 13px;
  font-weight: 600;
}

.glass-pill.highlight {
  background: linear-gradient(135deg, rgba(139, 92, 246, 0.36), rgba(56, 189, 248, 0.3));
  border-color: rgba(165, 243, 252, 0.44);
  color: #ffffff;
}

.glass-pill.muted {
  color: rgba(220, 215, 245, 0.72);
}

/* ---- 1. Retrato Grandão do Usuário (Card Quadrado) ---- */
.hero-portrait-card {
  position: relative;
  justify-self: center;
  width: clamp(220px, 26vw, 310px);
  aspect-ratio: 1;
}

.portrait-bloom {
  position: absolute;
  inset: -12%;
  width: 124%;
  height: 124%;
  object-fit: cover;
  border-radius: 44px;
  filter: blur(44px) saturate(1.4);
  opacity: 0.48;
  z-index: 0;
  pointer-events: none;
}

.portrait-frame {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  border-radius: 30px;
  padding: 5px;
  overflow: hidden;
  background: linear-gradient(140deg, rgba(167, 139, 250, 0.75), rgba(56, 189, 248, 0.6), rgba(240, 171, 252, 0.55));
  box-shadow: 0 28px 68px rgba(4, 2, 18, 0.65);
}

.portrait-img {
  width: 100%;
  height: 100%;
  border-radius: 26px;
  object-fit: cover;
  display: block;
  background: #141328;
}

.portrait-caption {
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 14px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 16px;
  background: rgba(10, 9, 24, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(12px);
}

.portrait-caption strong {
  font-size: 0.95rem;
  font-weight: 800;
  color: #ffffff;
}

.portrait-caption span {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #a5f3fc;
}

/* ---- 2. Tempo: Card Quadrado com Dial SVG ---- */
.time-dial-card {
  position: relative;
  justify-self: center;
  width: clamp(220px, 26vw, 290px);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  padding: 20px;
  border-radius: 30px;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.1), rgba(53, 90, 253, 0.16));
  border: 1px solid rgba(165, 243, 252, 0.24);
  backdrop-filter: blur(14px);
  box-shadow: 0 26px 64px rgba(4, 6, 28, 0.52);
}

.dial-svg {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.dial-track {
  fill: none;
  stroke: rgba(255, 255, 255, 0.12);
  stroke-width: 9;
}

.dial-fill {
  fill: none;
  stroke: #67e8f9;
  stroke-width: 9;
  stroke-linecap: round;
  stroke-dasharray: 464.95;
  transition: stroke-dashoffset 120ms linear;
}

.dial-center {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  color: #e0f2fe;
  font-size: 1.25rem;
}

.dial-center strong {
  font-size: 1.45rem;
  font-weight: 850;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}

.dial-center span {
  font-size: 0.78rem;
  color: rgba(224, 242, 254, 0.72);
}

.stat-cards-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 16px;
}

.mini-glass-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 18px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(10px);
}

.mini-glass-stat strong {
  font-size: 1.4rem;
  font-weight: 850;
  font-variant-numeric: tabular-nums;
  color: #ffffff;
}

.mini-glass-stat span {
  font-size: 0.78rem;
  color: rgba(226, 222, 248, 0.76);
}

/* ---- 3. Mês Pico ---- */
.peak-scene {
  display: flex;
  flex-direction: column;
  gap: 22px;
  width: 100%;
}

.peak-header {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.recap-chart-card {
  width: 100%;
  max-width: 760px;
  padding: 28px 24px 18px;
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(12px);
  box-shadow: 0 22px 54px rgba(4, 3, 18, 0.45);
}

.recap-month-bars {
  display: flex;
  align-items: end;
  gap: clamp(7px, 1.5vw, 16px);
  height: 142px;
}

.recap-bar-col {
  position: relative;
  flex: 1 1 0;
  height: 100%;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: 8px;
  text-align: center;
}

.peak-badge {
  position: absolute;
  top: -22px;
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 7px;
  border-radius: 999px;
  background: linear-gradient(90deg, #22d3ee, #8b5cf6);
  color: #080814;
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.1em;
}

.recap-bar-track {
  display: flex;
  align-items: end;
  border-bottom: 1px solid rgba(255, 255, 255, 0.16);
}

.recap-bar-fill {
  width: 100%;
  border-radius: 8px 8px 2px 2px;
  background: rgba(196, 181, 253, 0.34);
  transform-origin: bottom;
}

.recap-bar-col.peak .recap-bar-fill {
  background: linear-gradient(180deg, #67e8f9, #8b5cf6);
  box-shadow: 0 0 26px rgba(103, 232, 249, 0.5);
}

.recap-bar-label {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.54);
}

.recap-bar-col.peak .recap-bar-label {
  color: #67e8f9;
}

/* ---- 4. Variedade: Cards Quadrados em Leque 3D ---- */
.variety-stack {
  position: relative;
  justify-self: center;
  width: clamp(230px, 26vw, 285px);
  aspect-ratio: 1;
}

.stack-card {
  position: absolute;
  inset: 22px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 22px;
  border-radius: 24px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  backdrop-filter: blur(14px);
}

.stack-card span {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #c4b5fd;
}

.stack-card strong {
  font-size: 2.4rem;
  font-weight: 850;
  font-variant-numeric: tabular-nums;
  color: #ffffff;
}

.stack-card.back {
  background: rgba(53, 90, 253, 0.28);
  transform: translate(-18px, -16px) rotate(-8deg);
}

.stack-card.mid {
  background: rgba(124, 58, 237, 0.32);
  transform: translate(16px, 12px) rotate(6deg);
}

.stack-card.front {
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.16), rgba(167, 139, 250, 0.22));
  box-shadow: 0 24px 52px rgba(5, 3, 18, 0.5);
}

/* ---- 5. Música Nº 1: Card Quadrado Limpo com Ambient Bloom ---- */
.track-artwork-card {
  position: relative;
  justify-self: center;
  width: clamp(220px, 26vw, 300px);
  aspect-ratio: 1;
}

.cover-bloom {
  position: absolute;
  inset: -14%;
  width: 128%;
  height: 128%;
  object-fit: cover;
  border-radius: 42px;
  filter: blur(46px) saturate(1.5);
  opacity: 0.52;
  z-index: 0;
  pointer-events: none;
}

.cover-frame {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  border-radius: 28px;
  padding: 5px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.45), rgba(251, 191, 36, 0.35), rgba(167, 139, 250, 0.4));
  box-shadow: 0 28px 68px rgba(0, 0, 0, 0.62);
}

.cover {
  width: 100%;
  height: 100%;
  border-radius: 23px;
  object-fit: cover;
  display: block;
}

.cover-rank-tag {
  position: absolute;
  top: 14px;
  left: 14px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(12, 10, 28, 0.8);
  border: 1px solid rgba(251, 191, 36, 0.55);
  backdrop-filter: blur(8px);
  color: #fde68a;
  font-size: 12px;
  font-weight: 800;
}

.track-title {
  margin: 14px 0 10px;
  font-size: clamp(1.9rem, 4.1vw, 3.3rem);
  font-weight: 850;
  line-height: 1.06;
  letter-spacing: -0.04em;
  color: #ffffff;
  overflow-wrap: anywhere;
}

/* ---- 6. Gênero: Card Quadrado de Ranking ---- */
.genre-square-card {
  justify-self: center;
  width: clamp(250px, 28vw, 330px);
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 24px;
  border-radius: 28px;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.11), rgba(16, 185, 129, 0.16));
  border: 1px solid rgba(52, 211, 153, 0.28);
  backdrop-filter: blur(14px);
  box-shadow: 0 26px 64px rgba(4, 16, 24, 0.52);
}

.square-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: #a7f3d0;
}

.recap-genre-bars {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.recap-genre-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.recap-genre-head {
  display: flex;
  justify-content: space-between;
  font-size: 13.5px;
  font-weight: 700;
}

.recap-genre-track {
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}

.recap-genre-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #34d399, #22d3ee);
}

.recap-genre-fill.tone-1 { background: linear-gradient(90deg, #60a5fa, #a78bfa); }
.recap-genre-fill.tone-2 { background: linear-gradient(90deg, #f472b6, #c084fc); }

/* ---- 7. Encerramento & Poster 3D ---- */
.end-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 22px;
}

.share-button,
.play-button {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  min-height: 46px;
  padding: 11px 22px;
  border: 0;
  border-radius: 999px;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 800;
  cursor: pointer;
}

.share-button {
  background: linear-gradient(135deg, #ffffff 0%, #c4f1ff 100%);
  color: #100c24;
}

.play-button {
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #ffffff;
}

.share-button:disabled {
  opacity: 0.6;
  cursor: wait;
}

.share-hint,
.share-message {
  max-width: 440px;
  margin: 12px 0 0;
  color: rgba(226, 222, 248, 0.78);
  font-size: 13px;
  line-height: 1.45;
}

.poster-preview {
  justify-self: center;
  width: clamp(260px, 28vw, 330px);
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 24px;
  border-radius: 28px;
  background: linear-gradient(155deg, rgba(255, 255, 255, 0.13), rgba(124, 58, 237, 0.2));
  border: 1px solid rgba(255, 255, 255, 0.24);
  backdrop-filter: blur(16px);
  box-shadow: 0 28px 70px rgba(4, 2, 18, 0.62);
  transition: transform 180ms ease-out;
}

.poster-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #8be9f5;
}

.poster-user {
  display: flex;
  align-items: center;
  gap: 9px;
}

.poster-user img {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  object-fit: cover;
  border: 1.5px solid rgba(255, 255, 255, 0.5);
}

.poster-stat-big strong {
  display: block;
  font-size: clamp(2.1rem, 4vw, 2.9rem);
  font-weight: 850;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.poster-stat-big span {
  font-size: 0.88rem;
  color: #dcd6f7;
}

.poster-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.16);
}

.poster-meta-grid small {
  display: block;
  font-size: 0.72rem;
  color: #c4bce6;
}

.poster-meta-grid strong {
  font-size: 1.25rem;
  font-variant-numeric: tabular-nums;
}

.poster-top-track {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(9, 7, 24, 0.48);
}

.poster-top-track img {
  width: 44px;
  height: 44px;
  border-radius: 9px;
  object-fit: cover;
  flex-shrink: 0;
}

.poster-top-track small {
  display: block;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #9deef3;
}

.poster-top-track strong {
  display: block;
  font-size: 0.88rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 180px;
}

/* ---- Footer Controls ---- */
.controls {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
}

.chapter-counter {
  font-size: 11px;
  letter-spacing: 0.16em;
  font-weight: 700;
  color: rgba(226, 222, 255, 0.68);
}

.chapter-counter b {
  color: rgba(255, 255, 255, 0.28);
}

.chapter-name-hud {
  margin-left: 8px;
  font-style: normal;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: rgba(226, 222, 255, 0.5);
}

.control-buttons {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pause-button {
  width: 44px;
  height: 44px;
  background: rgba(255, 255, 255, 0.14);
}

@media (max-width: 820px) {
  .split-scene,
  .split-scene.split-reverse {
    grid-template-columns: minmax(0, 1fr);
    gap: 22px;
  }
  .hero-portrait-card {
    width: 180px;
    order: -1;
  }
  .track-artwork-card {
    width: 180px;
  }
  .time-dial-card,
  .variety-stack,
  .poster-preview {
    display: none;
  }
  .genre-square-card {
    width: 100%;
  }
  .chapter-name-hud {
    display: none;
  }
}

@media (max-width: 600px) {
  .retrospective {
    min-height: min(690px, 90dvh);
  }
  .topbar,
  .controls {
    padding: 15px 18px;
  }
  .progress {
    padding: 0 18px;
  }
  .stage-viewport {
    padding: 16px 18px;
  }
  .logo {
    width: 58px;
  }
  .brand-tag {
    font-size: 8.5px;
    letter-spacing: 0.12em;
  }
}
</style>
