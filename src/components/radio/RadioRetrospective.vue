<template>
  <BaseModal
    :model-value="true"
    title="Retrospectiva Kadem"
    :show-header="false"
    size="full"
    mobile-variant="center"
    backdrop-class="retrospective-backdrop"
    custom-class="retrospective-modal"
    body-class="retrospective-body"
    :handle-mobile-back="!renderMode"
    @close="$emit('close')"
  >
    <section
      class="retrospective"
      :class="{ 'is-paused': paused, 'is-reduced': reducedMotion, 'is-render': renderMode, 'is-outro': renderMode && outroActive }"
      :data-chapter="chapter.id"
      :data-direction="direction"
      :data-track-themed="isTrackThemed ? 'true' : undefined"
      :style="retrospectiveThemeStyle"
      @keydown.left.prevent="previous"
      @keydown.right.prevent="next"
      @keydown.space.prevent="togglePauseOnKey"
      @keydown.tab="keepFocus"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <!-- Palco Cinematográfico: Luzes + Ondas Orgânicas Reativas à Batida + Morphing Frame -->
      <div class="cinema-backdrop" aria-hidden="true">
        <div class="light-key"></div>
        <div class="light-fill"></div>
        <div class="light-accent"></div>

        <canvas ref="waveCanvas" class="sound-ribbons-canvas" aria-hidden="true"></canvas>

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
        <div class="topbar-actions">
          <div class="volume-control" @click.stop>
            <div class="volume-slider-pop">
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                :value="effectiveVolumePercent"
                class="volume-range-input"
                aria-label="Volume da retrospectiva"
                @input="onVolumeInput"
                @click.stop
              />
            </div>
            <button
              type="button"
              class="icon-button"
              :aria-label="muted ? 'Ativar som da retrospectiva' : 'Silenciar som da retrospectiva'"
              :title="muted ? 'Ativar som' : 'Silenciar som'"
              @click.stop="toggleMute"
            >
              <font-awesome-icon :icon="volumeIcon" />
            </button>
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
        </div>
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
                    <span class="glass-pill">{{ periodRangeLabel }}</span>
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
                      <span class="variety-word"><em>músicas</em></span>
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
                    <span v-if="topTrack.listened_ms" class="glass-pill highlight">
                      {{ formatMinutesLabel(topTrack.listened_ms) }} ouvidos
                    </span>
                    <span class="glass-pill" :class="{ highlight: !topTrack.listened_ms }">
                      {{ number(topTrack.play_count || 0) }} reproduções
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
                    <template v-if="topGenre.listened_ms">
                      {{ formatMinutesLabel(topGenre.listened_ms) }} ouvidos · {{ number(topGenre.play_count) }} reproduções entre as faixas classificadas.
                    </template>
                    <template v-else>
                      {{ number(topGenre.play_count) }} reproduções entre as faixas classificadas.
                    </template>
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
                        <span class="recap-genre-name">#{{ idx + 1 }} {{ g.genre }}</span>
                        <span class="recap-genre-metric">{{ g.listened_ms ? formatMinutesLabel(g.listened_ms) : number(g.play_count) }}</span>
                      </div>
                      <div class="recap-genre-track">
                        <span
                          class="recap-genre-fill"
                          :class="`tone-${idx}`"
                          :style="{ width: `${genreBarWidth(g)}%` }"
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
                      <span>{{ sharing ? (videoAvailable ? 'Preparando vídeo…' : 'Preparando imagem…') : (videoAvailable ? 'Compartilhar vídeo' : 'Compartilhar retrospectiva') }}</span>
                    </button>
                    <button v-if="isDev && videoAvailable" type="button" class="play-button" :disabled="sharing" @click.stop="downloadRetrospectiveVideo">
                      <font-awesome-icon icon="download" />
                      <span>Baixar MP4</span>
                    </button>
                    <button v-if="playableCount" type="button" class="play-button" @click.stop="$emit('play-top')">
                      <font-awesome-icon icon="play" />
                      <span>{{ playableCount === 10 ? 'Ouvir meu Top 10' : 'Ouvir minhas mais tocadas' }}</span>
                    </button>
                  </div>

                  <p class="share-hint kinetic-item" style="--d: 4">
                    {{ videoAvailable ? 'Compartilhe o vídeo em formato retrato nos stories, status ou salve no aparelho.' : 'Compartilhe a imagem em stories ou status, ou salve no aparelho.' }}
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
                    <div class="poster-top-track-copy">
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

      <!-- Tela final do vídeo (modo de renderização): a apresentação some e entra a assinatura -->
      <Transition name="retro-outro">
        <div v-if="renderMode && outroActive" class="retro-outro" aria-hidden="true">
          <div class="outro-vignette"></div>
          <div class="outro-rings">
            <span style="--r: 0"></span>
            <span style="--r: 1"></span>
            <span style="--r: 2"></span>
          </div>
          <div class="outro-content">
            <div class="outro-logo-wrap">
              <span class="outro-logo-glow"></span>
              <img src="@/assets/images/kadem-logo-branco.png" alt="" class="outro-logo" />
            </div>
            <span class="outro-product">Rádio Flow</span>
            <span class="outro-divider"></span>
            <span class="outro-label">Retrospectiva</span>
            <strong class="outro-year">{{ year }}</strong>
            <span v-if="userName && userName.trim()" class="outro-user">{{ userName.trim() }}</span>
          </div>
        </div>
      </Transition>
    </section>
  </BaseModal>
</template>

<script>
import BaseModal from '@/components/BaseModal.vue';
import kadem_default_music from '@/assets/images/kadem-default-music.jpg';
import kadem_default_account from '@/assets/images/kadem-default-account.jpg';
import kademLogo from '@/assets/images/kadem-logo-branco.png';
import retrospectiveThemeUrl from '@/assets/audios/retrospective-theme.mp3';
import './radioRetrospectiveMotion.css';
import { decode_html_entities } from '@/utils/string_helpers';
import { getRadioInsightsBuckets } from '@/utils/radioInsightsDates';
import {
  DEFAULT_RETRO_PALETTE,
  createRetrospectiveAudioController,
  extractClientCoverPalette,
  lerpHex,
} from '@/utils/retrospectiveAudio';

const numbers = new Intl.NumberFormat('pt-BR');
const CHAPTER_DURATION_MS = 7200;
const TRACK_CLIP_DURATION_MS = 9000;
// Tela final do vídeo (só no modo de renderização): entra depois que o último capítulo termina.
const OUTRO_DURATION_MS = 5000;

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
    trackPalette: { type: Object, default: null },
    videoAvailable: { type: Boolean, default: false },
    clipAvailable: { type: Boolean, default: false },
    fetchVideoBlob: { type: Function, default: null },
    fetchClipBlob: { type: Function, default: null },
    renderMode: { type: Boolean, default: false },
    beatSampler: { type: Function, default: null },
  },
  emits: ['close', 'play-top'],
  data() {
    return {
      index: 0,
      progress: 0,
      paused: false,
      pausedByVisibility: false,
      isDev: Boolean(import.meta.env.DEV),
      muted: false,
      volume: 0.8,
      lastNonZeroVolume: 0.8,
      reducedMotion: false,
      direction: 'forward',
      rafId: null,
      lastFrameTime: null,
      outroActive: false,
      motionQuery: null,
      sharing: false,
      shareMessage: '',
      touchStartX: null,
      avatarError: false,
      posterTilt: { rx: 0, ry: 0 },
      beatPulse: 0,
      wavePhase: 0,
      colorBlend: 0,
      resolvedTrackPalette: null,
      cachedVideoBlob: null,
      clipBlobUrl: null,
      audioController: null,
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
      return getRadioInsightsBuckets(this.statistics?.daily || [], { year: this.year });
    },
    periodRangeLabel() {
      const now = new Date();
      if (this.statistics?.end_date === `${this.year}-11-30`) {
        return `1º de janeiro — 30 de novembro de ${this.year}`;
      }
      if (this.year === now.getFullYear()) {
        const formattedToday = now.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
        return `1º de janeiro — ${formattedToday} de ${this.year}`;
      }
      return `1º de janeiro — 31 de dezembro de ${this.year}`;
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
    activeTrackPalette() {
      return this.trackPalette || this.resolvedTrackPalette || null;
    },
    isTrackThemed() {
      return this.chapter?.id === 'track' && Boolean(this.activeTrackPalette);
    },
    currentChapterDurationMs() {
      return this.chapterDurationMs(this.chapter);
    },
    effectiveVolumePercent() {
      return this.muted ? 0 : Math.round(this.volume * 100);
    },
    volumeIcon() {
      const pct = this.effectiveVolumePercent;
      if (pct <= 0) return 'volume-xmark';
      if (pct <= 50) return 'volume-low';
      return 'volume-high';
    },
    retrospectiveThemeStyle() {
      const style = {
        '--beat-pulse': this.reducedMotion ? '0' : this.beatPulse.toFixed(3),
      };
      if (this.activeTrackPalette) {
        const p = this.activeTrackPalette;
        style['--track-bg-deep'] = p.bgDeep;
        style['--track-bg-mid'] = p.bgMid;
        style['--track-light-key'] = p.primary;
        style['--track-light-fill'] = p.secondary;
        style['--track-light-accent'] = p.accent;
        // Intensidade do tema da faixa (0..1), suavizada no loop: dá o fade de entrada e saída.
        style['--track-mix'] = this.colorBlend.toFixed(3);
      }
      return style;
    },
  },
  watch: {
    userAvatar() {
      this.avatarError = false;
    },
    'chapter.id'(nextId, prevId) {
      if (!this.audioController) return;
      if (nextId === 'track' && prevId !== 'track') {
        void this.audioController.enterTrackChapter(this.currentChapterDurationMs);
      } else if (prevId === 'track' && nextId !== 'track') {
        this.audioController.leaveTrackChapter();
      }
    },
    paused(nextPaused) {
      this.audioController?.setPaused(nextPaused);
    },
  },
  mounted() {
    if (this.renderMode) {
      // Modo de renderização: sem matchMedia, sem foco, sem áudio e sem listeners de visibilidade/motion.
      this.reducedMotion = false;
      this.paused = false;
    } else {
      this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = this.motionQuery.matches;
      this.paused = this.motionQuery.matches;
      this.motionQuery.addEventListener('change', this.onMotionChange);
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      document.addEventListener('freeze', this.onPageHide);
      window.addEventListener('pagehide', this.onPageHide);
      window.addEventListener('beforeunload', this.onPageHide);
      this.$refs.closeButton?.focus();
    }
    this.startLoop();

    if (!this.renderMode) {
      this.audioController = createRetrospectiveAudioController({
        themeUrl: retrospectiveThemeUrl,
        initialVolume: this.volume,
      });
      if (!this.paused) {
        void this.audioController.start();
        if (this.chapter?.id === 'track') {
          void this.audioController.enterTrackChapter(this.currentChapterDurationMs);
        }
      }
    }

    if (!this.trackPalette && this.topTrack) {
      const coverSrc = this.coverForTrack(this.topTrack);
      if (coverSrc) {
        void extractClientCoverPalette(coverSrc).then((palette) => {
          if (palette && (this.audioController || this.renderMode)) this.resolvedTrackPalette = palette;
        });
      }
    }

    if (this.clipAvailable && this.fetchClipBlob && !this.renderMode) {
      void this.fetchClipBlob()
        .then((clipBlob) => {
          if (!clipBlob || !this.audioController) return;
          this.clipBlobUrl = URL.createObjectURL(clipBlob);
          this.audioController.setClipBlobUrl(this.clipBlobUrl);
        })
        .catch(() => {
          this.clipBlobUrl = null;
        });
    }
  },
  beforeUnmount() {
    this.motionQuery?.removeEventListener('change', this.onMotionChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('freeze', this.onPageHide);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('beforeunload', this.onPageHide);
    if (this.rafId) window.cancelAnimationFrame(this.rafId);
    this.audioController?.destroy();
    this.audioController = null;
    if (this.clipBlobUrl) URL.revokeObjectURL(this.clipBlobUrl);
  },
  methods: {
    startLoop() {
      const step = (timestamp) => {
        const dt = this.lastFrameTime === null ? 0 : Math.min(64, timestamp - this.lastFrameTime);
        this.lastFrameTime = timestamp;
        if (!this.paused && (this.renderMode || !document.hidden) && this.index < this.chapters.length - 1) {
          this.progress += (dt / this.currentChapterDurationMs) * 100;
          if (this.progress >= 100) {
            this.goTo(this.index + 1);
          }
        } else if (this.renderMode && !this.outroActive && this.index === this.chapters.length - 1) {
          // No vídeo o último capítulo também corre e, ao terminar, dá lugar à tela final.
          this.progress = Math.min(100, this.progress + (dt / this.currentChapterDurationMs) * 100);
          if (this.progress >= 100) this.outroActive = true;
        }
        let rawBeat;
        if (this.beatSampler) rawBeat = this.beatSampler(timestamp);
        else rawBeat = this.audioController ? this.audioController.sampleBeatEnergy(timestamp) : 0.2;
        this.beatPulse = this.reducedMotion ? 0 : rawBeat;
        const targetBlend = this.isTrackThemed ? 1 : 0;
        // Fade do tema da faixa por tempo (independe do fps): ~95% em 0,9 s, na entrada e na saída.
        this.colorBlend += (targetBlend - this.colorBlend) * (1 - Math.exp(-dt / 300));
        this.wavePhase += (dt / 1000) * (this.reducedMotion ? 0.35 : (1.1 + this.beatPulse * 1.45));
        this.drawOrganicWaves();
        this.rafId = window.requestAnimationFrame(step);
      };
      this.rafId = window.requestAnimationFrame(step);
    },
    drawOrganicWaves() {
      const canvas = this.$refs.waveCanvas;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, targetW, targetH);
      const palette = this.activeTrackPalette || DEFAULT_RETRO_PALETTE;
      const mix = this.colorBlend;
      const beat = this.beatPulse;
      const c1 = lerpHex(DEFAULT_RETRO_PALETTE.primary, palette.primary, mix, 0.85);
      const c2 = lerpHex(DEFAULT_RETRO_PALETTE.secondary, palette.secondary, mix, 0.88);
      const c3 = lerpHex(DEFAULT_RETRO_PALETTE.accent, palette.accent, mix, 0.82);

      const waves = [
        { yFrac: 0.70, amp: (20 + beat * 34) * dpr, freq: 1.85, speed: 1.0, width: 2.2 * dpr, alpha: 0.44 + beat * 0.24 },
        { yFrac: 0.76, amp: (16 + beat * 28) * dpr, freq: 2.35, speed: -0.78, width: 1.6 * dpr, alpha: 0.34 + beat * 0.22 },
        { yFrac: 0.26, amp: (14 + beat * 24) * dpr, freq: 1.65, speed: 0.62, width: 1.5 * dpr, alpha: 0.28 + beat * 0.18 },
        { yFrac: 0.83, amp: (12 + beat * 22) * dpr, freq: 2.95, speed: 1.32, width: 1.2 * dpr, alpha: 0.24 + beat * 0.16 },
      ];

      waves.forEach((wave, idx) => {
        const grad = ctx.createLinearGradient(0, 0, targetW, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.28, idx % 2 === 0 ? c1 : c2);
        grad.addColorStop(0.68, idx % 2 === 0 ? c2 : c3);
        grad.addColorStop(1, 'rgba(255,255,255,0)');

        ctx.save();
        ctx.globalAlpha = Math.min(1, wave.alpha);
        ctx.strokeStyle = grad;
        ctx.lineWidth = wave.width;
        ctx.beginPath();
        const baseY = targetH * wave.yFrac;
        const stepX = Math.max(12, Math.round(targetW / 56));
        for (let x = -stepX; x <= targetW + stepX; x += stepX) {
          const nx = x / targetW;
          const y = baseY
            + Math.sin(nx * Math.PI * wave.freq + this.wavePhase * wave.speed + idx * 1.4) * wave.amp
            + Math.cos(nx * Math.PI * (wave.freq * 0.6) - this.wavePhase * wave.speed * 0.7) * (wave.amp * 0.42);
          if (x === -stepX) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      });
    },
    toggleMute() {
      if (this.muted || this.volume <= 0.001) {
        this.muted = false;
        this.volume = this.lastNonZeroVolume > 0.05 ? this.lastNonZeroVolume : 0.8;
        this.audioController?.setVolume(this.volume);
        this.audioController?.setMuted(false);
        return;
      }
      this.muted = true;
      this.audioController?.setMuted(true);
    },
    onVolumeInput(event) {
      const pct = Number(event?.target?.value ?? 80);
      const next = Math.min(1, Math.max(0, pct / 100));
      this.volume = next;
      if (next > 0.001) {
        this.lastNonZeroVolume = next;
        this.muted = false;
      } else {
        this.muted = true;
      }
      this.audioController?.setVolume(next);
    },
    formatMinutesLabel(ms) {
      const mins = Math.floor((Number(ms) || 0) / 60000);
      if (mins >= 60) return `${Math.floor(mins / 60)} h ${mins % 60} min`;
      if (mins > 0 || !ms) return `${mins} min`;
      return `${Math.ceil(ms / 1000)} s`;
    },
    genreBarWidth(genreItem) {
      const top = this.topGenre;
      if (!top) return 14;
      const ratio = (top.listened_ms || 0) > 0
        ? (genreItem.listened_ms || 0) / top.listened_ms
        : ((top.play_count || 0) > 0 ? (genreItem.play_count || 0) / top.play_count : 0);
      return Math.min(100, Math.max(14, Math.round(ratio * 100)));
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
    async getVideoFile() {
      if (!this.cachedVideoBlob) {
        this.cachedVideoBlob = await this.fetchVideoBlob();
      }
      return new File([this.cachedVideoBlob], `retrospectiva-kadem-${this.year}.mp4`, { type: 'video/mp4' });
    },
    triggerBlobDownload(blob, fileName) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    async downloadRetrospectiveVideo() {
      if (this.sharing || !this.videoAvailable || !this.fetchVideoBlob) return;
      this.sharing = true;
      this.shareMessage = '';
      try {
        const file = await this.getVideoFile();
        this.triggerBlobDownload(file, file.name);
        this.shareMessage = 'Vídeo MP4 baixado com sucesso.';
      } catch {
        this.shareMessage = 'Não foi possível baixar o vídeo agora. Tente novamente.';
      } finally {
        this.sharing = false;
      }
    },
    async shareRetrospective() {
      if (this.sharing) return;
      this.sharing = true;
      this.shareMessage = '';
      try {
        if (this.videoAvailable && this.fetchVideoBlob) {
          const file = await this.getVideoFile();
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
            this.triggerBlobDownload(file, file.name);
            this.shareMessage = 'Vídeo MP4 preparado para download. Depois, escolha-o no aplicativo desejado.';
          }
          return;
        }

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
          const trackMetric = this.topTrack.listened_ms
            ? `${this.formatMinutesLabel(this.topTrack.listened_ms)} · ${this.number(this.topTrack.play_count || 0)} reproduções`
            : `${this.number(this.topTrack.play_count || 0)} reproduções`;
          const detail = `${trackMetric}${this.topGenre ? ` · Gênero nº 1: ${this.topGenre.genre}` : ''}`;
          ctx.fillText(detail, 130, 1554);
        }

        ctx.fillStyle = '#c1bde1';
        ctx.font = '28px sans-serif';
        ctx.fillText(this.periodRangeLabel, 90, 1770);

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
    onVisibilityChange() {
      if (document.hidden) {
        this.pausedByVisibility = true;
        this.lastFrameTime = null;
        this.audioController?.setPaused(true);
        return;
      }
      if (this.pausedByVisibility) {
        this.pausedByVisibility = false;
        this.lastFrameTime = null;
        if (!this.paused) {
          this.audioController?.setPaused(false);
        }
      }
    },
    onPageHide() {
      this.pausedByVisibility = true;
      this.lastFrameTime = null;
      this.audioController?.setPaused(true);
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
    chapterDurationMs(chapter) {
      return chapter?.id === 'track' && this.clipAvailable
        ? TRACK_CLIP_DURATION_MS
        : CHAPTER_DURATION_MS;
    },
    getRenderTimeline() {
      const chapters = this.chapters.map((item) => ({
        id: item.id,
        label: item.label,
        durationMs: this.chapterDurationMs(item),
      }));
      if (this.renderMode) {
        chapters.push({ id: 'outro', label: 'Tela final', durationMs: OUTRO_DURATION_MS });
      }
      const totalMs = chapters.reduce((sum, item) => sum + item.durationMs, 0);
      return { chapters, totalMs };
    },
  },
};
</script>

<style scoped>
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
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-height: 0;
  max-height: 100%;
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
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: clamp(12px, 2vh, 18px) clamp(18px, 3vw, 34px);
}

.brand-lockup {
  display: flex;
  align-items: center;
  gap: 11px;
  flex: 1 1 auto;
  min-width: 0;
}

.logo {
  width: 72px;
  max-height: 26px;
  flex-shrink: 0;
  object-fit: contain;
  object-position: left center;
}

.brand-divider {
  flex-shrink: 0;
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
  margin-left: 0;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
  flex-shrink: 0;
}

.volume-control {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
}

.volume-slider-pop {
  display: flex;
  align-items: center;
  width: 0;
  opacity: 0;
  overflow: hidden;
  padding: 0;
  border-radius: 999px;
  background: rgba(16, 14, 38, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(10px);
  pointer-events: none;
  transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease, padding 220ms ease;
}

.volume-control:hover .volume-slider-pop,
.volume-control:focus-within .volume-slider-pop {
  width: 112px;
  opacity: 1;
  padding: 0 12px;
  height: 36px;
  pointer-events: auto;
}

.volume-range-input {
  width: 100%;
  accent-color: #67e8f9;
  cursor: pointer;
}

.variety-word {
  margin-left: 0.24em;
}

.icon-button {
  display: grid;
  place-items: center;
  flex-shrink: 0;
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
  flex-shrink: 0;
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
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  padding: clamp(10px, 2.2vh, 22px) clamp(20px, 5vw, 68px);
  cursor: pointer;
}

.scene-transition-shell {
  width: 100%;
  max-width: 980px;
  margin: auto 0;
  align-self: center;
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
  font-size: clamp(2.2rem, 5.2vw, 4.5rem);
  font-weight: 850;
  line-height: 1.08;
  letter-spacing: -0.045em;
  color: #ffffff;
  overflow-wrap: break-word;
  word-break: normal;
  max-width: 100%;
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
  white-space: nowrap;
}

.recap-bar-col:first-child .peak-badge {
  left: 0;
  transform: none;
}

.recap-bar-col:last-child .peak-badge {
  left: auto;
  right: 0;
  transform: none;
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
  font-size: clamp(1.75rem, 3.8vw, 3.1rem);
  font-weight: 850;
  line-height: 1.12;
  letter-spacing: -0.035em;
  color: #ffffff;
  overflow-wrap: break-word;
  word-break: normal;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 100%;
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
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  font-size: 13.5px;
  font-weight: 700;
}

.recap-genre-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}

.recap-genre-metric {
  flex-shrink: 0;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  color: rgba(235, 232, 255, 0.88);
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

.poster-top-track-copy {
  min-width: 0;
  flex: 1 1 auto;
  text-align: left;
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
  max-width: 100%;
}

/* ---- Footer Controls ---- */
.controls {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 12px;
}

.chapter-counter {
  justify-self: start;
  white-space: nowrap;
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
  justify-self: center;
  display: flex;
  align-items: center;
  gap: 10px;
}

.pause-button {
  width: 44px;
  height: 44px;
  background: rgba(255, 255, 255, 0.14);
}

@media (max-height: 760px) {
  .hero-display {
    margin: 10px 0 8px;
    font-size: clamp(2rem, 4.2vw, 3.3rem);
  }

  .recap-chart-card {
    padding: 20px 18px 14px;
  }

  .recap-month-bars {
    height: 110px;
  }

  .hero-portrait-card,
  .time-dial-card,
  .track-artwork-card {
    width: clamp(180px, 22vw, 250px);
  }

  .poster-preview {
    width: clamp(235px, 25vw, 290px);
    padding: 18px;
    gap: 12px;
  }
}

@media (max-width: 820px) {
  .split-scene,
  .split-scene.split-reverse {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    gap: 20px;
    text-align: center;
  }

  .scene-copy,
  .peak-header {
    align-items: center;
    text-align: center;
    width: 100%;
    max-width: 460px;
  }

  .peak-scene {
    align-items: center;
    gap: 18px;
  }

  .hero-display {
    margin: 12px 0 10px;
    font-size: clamp(1.9rem, 7.6vw, 2.85rem);
  }

  .track-title {
    margin: 10px 0 8px;
    font-size: clamp(1.4rem, 5.6vw, 2.15rem);
    text-align: center;
  }

  .description,
  .share-hint,
  .share-message {
    max-width: 380px;
    text-align: center;
    margin-inline: auto;
    font-size: 14.5px;
  }

  .meta-pills,
  .end-actions {
    justify-content: center;
    width: 100%;
  }

  .stat-cards-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
    width: 100%;
    max-width: 340px;
    gap: 10px;
    margin-top: 14px;
  }

  .mini-glass-stat {
    align-items: center;
    text-align: center;
    padding: 10px 12px;
  }

  .hero-portrait-card {
    width: clamp(140px, 34vw, 176px);
    order: -1;
  }

  .portrait-frame {
    border-radius: 24px;
    padding: 4px;
  }

  .portrait-img {
    border-radius: 20px;
  }

  .portrait-caption {
    left: 8px;
    right: 8px;
    bottom: 8px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    padding: 6px 10px;
    border-radius: 12px;
    text-align: center;
  }

  .portrait-caption strong {
    max-width: 100%;
    font-size: 0.84rem;
  }

  .portrait-caption span {
    font-size: 0.64rem;
  }

  .time-dial-card {
    width: clamp(146px, 38vw, 184px);
    padding: 14px;
    border-radius: 24px;
  }

  .dial-center {
    font-size: 1rem;
    gap: 2px;
  }

  .dial-center strong {
    font-size: 1.15rem;
  }

  .dial-center span {
    font-size: 0.68rem;
  }

  .recap-chart-card {
    max-width: 460px;
    padding: 28px 14px 14px;
    border-radius: 20px;
  }

  .recap-month-bars {
    gap: 5px;
    height: 124px;
  }

  .recap-bar-label {
    font-size: clamp(8px, 2.2vw, 10px);
    white-space: nowrap;
  }

  .variety-stack {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    width: 100%;
    max-width: 380px;
    aspect-ratio: auto;
  }

  .stack-card {
    position: static;
    inset: auto;
    padding: 12px 8px;
    border-radius: 16px;
    align-items: center;
    justify-content: center;
    gap: 6px;
    text-align: center;
  }

  .stack-card.back,
  .stack-card.mid,
  .stack-card.front {
    transform: none;
    box-shadow: 0 12px 28px rgba(5, 3, 18, 0.35);
  }

  .stack-card span {
    font-size: 9px;
    letter-spacing: 0.08em;
    line-height: 1.2;
  }

  .stack-card strong {
    font-size: 1.35rem;
    line-height: 1.1;
  }

  .track-artwork-card {
    width: clamp(156px, 42vw, 200px);
  }

  .cover-frame {
    border-radius: 22px;
    padding: 4px;
  }

  .cover {
    border-radius: 18px;
  }

  .cover-rank-tag {
    top: 10px;
    left: 10px;
    padding: 4px 10px;
    font-size: 11px;
  }

  .genre-square-card {
    width: 100%;
    max-width: 380px;
    padding: 18px;
    border-radius: 22px;
    gap: 14px;
  }

  .poster-preview {
    width: 100%;
    max-width: 360px;
    padding: 16px 18px;
    border-radius: 22px;
    gap: 12px;
    text-align: left;
  }

  .poster-stat-big strong {
    font-size: 2rem;
  }

  .poster-meta-grid {
    padding-top: 10px;
  }

  .chapter-name-hud {
    display: none;
  }
}

@media (max-width: 768px) {
  .retrospective {
    min-height: 100dvh;
    height: 100dvh;
    padding-top: env(safe-area-inset-top, 0px);
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
}

@media (max-width: 600px) {
  .topbar,
  .controls {
    padding: 12px 16px;
    gap: 10px;
  }

  .progress {
    padding: 0 16px;
    gap: 4px;
  }

  .stage-viewport {
    padding: 12px 16px;
  }

  .logo {
    width: 56px;
  }

  .brand-tag {
    font-size: 9px;
    letter-spacing: 0.1em;
  }

  .eyebrow-pill {
    padding: 5px 11px;
    font-size: 10px;
    letter-spacing: 0.13em;
  }

  .glass-pill {
    padding: 6px 12px;
    font-size: 12px;
  }

  .end-actions {
    flex-direction: column;
    align-items: stretch;
    max-width: 340px;
    margin-top: 16px;
    gap: 10px;
  }

  .share-button,
  .play-button {
    width: 100%;
    justify-content: center;
    min-height: 44px;
    padding: 10px 18px;
    font-size: 0.88rem;
  }

  .recap-chart-card {
    padding: 20px 10px 10px;
  }

  .recap-month-bars {
    gap: 3px;
    height: 88px;
  }

  .poster-preview {
    padding: 12px 14px;
    gap: 8px;
  }

  .poster-stat-big strong {
    font-size: 1.65rem;
  }

  .hero-display {
    margin: 8px 0 6px;
    font-size: clamp(1.65rem, 6.4vw, 2.4rem);
  }

  .split-scene,
  .split-scene.split-reverse {
    gap: 12px;
  }

  .pause-button {
    width: 42px;
    height: 42px;
  }
}

@media (max-height: 700px) and (min-width: 821px) {
  .topbar,
  .controls {
    padding: 14px 28px;
  }

  .stage-viewport {
    padding: 12px clamp(24px, 5vw, 60px);
  }

  .hero-display {
    margin: 10px 0;
    font-size: clamp(2rem, 4.4vw, 3.6rem);
  }
}

/* Modo de renderização (captura): oculta controles sem alterar o layout. */
.retrospective.is-render .topbar-actions,
.retrospective.is-render .control-buttons,
.retrospective.is-render .end-actions,
.retrospective.is-render .share-hint,
.retrospective.is-render .share-message {
  visibility: hidden;
}

.retrospective.is-render,
.retrospective.is-render * {
  cursor: none !important;
}

.retrospective.is-render *:focus,
.retrospective.is-render *:focus-visible {
  outline: none !important;
}

/* ---- Tela final do vídeo (modo de renderização) ---- */
.retrospective.is-outro .topbar,
.retrospective.is-outro .progress,
.retrospective.is-outro .stage-viewport,
.retrospective.is-outro .controls,
.retrospective.is-outro .morph-frame,
.retrospective.is-outro .morph-beam {
  opacity: 0;
  filter: blur(6px);
  transition: opacity 650ms ease, filter 650ms ease;
}

.retro-outro {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  pointer-events: none;
}

.retro-outro-enter-active {
  transition: opacity 700ms ease;
}

.retro-outro-enter-from {
  opacity: 0;
}

.outro-vignette {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 50% 46%, rgba(124, 58, 237, 0.28) 0%, rgba(53, 90, 253, 0.12) 32%, transparent 62%),
    radial-gradient(ellipse at 50% 50%, rgba(6, 6, 16, 0.35) 0%, rgba(6, 6, 16, 0.82) 78%, #060610 100%);
  animation: outro-breathe 4.2s ease-in-out infinite alternate;
}

.outro-rings {
  position: absolute;
  top: 40%;
  left: 50%;
  width: 0;
  height: 0;
}

.outro-rings span {
  position: absolute;
  left: 50%;
  top: 50%;
  width: min(78vw, 520px);
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid rgba(196, 181, 253, 0.32);
  box-shadow: 0 0 40px rgba(124, 58, 237, 0.18) inset;
  transform: translate(-50%, -50%) scale(0.2);
  opacity: 0;
  animation: outro-ring 3.6s cubic-bezier(0.22, 0.61, 0.36, 1) infinite;
  animation-delay: calc(0.35s + var(--r) * 1.2s);
}

.outro-content {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 0 28px;
  animation: outro-dolly 5s linear both;
}

.outro-logo-wrap {
  position: relative;
  display: grid;
  place-items: center;
  margin-bottom: clamp(14px, 2.6vh, 22px);
}

.outro-logo-glow {
  position: absolute;
  width: 170%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(167, 139, 250, 0.45) 0%, rgba(53, 90, 253, 0.18) 38%, transparent 68%);
  filter: blur(8px);
  opacity: 0;
  animation: outro-glow-in 1.2s ease-out 0.45s both, outro-glow-pulse 2.4s ease-in-out 1.65s infinite alternate;
}

.outro-logo {
  position: relative;
  width: clamp(150px, 42vw, 240px);
  height: auto;
  object-fit: contain;
  filter: drop-shadow(0 10px 30px rgba(124, 58, 237, 0.45));
  animation: outro-logo-in 1s cubic-bezier(0.16, 1, 0.3, 1) 0.4s both;
}

.outro-product {
  font-size: clamp(0.95rem, 4.2vw, 1.35rem);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.34em;
  margin-right: -0.34em;
  color: #e0d4ff;
  animation: outro-track-in 1s cubic-bezier(0.16, 1, 0.3, 1) 0.95s both;
}

.outro-divider {
  display: block;
  width: clamp(64px, 22vw, 120px);
  height: 2px;
  margin: clamp(18px, 3.2vh, 28px) 0 clamp(14px, 2.4vh, 20px);
  border-radius: 2px;
  background: linear-gradient(90deg, transparent, #7dd3fc 20%, #c4b5fd 50%, #f0abfc 80%, transparent);
  transform-origin: center;
  animation: outro-divider-in 0.8s cubic-bezier(0.65, 0, 0.35, 1) 1.35s both;
}

.outro-label {
  font-size: clamp(0.72rem, 3vw, 0.9rem);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.28em;
  margin-right: -0.28em;
  color: rgba(248, 247, 255, 0.62);
  animation: outro-rise 0.8s cubic-bezier(0.16, 1, 0.3, 1) 1.55s both;
}

.outro-year {
  font-size: clamp(3.6rem, 19vw, 6.5rem);
  font-weight: 850;
  line-height: 1;
  letter-spacing: -0.04em;
  margin-top: 4px;
  background: linear-gradient(115deg, #e0d4ff 0%, #7dd3fc 50%, #f0abfc 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 8px 26px rgba(125, 211, 252, 0.22));
  animation: outro-year-in 1s cubic-bezier(0.16, 1, 0.3, 1) 1.7s both;
}

.outro-user {
  margin-top: clamp(14px, 2.6vh, 22px);
  padding: 8px 20px;
  border-radius: 999px;
  border: 1px solid rgba(196, 181, 253, 0.32);
  background: rgba(124, 58, 237, 0.16);
  font-size: clamp(0.95rem, 4vw, 1.2rem);
  font-weight: 650;
  color: #ffffff;
  max-width: 86vw;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  animation: outro-rise 0.9s cubic-bezier(0.16, 1, 0.3, 1) 2.15s both;
}

@keyframes outro-breathe {
  from { opacity: 0.85; }
  to { opacity: 1; }
}

@keyframes outro-ring {
  0% { transform: translate(-50%, -50%) scale(0.2); opacity: 0; }
  18% { opacity: 0.9; }
  100% { transform: translate(-50%, -50%) scale(1.25); opacity: 0; }
}

@keyframes outro-dolly {
  from { transform: scale(0.97); }
  to { transform: scale(1.03); }
}

@keyframes outro-logo-in {
  from { opacity: 0; transform: scale(0.78); filter: blur(14px) drop-shadow(0 10px 30px rgba(124, 58, 237, 0)); }
  to { opacity: 1; transform: scale(1); filter: blur(0) drop-shadow(0 10px 30px rgba(124, 58, 237, 0.45)); }
}

@keyframes outro-glow-in {
  from { opacity: 0; transform: scale(0.6); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes outro-glow-pulse {
  from { opacity: 0.75; transform: scale(0.96); }
  to { opacity: 1; transform: scale(1.06); }
}

@keyframes outro-track-in {
  from { opacity: 0; letter-spacing: 0.7em; margin-right: -0.7em; filter: blur(6px); }
  to { opacity: 1; letter-spacing: 0.34em; margin-right: -0.34em; filter: blur(0); }
}

@keyframes outro-divider-in {
  from { opacity: 0; transform: scaleX(0); }
  to { opacity: 1; transform: scaleX(1); }
}

@keyframes outro-rise {
  from { opacity: 0; transform: translateY(14px); filter: blur(4px); }
  to { opacity: 1; transform: translateY(0); filter: blur(0); }
}

@keyframes outro-year-in {
  from { opacity: 0; transform: translateY(18px) scale(0.92); filter: blur(8px) drop-shadow(0 8px 26px rgba(125, 211, 252, 0)); }
  to { opacity: 1; transform: translateY(0) scale(1); filter: blur(0) drop-shadow(0 8px 26px rgba(125, 211, 252, 0.22)); }
}
</style>
