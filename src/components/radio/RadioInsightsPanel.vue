<template>
  <section class="insights-container">
    <div class="insights-view">
      <!-- Cabeçalho limpo no padrão visual do Radio Flow -->
      <header class="insights-header">
        <div class="insights-title-block">
          <span class="insights-eyebrow">
            <font-awesome-icon icon="chart-simple" />
            <span>Insights</span>
          </span>
          <h2 class="insights-title">Sua escuta</h2>
          <p class="insights-subtitle">
            Estatísticas, hábitos de reprodução e classificações do Rádio Flow.
          </p>
        </div>
      </header>

      <!-- Banner Sazonal da Retrospectiva (Dezembro) -->
      <section v-if="isDecember" class="season-banner" aria-labelledby="retrospective-heading">
        <div class="season-aurora" aria-hidden="true"></div>
        <div class="season-waves" aria-hidden="true">
          <i></i><i></i><i></i>
        </div>
        <div class="season-content">
          <div class="season-copy">
            <span class="season-badge">
              <font-awesome-icon icon="wand-magic-sparkles" />
              <span>Especial de fim de ano</span>
            </span>
            <h3 id="retrospective-heading">Retrospectiva Kadem {{ currentYear }}</h3>
            <p class="season-subtitle">
              {{ retrospectiveBannerSubtitle }}
            </p>
          </div>
          <div class="season-actions">
            <button
              ref="retrospectiveButton"
              type="button"
              class="season-button"
              :disabled="loadingRetrospective || isRetroGenerating"
              @click="openRetrospective"
            >
              <font-awesome-icon
                :icon="(loadingRetrospective || isRetroGenerating) ? 'spinner' : (retrospectiveStatus === 'ready' ? 'play' : 'wand-magic-sparkles')"
                :spin="loadingRetrospective || isRetroGenerating"
              />
              <span>{{ retrospectiveButtonLabel }}</span>
              <font-awesome-icon v-if="!loadingRetrospective && !isRetroGenerating" icon="arrow-right" class="cta-arrow" />
            </button>
          </div>
          <div v-if="isRetroGenerating" class="season-progress" aria-live="polite">
            <div class="season-progress-head">
              <span class="season-progress-stage">{{ retrospectiveProgressStage }}</span>
              <strong class="season-progress-pct">{{ retrospectiveProgressPercent }}%</strong>
            </div>
            <div
              class="season-progress-track"
              role="progressbar"
              :aria-valuenow="retrospectiveProgressPercent"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <span class="season-progress-fill" :style="{ width: `${retrospectiveProgressPercent}%` }"></span>
            </div>
          </div>
          <p v-if="retrospectiveMessage || store.retrospectiveError" class="season-message" role="status">
            {{ retrospectiveMessage || store.retrospectiveError }}
          </p>
        </div>
      </section>

      <!-- Barra de Navegação por Abas + Filtros -->
      <div class="insights-toolbar">
        <KademTabs
          :model-value="selected"
          :tabs="tabsWithMeta"
          variant="pills"
          aria-label="Estatísticas e suas músicas"
          class="insights-tabs"
          @update:model-value="selectTab"
        />

        <div class="toolbar-right">
          <Transition name="control-reveal">
            <div v-if="selected === 'overview' || selected === 'ranked'" class="period-controls">
              <div
                class="period-segmented"
                role="group"
                aria-label="Período"
                :style="{ '--active-index': activePeriodIndex }"
              >
                <span class="period-slider" aria-hidden="true"></span>
                <button
                  v-for="option in periods"
                  :key="option.id"
                  type="button"
                  class="period-pill"
                  :aria-pressed="period === option.id"
                  @click="period = option.id"
                >
                  {{ option.label }}
                </button>
              </div>

              <Transition name="control-reveal">
                <div v-if="period === 'year'" class="year-dropdown-wrap">
                  <SearchableDropdown
                    v-model="year"
                    :options="yearOptions"
                    :searchable="false"
                    placeholder="Ano"
                    trigger-title="Selecionar ano"
                    class="insights-year-dropdown"
                  />
                </div>
              </Transition>
            </div>
          </Transition>

          <Transition name="control-reveal">
            <div v-if="selected !== 'overview' && baseItems.length > 0" class="list-search-box">
              <font-awesome-icon icon="magnifying-glass" class="list-search-icon" aria-hidden="true" />
              <input
                v-model="searchQuery"
                type="search"
                class="list-search-input"
                aria-label="Filtrar músicas da lista"
                placeholder="Filtrar faixa ou gênero…"
              />
              <Transition name="scale-btn">
                <button
                  v-if="searchQuery"
                  type="button"
                  class="list-search-clear"
                  aria-label="Limpar busca"
                  @click="searchQuery = ''"
                >
                  <font-awesome-icon icon="xmark" />
                </button>
              </Transition>
            </div>
          </Transition>
        </div>
      </div>

      <!-- Feedbacks transitórios -->
      <Transition name="control-reveal">
        <p v-if="playbackError || genreFeedback || refreshError" class="feedback-banner" role="status">
          <font-awesome-icon icon="circle-info" />
          <span>{{ playbackError || genreFeedback || refreshError }}</span>
        </p>
      </Transition>

      <!-- Conteúdo principal com transição suave entre abas -->
      <Transition name="tab-panel" mode="out-in">
        <!-- ABA: VISÃO GERAL -->
        <div
          v-if="selected === 'overview'"
          key="tab-overview"
          class="tab-stage"
          :class="{ 'is-period-loading': isSwitchingPeriod }"
        >
          <!-- Skeleton apenas na primeira carga (antes de existir qualquer dado) -->
          <KademSkeletonGroup
            v-if="store.loading && !activeStatistics"
            class="overview-skeleton"
            label="Carregando estatísticas de escuta…"
          >
            <div class="bento-grid">
              <div class="bento-card bento-activity sk-card">
                <KademSkeleton width="38%" :height="14" />
                <KademSkeleton width="48%" :height="46" />
                <KademSkeleton shape="block" width="100%" :height="132" />
              </div>
              <div class="bento-card bento-featured sk-card">
                <KademSkeleton width="44%" :height="14" />
                <div class="sk-featured-row">
                  <KademSkeleton shape="block" :width="96" :height="96" />
                  <div class="sk-meta-col">
                    <KademSkeleton width="82%" :height="18" />
                    <KademSkeleton width="55%" :height="13" />
                    <KademSkeleton shape="pill" :width="110" :height="36" />
                  </div>
                </div>
              </div>
              <div class="bento-card bento-kpis sk-card">
                <div class="sk-kpi-grid">
                  <KademSkeleton v-for="n in 4" :key="n" shape="block" width="100%" :height="78" />
                </div>
              </div>
            </div>
          </KademSkeletonGroup>

          <Transition v-else name="period-fade" mode="out-in">
            <div v-if="activeStatistics" :key="renderedPeriodKey" class="period-stage-body">
              <div class="bento-grid">
                <!-- Card Principal: Tempo de reprodução + Gráfico interativo -->
                <section class="bento-card bento-activity" aria-labelledby="listening-time-heading">
                  <div class="card-head">
                    <div class="card-title-row">
                      <span class="section-icon accent-blue" aria-hidden="true">
                        <font-awesome-icon icon="clock" />
                      </span>
                      <div>
                        <h3 id="listening-time-heading">Tempo de reprodução</h3>
                        <span class="card-caption">{{ renderedPeriodCaption }}</span>
                      </div>
                    </div>
                    <span v-if="dailyAverageMs > 0" class="metric-chip">
                      Média {{ formatTime(dailyAverageMs) }}/dia ativo
                    </span>
                  </div>

                  <div class="hero-metric-row">
                    <p class="main-number">
                      {{ formatNumber(timeValue) }}
                      <span>{{ timeUnit }}</span>
                    </p>
                    <span v-if="timeUnit === 'min' && timeValue >= 60" class="formatted-duration-pill">
                      {{ formatTime(totals.listened_ms) }}
                    </span>
                  </div>

                  <div
                    v-if="peak?.value"
                    class="chart-shell"
                    @mouseleave="hoveredBucketIndex = null"
                  >
                    <div class="chart-gridlines" aria-hidden="true">
                      <span></span>
                      <span></span>
                      <span></span>
                    </div>
                    <div
                      class="chart"
                      :class="{ dense: buckets.length > 14 }"
                      role="img"
                      :aria-label="chartDescription"
                    >
                      <div
                        v-for="(bucket, index) in buckets"
                        :key="bucket.key"
                        class="chart-column"
                        :class="{
                          'is-peak': bucket.key === peak?.key,
                          'is-active': hoveredBucketIndex === index,
                          'is-empty': !bucket.value,
                        }"
                        tabindex="0"
                        :aria-label="`${bucket.name}: ${formatTime(bucket.value)}`"
                        @mouseenter="hoveredBucketIndex = index"
                        @focus="hoveredBucketIndex = index"
                        @blur="hoveredBucketIndex = null"
                      >
                        <div v-if="hoveredBucketIndex === index" class="chart-tooltip" role="tooltip">
                          <strong class="capitalize">{{ bucket.name }}</strong>
                          <span>{{ formatTime(bucket.value) }}</span>
                        </div>
                        <span class="chart-track">
                          <span
                            class="chart-bar"
                            :class="{ peak: bucket.key === peak?.key }"
                            :style="{
                              '--bar-height': `${bucket.value > 0 ? Math.max(4, (bucket.value / peak.value) * 100) : 0}%`,
                              '--bar-delay': `${Math.min(index * 20, 340)}ms`,
                            }"
                          ></span>
                        </span>
                        <span class="chart-label">
                          {{ renderedPeriod === 30 && index % 5 !== 0 && index !== buckets.length - 1 ? '' : bucket.label }}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div class="card-footer-highlight">
                    <template v-if="peak?.value">
                      <span class="highlight-dot" aria-hidden="true"></span>
                      <span>
                        {{ renderedPeriod === 'year' ? 'Mês' : 'Dia' }} com mais escuta:
                        <strong class="capitalize">{{ peak.name }} · {{ formatTime(peak.value) }}</strong>
                      </span>
                    </template>
                    <span v-else class="muted-note">
                      Ainda não há tempo de reprodução registrado para este período.
                    </span>
                  </div>
                </section>

                <!-- Coluna lateral: Música nº 1 + Gêneros -->
                <div class="bento-side-stack">
                  <section v-if="topTrack" class="bento-card bento-featured" aria-labelledby="top-track-heading">
                    <div class="card-head">
                      <div class="card-title-row">
                        <span class="section-icon accent-amber" aria-hidden="true">
                          <font-awesome-icon icon="crown" />
                        </span>
                        <div>
                          <h3 id="top-track-heading">Música mais tocada</h3>
                          <span class="card-caption">Nº 1 no período</span>
                        </div>
                      </div>
                      <TrackReaction :track="topTrack" />
                    </div>

                    <div class="featured-track">
                      <div class="featured-cover-wrap">
                        <img :src="getThumbnail(topTrack)" alt="" width="120" height="120" @error="onThumbError" />
                        <button
                          type="button"
                          class="featured-play-fab"
                          :class="{ playing: isCurrentPlaying(topTrack) }"
                          :disabled="!canPlay(topTrack)"
                          :aria-label="`${isCurrentPlaying(topTrack) ? 'Pausar' : 'Reproduzir'} ${trackTitle(topTrack)}`"
                          @click="handlePlay(topTrack)"
                        >
                          <font-awesome-icon :icon="isCurrentPlaying(topTrack) ? 'pause' : 'play'" aria-hidden="true" />
                        </button>
                      </div>
                      <div class="featured-meta">
                        <div class="track-title-line">
                          <span
                            v-if="isCurrentPlaying(topTrack)"
                            class="equalizer-bars"
                            aria-hidden="true"
                          >
                            <span></span><span></span><span></span>
                          </span>
                          <strong class="featured-title">{{ trackTitle(topTrack) }}</strong>
                        </div>
                        <span v-if="topTrack.channel" class="featured-channel">
                          {{ decode_html_entities(topTrack.channel) }}
                        </span>
                        <div class="featured-stats-pills">
                          <span class="mini-pill">{{ formatNumber(topTrack.play_count) }} reproduções</span>
                          <span class="mini-pill">{{ formatTime(topTrack.listened_ms) }}</span>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section v-if="hasActivity" class="bento-card bento-genres" aria-labelledby="top-genre-heading">
                    <div class="card-head">
                      <div class="card-title-row">
                        <span class="section-icon accent-ai" aria-hidden="true">
                          <font-awesome-icon icon="tags" />
                        </span>
                        <div>
                          <h3 id="top-genre-heading">Gênero mais tocado</h3>
                          <span class="card-caption">Entre suas faixas classificadas</span>
                        </div>
                      </div>
                      <button
                        v-if="topTrack"
                        type="button"
                        class="inline-link-btn"
                        @click="selectTab('ranked')"
                      >
                        <span>Classificar</span>
                        <font-awesome-icon icon="chevron-right" />
                      </button>
                    </div>

                    <template v-if="topGenre">
                      <div class="top-genre-hero">
                        <p class="genre-name">{{ topGenre.genre }}</p>
                        <span class="genre-plays">{{ formatTime(topGenre.listened_ms) }} · {{ formatNumber(topGenre.play_count) }} reproduções</span>
                      </div>
                      <ul v-if="topGenres.length > 1" class="genre-bars" aria-label="Distribuição de gêneros">
                        <li v-for="(g, idx) in topGenres" :key="g.genre" class="genre-bar-row">
                          <div class="genre-bar-labels">
                            <span class="genre-bar-name">{{ g.genre }}</span>
                            <span class="genre-bar-count">{{ formatTime(g.listened_ms) }} · {{ formatNumber(g.play_count) }}</span>
                          </div>
                          <div class="genre-bar-track">
                            <span
                              class="genre-bar-fill"
                              :class="`tone-${idx}`"
                              :style="{ width: `${genreBarWidth(g)}%` }"
                            ></span>
                          </div>
                        </li>
                      </ul>
                    </template>
                    <p v-else class="muted-note">
                      Classifique suas músicas no ranking para descobrir qual gênero você mais toca.
                    </p>
                    <p v-if="pendingGenres" class="pending-sync-note">
                      <font-awesome-icon icon="spinner" spin />
                      <span>Há classificações aguardando sincronização.</span>
                    </p>
                  </section>
                </div>

                <!-- KPI Tiles de Resumo -->
                <section class="bento-card bento-kpis" aria-label="Resumo do período">
                  <div class="kpi-grid">
                    <div class="kpi-tile">
                      <span class="section-icon accent-blue" aria-hidden="true">
                        <font-awesome-icon icon="calendar-check" />
                      </span>
                      <div class="kpi-content">
                        <span class="kpi-label">Dias com escuta</span>
                        <strong class="kpi-value">{{ formatNumber(totals.active_days) }}</strong>
                      </div>
                    </div>
                    <div class="kpi-tile">
                      <span class="section-icon accent-ai" aria-hidden="true">
                        <font-awesome-icon icon="music" />
                      </span>
                      <div class="kpi-content">
                        <span class="kpi-label">Faixas diferentes</span>
                        <strong class="kpi-value">{{ formatNumber(totals.unique_songs) }}</strong>
                      </div>
                    </div>
                    <div class="kpi-tile">
                      <span class="section-icon accent-green" aria-hidden="true">
                        <font-awesome-icon icon="play" />
                      </span>
                      <div class="kpi-content">
                        <span class="kpi-label">Reproduções</span>
                        <strong class="kpi-value">{{ formatNumber(totals.play_count) }}</strong>
                      </div>
                    </div>
                    <div class="kpi-tile">
                      <span class="section-icon accent-amber" aria-hidden="true">
                        <font-awesome-icon icon="circle-check" />
                      </span>
                      <div class="kpi-content">
                        <span class="kpi-label">Concluídas</span>
                        <strong class="kpi-value">
                          {{ formatNumber(totals.completed_count) }}
                          <small v-if="completionRate !== null" class="kpi-sub">{{ completionRate }}%</small>
                        </strong>
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              <!-- Top 5 Mais Tocadas na Visão Geral -->
              <section v-if="items.length" class="tracks-card" aria-label="Mais tocadas">
                <div class="tracks-card-head">
                  <div class="card-title-row">
                    <span class="section-icon accent-blue" aria-hidden="true">
                      <font-awesome-icon icon="fire" />
                    </span>
                    <div>
                      <h3>Mais tocadas</h3>
                      <span class="card-caption">Top {{ items.length }} do período</span>
                    </div>
                  </div>
                  <button type="button" class="action-pill secondary sm" @click="selectTab('ranked')">
                    <span>Ver ranking completo</span>
                    <font-awesome-icon icon="arrow-right" />
                  </button>
                </div>

                <ol class="track-list">
                  <li
                    v-for="(track, index) in items"
                    :key="track.youtube_id"
                    class="track-row"
                    :class="{ 'is-playing': isCurrentPlaying(track), [`rank-top-${index + 1}`]: index < 3 }"
                  >
                    <div class="track-main">
                      <span class="track-rank" :class="{ podium: index < 3 }" aria-hidden="true">
                        {{ index + 1 }}
                      </span>
                      <button
                        type="button"
                        class="track-cover"
                        :disabled="!canPlay(track)"
                        :aria-label="`${isCurrentPlaying(track) ? 'Pausar' : 'Reproduzir'} ${trackTitle(track)}`"
                        @click="handlePlay(track)"
                      >
                        <img :src="getThumbnail(track)" alt="" width="48" height="48" loading="lazy" @error="onThumbError" />
                        <span v-if="canPlay(track)" class="play-overlay" :class="{ playing: isCurrentPlaying(track) }">
                          <font-awesome-icon :icon="isCurrentPlaying(track) ? 'pause' : 'play'" aria-hidden="true" />
                        </span>
                      </button>
                      <div class="track-meta">
                        <div class="track-title-line">
                          <span v-if="isCurrentPlaying(track)" class="equalizer-bars" aria-hidden="true">
                            <span></span><span></span><span></span>
                          </span>
                          <strong>{{ trackTitle(track) }}</strong>
                        </div>
                        <small class="track-subline">
                          <span v-if="track.channel">{{ decode_html_entities(track.channel) }} · </span>
                          <span>{{ formatNumber(track.play_count) }} reproduções · {{ formatTime(track.listened_ms) }}</span>
                        </small>
                        <div v-if="topTrack" class="track-intensity-bar" aria-hidden="true">
                          <span :style="{ width: `${trackBarWidth(track)}%` }"></span>
                        </div>
                      </div>
                      <TrackReaction :track="track" />
                      <span v-if="genreFor(track)" class="genre-badge-readonly">{{ genreFor(track) }}</span>
                    </div>
                  </li>
                </ol>
              </section>
            </div>

            <!-- Empty State Visão Geral -->
            <div v-else key="overview-empty" class="state-card">
              <div class="state-icon">
                <font-awesome-icon icon="chart-simple" />
              </div>
              <h3>Sem dados para este período</h3>
              <p>{{ emptyMessage }}</p>
            </div>
          </Transition>
        </div>

        <!-- ABAS DE LISTA: RANKING, CURTIDAS, NÃO GOSTEI -->
        <section
          v-else
          :key="`tab-${selected}`"
          class="tab-stage tracks-card"
          :class="{ 'is-period-loading': selected === 'ranked' && isSwitchingPeriod }"
          :aria-label="listTitle"
        >
          <div class="tracks-card-head">
            <div class="card-title-row">
              <span class="section-icon" :class="tabAccentClass" aria-hidden="true">
                <font-awesome-icon :icon="tabIcon" />
              </span>
              <div>
                <h3>{{ listTitle }}</h3>
                <span class="card-caption">{{ listSubtitle }}</span>
              </div>
            </div>

            <button
              v-if="selected === 'liked' && playableLikedCount > 0"
              type="button"
              class="action-pill primary sm"
              @click="playLikedList"
            >
              <font-awesome-icon icon="play" />
              <span>Tocar curtidas</span>
            </button>
          </div>

          <!-- Skeleton lista apenas quando não há dados carregados ainda -->
          <KademSkeletonGroup
            v-if="store.loading && !baseItems.length && !activeStatistics"
            class="list-skeleton"
            label="Carregando suas músicas…"
          >
            <div v-for="n in 6" :key="n" class="sk-track-row">
              <KademSkeleton shape="block" :width="48" :height="48" />
              <div class="sk-meta-col">
                <KademSkeleton :width="`${68 - (n % 3) * 10}%`" :height="13" />
                <KademSkeleton :width="`${42 + (n % 2) * 12}%`" :height="10" />
              </div>
            </div>
          </KademSkeletonGroup>

          <!-- Empty state -->
          <div v-else-if="!items.length" class="state-card compact">
            <div class="state-icon">
              <font-awesome-icon :icon="searchQuery ? 'magnifying-glass' : tabIcon" />
            </div>
            <h3>{{ searchQuery ? 'Nenhuma música encontrada' : emptyTitle }}</h3>
            <p>{{ searchQuery ? 'Tente outro termo de busca ou limpe o filtro.' : emptyMessage }}</p>
            <button v-if="searchQuery" type="button" class="action-pill secondary sm" @click="searchQuery = ''">
              <span>Limpar filtro</span>
            </button>
          </div>

          <!-- Lista animada com select personalizado de gênero -->
          <TransitionGroup v-else name="list-item" tag="ol" class="track-list">
            <li
              v-for="(track, index) in items"
              :key="track.youtube_id"
              class="track-row"
              :class="{ 'is-playing': isCurrentPlaying(track), [`rank-top-${index + 1}`]: isRanking && index < 3 }"
            >
              <div class="track-main">
                <span v-if="isRanking" class="track-rank" :class="{ podium: index < 3 }" aria-hidden="true">
                  {{ index + 1 }}
                </span>
                <button
                  type="button"
                  class="track-cover"
                  :disabled="!canPlay(track)"
                  :aria-label="`${isCurrentPlaying(track) ? 'Pausar' : 'Reproduzir'} ${trackTitle(track)}`"
                  @click="handlePlay(track)"
                >
                  <img :src="getThumbnail(track)" alt="" width="48" height="48" loading="lazy" @error="onThumbError" />
                  <span v-if="canPlay(track)" class="play-overlay" :class="{ playing: isCurrentPlaying(track) }">
                    <font-awesome-icon :icon="isCurrentPlaying(track) ? 'pause' : 'play'" aria-hidden="true" />
                  </span>
                </button>
                <div class="track-meta">
                  <div class="track-title-line">
                    <span v-if="isCurrentPlaying(track)" class="equalizer-bars" aria-hidden="true">
                      <span></span><span></span><span></span>
                    </span>
                    <strong>{{ trackTitle(track) }}</strong>
                  </div>
                  <small v-if="track.channel">{{ decode_html_entities(track.channel) }}</small>
                  <small v-if="isRanking">
                    {{ formatNumber(track.play_count) }} reproduções · {{ formatTime(track.listened_ms) }}
                    <span v-if="track.skipped_count">
                      · {{ formatNumber(track.skipped_count) }} {{ track.skipped_count === 1 ? 'pulo' : 'pulos' }}
                    </span>
                  </small>
                  <div v-if="isRanking && topTrack" class="track-intensity-bar" aria-hidden="true">
                    <span :style="{ width: `${trackBarWidth(track)}%` }"></span>
                  </div>
                </div>

                <div class="track-right-controls">
                  <!-- Ações variáveis à esquerda; o gênero fica fixo na borda direita -->
                  <TrackReaction :track="track" />
                  <div class="genre-dropdown-wrap">
                    <SearchableDropdown
                      :model-value="genreFor(track) || ''"
                      :options="genreOptionsFor(track)"
                      searchable
                      search-placeholder="Buscar gênero..."
                      placeholder="Classificar gênero"
                      :trigger-title="genreTitleFor(track)"
                      class="insights-genre-dropdown"
                      :class="{ 'is-auto-genre': isAutoGenre(track) }"
                      @change="(val) => onSelectGenre(track, val)"
                    />
                  </div>
                </div>
              </div>
            </li>
          </TransitionGroup>
        </section>
      </Transition>

      <RadioRetrospective
        v-if="retrospective"
        :year="retrospective.year"
        :statistics="retrospective"
        :cached-at="cachedRetrospective"
        :user-avatar="auth.user?.avatar || ''"
        :user-name="auth.user?.name || ''"
        :cover-for-track="getThumbnail"
        :can-play-track="canPlay"
        :track-palette="retrospectiveMeta?.track_palette || null"
        :video-available="Boolean(retrospectiveMeta?.video_available)"
        :clip-available="Boolean(retrospectiveMeta?.clip_available)"
        :fetch-video-blob="fetchRetrospectiveVideo"
        :fetch-clip-blob="fetchRetrospectiveClip"
        @close="closeRetrospective"
        @play-top="playTop"
      />
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import KademTabs from '@/components/ui/KademTabs.vue';
import KademSkeleton from '@/components/ui/KademSkeleton.vue';
import KademSkeletonGroup from '@/components/ui/KademSkeletonGroup.vue';
import SearchableDropdown from '@/components/ui/SearchableDropdown.vue';
import RadioRetrospective from './RadioRetrospective.vue';
import TrackReaction from './TrackReaction.vue';
import { RADIO_GENRES } from '@/constants/radioGenres';
import { useAuthStore } from '@/stores/auth';
import { useAppStore } from '@/stores/app';
import { useRadioInsightsStore } from '@/stores/radioInsights';
import { useRadioStore } from '@/stores/radio';
import { useUtilsStore } from '@/stores/utils';
import { radioFlowApi } from '@/services/radioFlowApi';
import { usePlayerStore } from '@/stores/player';
import { decode_html_entities } from '@/utils/string_helpers';
import { radioRepository } from '@/services/localData/radioRepository';
import { compactSong } from '@/utils/radioSong';
import { getRadioInsightsBuckets, getRadioInsightsPeriod } from '@/utils/radioInsightsDates';
import kadem_default_music from '@/assets/images/kadem-default-music.jpg';

const store = useRadioInsightsStore();
const auth = useAuthStore();
const app = useAppStore();
const radio = useRadioStore();
const player = usePlayerStore();
const utils = useUtilsStore();

const now = ref(new Date());
const currentYear = computed(() => now.value.getFullYear());
const year = ref(currentYear.value);
const isDecember = computed(() => now.value.getMonth() === 11);
const years = computed(() => Array.from({ length: Math.max(1, currentYear.value - 2019) },
  (_, index) => currentYear.value - index));
const yearOptions = computed(() => years.value.map((option) => ({
  value: option,
  label: String(option),
  icon: 'calendar-days',
})));

const period = ref('year');
const periods = [{ id: 7, label: '7 dias' }, { id: 30, label: '30 dias' }, { id: 'year', label: 'Ano' }];
const activePeriodIndex = computed(() => Math.max(0, periods.findIndex(item => item.id === period.value)));

const query = computed(() => getRadioInsightsPeriod(period.value, year.value, now.value));
const queryKey = computed(() => JSON.stringify(query.value));
const selected = ref('overview');
const searchQuery = ref('');
const hoveredBucketIndex = ref(null);
const tabs = [
  { id: 'overview', label: 'Visão geral', icon: 'chart-simple' },
  { id: 'ranked', label: 'Ranking', icon: 'fire' },
  { id: 'liked', label: 'Curtidas', icon: 'thumbs-up' },
  { id: 'disliked', label: 'Não gostei', icon: 'thumbs-down' },
];
const connected = computed(() => utils.connection.connected);
const owned = computed(() => !!auth.user?.id && store.owner_id === auth.user.id);

const statistics = computed(() => {
  const row = owned.value && store.statistics;
  const { year: resultYear, start_date, end_date } = query.value;
  return row && row.year === resultYear && row.start_date === start_date && row.end_date === end_date ? row : null;
});

// Mantém os últimos dados válidos visíveis durante a troca de período para evitar saltos de layout/scroll
const renderedStatistics = ref(null);
const renderedQuery = ref(query.value);
const renderedPeriod = ref(period.value);
const renderedYear = ref(year.value);

watch([statistics, () => store.loading], ([nextStats, isLoading]) => {
  if (nextStats) {
    renderedStatistics.value = nextStats;
    renderedQuery.value = query.value;
    renderedPeriod.value = period.value;
    renderedYear.value = year.value;
  } else if (!isLoading) {
    renderedStatistics.value = null;
    renderedQuery.value = query.value;
    renderedPeriod.value = period.value;
    renderedYear.value = year.value;
  }
}, { immediate: true });

const activeStatistics = computed(() => statistics.value || renderedStatistics.value);
const isSwitchingPeriod = computed(() => store.loading && !statistics.value && !!renderedStatistics.value);
const renderedPeriodKey = computed(() => `${renderedPeriod.value}-${renderedYear.value}-${renderedQuery.value?.start_date || 'all'}`);
const renderedPeriodCaption = computed(() => {
  if (renderedPeriod.value === 7) return 'Últimos 7 dias';
  if (renderedPeriod.value === 30) return 'Últimos 30 dias';
  return `Ano de ${renderedYear.value}`;
});

const totals = computed(() => activeStatistics.value?.totals || {});
const timeUnit = computed(() => totals.value.listened_ms > 0 && totals.value.listened_ms < 60000 ? 's' : 'min');
const timeValue = computed(() => Math.floor((totals.value.listened_ms || 0) / (timeUnit.value === 's' ? 1000 : 60000)));
const dailyAverageMs = computed(() => {
  const days = totals.value.active_days || 0;
  const totalMs = totals.value.listened_ms || 0;
  return days > 0 && totalMs > 0 ? Math.round(totalMs / days) : 0;
});
const completionRate = computed(() => {
  const plays = totals.value.play_count || 0;
  const completed = totals.value.completed_count || 0;
  if (!plays) return null;
  return Math.min(100, Math.round((completed / plays) * 100));
});
const tracks = computed(() => activeStatistics.value?.tracks || []);
const topTrack = computed(() => tracks.value[0]);
const topGenres = computed(() => (activeStatistics.value?.genres || []).filter(item => item.genre).slice(0, 4));
const topGenre = computed(() => topGenres.value[0]);
const pendingGenres = computed(() => owned.value && Object.values(store.genres).some(row => row.pending_sync));
const hasActivity = computed(() => totals.value.active_days > 0);
const buckets = computed(() => getRadioInsightsBuckets(activeStatistics.value?.daily || [], renderedQuery.value, now.value));
const peak = computed(() => buckets.value.reduce((best, bucket) => bucket.value > (best?.value || 0) ? bucket : best, null));
const isRanking = computed(() => selected.value === 'overview' || selected.value === 'ranked');
const listTitle = computed(() => tabs.find(tab => tab.id === selected.value)?.label);

const reactionRows = (value) => Object.values(owned.value ? store.reactions : {})
  .filter(row => row.reaction === value)
  .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
const likedItems = computed(() => reactionRows(1));
const dislikedItems = computed(() => reactionRows(-1));

const tabsWithMeta = computed(() => tabs.map((tab) => {
  if (tab.id === 'ranked' && tracks.value.length) return { ...tab, badge: tracks.value.length };
  if (tab.id === 'liked' && likedItems.value.length) return { ...tab, badge: likedItems.value.length };
  if (tab.id === 'disliked' && dislikedItems.value.length) return { ...tab, badge: dislikedItems.value.length };
  return tab;
}));

const baseItems = computed(() => {
  if (selected.value === 'overview') return tracks.value.slice(0, 5);
  if (selected.value === 'ranked') return tracks.value;
  if (selected.value === 'liked') return likedItems.value;
  return dislikedItems.value;
});

const items = computed(() => {
  if (selected.value === 'overview' || !searchQuery.value.trim()) return baseItems.value;
  const term = searchQuery.value.trim().toLowerCase();
  return baseItems.value.filter((track) => {
    const title = trackTitle(track).toLowerCase();
    const channel = decode_html_entities(track.channel || '').toLowerCase();
    const genre = (genreFor(track) || '').toLowerCase();
    return title.includes(term) || channel.includes(term) || genre.includes(term);
  });
});

const playableLikedCount = computed(() => likedItems.value.filter(canPlay).length);

const tabIcon = computed(() => {
  if (selected.value === 'ranked') return 'fire';
  if (selected.value === 'liked') return 'thumbs-up';
  if (selected.value === 'disliked') return 'thumbs-down';
  return 'chart-simple';
});

const tabAccentClass = computed(() => {
  if (selected.value === 'ranked') return 'accent-amber';
  if (selected.value === 'liked') return 'accent-blue';
  if (selected.value === 'disliked') return 'accent-red';
  return 'accent-blue';
});

const listSubtitle = computed(() => {
  if (selected.value === 'ranked') return `${items.value.length} ${items.value.length === 1 ? 'faixa' : 'faixas'} · ${renderedPeriodCaption.value}`;
  if (selected.value === 'liked') return `${items.value.length} ${items.value.length === 1 ? 'faixa curtida' : 'faixas curtidas'} · mais recentes primeiro`;
  return `${items.value.length} ${items.value.length === 1 ? 'faixa marcada' : 'faixas marcadas'} · mais recentes primeiro`;
});

const emptyTitle = computed(() => {
  if (selected.value === 'liked') return 'Nenhuma música curtida ainda';
  if (selected.value === 'disliked') return 'Nenhuma música marcada com “Não gostei”';
  return 'Nenhuma música neste período';
});

const emptyMessage = computed(() => {
  if (selected.value === 'liked') return 'Suas músicas curtidas no player ou nas playlists aparecem aqui.';
  if (selected.value === 'disliked') return 'As músicas que você marcou com “Não gostei” aparecem aqui.';
  return activeStatistics.value
    ? 'Toque algumas faixas no Rádio Flow para começar a acompanhar suas estatísticas.'
    : 'O resumo deste período ainda não está disponível.';
});

const retrospective = ref(null);
const retrospectiveButton = ref(null);
const cachedRetrospective = ref('');
const loadingRetrospective = ref(false);
const retrospectiveMessage = ref('');
const initiatedGenerationHere = ref(false);

const retrospectiveMeta = computed(() => (
  owned.value && store.retrospective?.year === currentYear.value ? store.retrospective : null
));
const retrospectiveStatus = computed(() => retrospectiveMeta.value?.status || 'not_generated');
const isRetroGenerating = computed(() => (
  store.retrospectiveGenerating || retrospectiveStatus.value === 'generating'
));
const retrospectiveProgressPercent = computed(() => {
  const raw = Number(retrospectiveMeta.value?.progress_percent);
  if (Number.isFinite(raw) && raw > 0) return Math.min(100, Math.max(0, Math.round(raw)));
  return isRetroGenerating.value ? 5 : 0;
});
const retrospectiveProgressStage = computed(() => (
  retrospectiveMeta.value?.progress_stage || 'Preparando sua retrospectiva…'
));
const retrospectiveBannerSubtitle = computed(() => {
  if (isRetroGenerating.value) {
    return `${retrospectiveProgressStage.value} (${retrospectiveProgressPercent.value}%)`;
  }
  if (retrospectiveStatus.value === 'ready') {
    return `Sua retrospectiva ${currentYear.value} já está salva e pronta para assistir ou compartilhar em vídeo.`;
  }
  if (retrospectiveStatus.value === 'failed') {
    return retrospectiveMeta.value?.error_message || 'Houve um problema ao gerar sua retrospectiva. Tente novamente.';
  }
  return 'Sua retrospectiva está pronta para ser criada com trilha sonora, trecho da sua música nº 1 e vídeo para compartilhar.';
});
const retrospectiveButtonLabel = computed(() => {
  if (isRetroGenerating.value) {
    return `Gerando… ${retrospectiveProgressPercent.value}%`;
  }
  if (loadingRetrospective.value) return 'Preparando…';
  if (retrospectiveStatus.value === 'ready') return 'Ver minha retrospectiva';
  if (retrospectiveStatus.value === 'failed') return 'Tentar criar novamente';
  return 'Criar minha retrospectiva';
});

const fetchRetrospectiveVideo = () => store.fetchRetrospectiveVideoBlob(currentYear.value);
const fetchRetrospectiveClip = () => store.fetchRetrospectiveClipBlob(currentYear.value);
const playbackError = ref('');
const refreshError = ref('');
const localUploads = ref({});
const editableTracks = computed(() => [...items.value, ...(retrospective.value?.tracks || []).slice(0, 10)]);
let recapRequest = 0;
let refreshRequest = 0;
let clock;
let wasConnected = false;

const numbers = new Intl.NumberFormat('pt-BR');
const formatNumber = (value) => numbers.format(value || 0);
function formatTime(ms) {
  const minutes = Math.floor((ms || 0) / 60000);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  if (minutes > 0 || !ms) return `${minutes} min`;
  return `${Math.ceil(ms / 1000)} s`;
}
function trackBarWidth(track) {
  const top = topTrack.value;
  if (!top) return 0;
  const ratio = (top.listened_ms || 0) > 0
    ? (track.listened_ms || 0) / top.listened_ms
    : ((top.play_count || 0) > 0 ? (track.play_count || 0) / top.play_count : 0);
  return Math.min(100, Math.max(6, Math.round(ratio * 100)));
}
function genreBarWidth(genreItem) {
  const top = topGenre.value;
  if (!top) return 0;
  const ratio = (top.listened_ms || 0) > 0
    ? (genreItem.listened_ms || 0) / top.listened_ms
    : ((top.play_count || 0) > 0 ? (genreItem.play_count || 0) / top.play_count : 0);
  return Math.min(100, Math.max(8, Math.round(ratio * 100)));
}
const chartDescription = computed(() => buckets.value.map(bucket => `${bucket.name}: ${formatTime(bucket.value)}`).join('; '));
const formatUpdated = (value) => new Date(value).toLocaleString('pt-BR', {
  day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
});

function selectTab(tab) {
  selected.value = tab;
  genreFeedback.value = '';
  searchQuery.value = '';
  hoveredBucketIndex.value = null;
}

const trackTitle = (track) => decode_html_entities(track.title) || 'Música sem título';
const isTrackPlaying = (track) => player.active_context === 'music' && player.current_music?.youtube_id === track.youtube_id;
const isCurrentPlaying = (track) => isTrackPlaying(track) && player.is_playing;
const canPlay = (track) => radio.hasTrackAudio(track)
  || (connected.value && (track.source !== 'upload' || !!localUploads.value[track.youtube_id]?.storage_key));

const getThumbnail = (track) => track.thumbnail || (track.source === 'youtube' && track.youtube_id
  ? `https://img.youtube.com/vi/${track.youtube_id}/mqdefault.jpg`
  : kadem_default_music);
function onThumbError(event) {
  if (event.target.getAttribute('src') !== kadem_default_music) event.target.src = kadem_default_music;
}

async function resolveTrack(track) {
  const local = await radioRepository.getLocalTrackByYoutubeId(track.youtube_id);
  if (local) return local;
  return { ...compactSong(track), thumbnail: getThumbnail(track) };
}
async function handlePlay(track) {
  if (!canPlay(track)) return;
  playbackError.value = '';
  const userId = auth.user?.id;
  try {
    if (isTrackPlaying(track)) return await player.toggle_play();
    const playable = await resolveTrack(track);
    if (auth.user?.id === userId) return await radioFlowApi.play_track(playable);
  } catch (error) {
    if (auth.user?.id === userId) playbackError.value = 'Não foi possível reproduzir esta música.';
    console.warn('[Radio Flow] Reprodução pelo ranking:', error);
  }
}

async function playLikedList() {
  const userId = auth.user?.id;
  playbackError.value = '';
  try {
    const candidates = likedItems.value.filter(canPlay).slice(0, 50);
    const playable = await Promise.all(candidates.map(resolveTrack));
    if (!playable.length || auth.user?.id !== userId) return;
    const [first, ...remaining] = playable;
    const ids = new Set(playable.map(track => track.youtube_id));
    radioFlowApi.queue.replace([...remaining, ...player.queue.filter(track => !ids.has(track.youtube_id))]);
    await radioFlowApi.play_track(first, null, { force_restart: true });
  } catch (error) {
    if (auth.user?.id === userId) playbackError.value = 'Não foi possível reproduzir suas músicas curtidas.';
    console.warn('[Radio Flow] Reprodução de curtidas:', error);
  }
}

async function refresh() {
  const requested = query.value;
  const slot = String(period.value);
  const userId = auth.user?.id;
  const request = ++refreshRequest;
  if (!userId) return;
  refreshError.value = '';
  try {
    await player.flush_listening();
    if (request !== refreshRequest || userId !== auth.user?.id) return;
    await store.refresh(requested.year, requested.start_date
      ? { start_date: requested.start_date, end_date: requested.end_date, slot }
      : undefined);
  } catch (error) {
    if (request === refreshRequest && userId === auth.user?.id) {
      refreshError.value = 'Não foi possível abrir o resumo salvo neste dispositivo.';
    }
    console.warn('[Radio Flow] Abertura das estatísticas:', error);
  }
}

async function openRetrospective() {
  if (!isDecember.value || loadingRetrospective.value || isRetroGenerating.value) return;
  retrospectiveMessage.value = '';
  const request = ++recapRequest;
  const userId = auth.user?.id;
  const recapYear = currentYear.value;
  loadingRetrospective.value = true;
  try {
    await player.flush_listening();
    if (request !== recapRequest || userId !== auth.user?.id) return;

    let meta = retrospectiveMeta.value;
    if (!meta || meta.year !== recapYear) {
      meta = await store.fetchRetrospectiveStatus(recapYear);
    }
    if (request !== recapRequest || userId !== auth.user?.id || !isDecember.value) return;

    if (meta?.status === 'ready' && meta.snapshot) {
      if (player.is_playing) await player.toggle_play();
      cachedRetrospective.value = meta.generated_at ? formatUpdated(meta.generated_at) : '';
      retrospective.value = meta.snapshot;
      return;
    }

    if (!connected.value) {
      const result = await store.loadRetrospective(recapYear);
      if (request !== recapRequest || userId !== auth.user?.id || !isDecember.value) return;
      if (!result.statistics?.totals?.active_days) {
        retrospectiveMessage.value = result.error || 'Ainda não há um resumo salvo para esta retrospectiva.';
        return;
      }
      if (player.is_playing) await player.toggle_play();
      cachedRetrospective.value = result.statistics.fetched_at ? formatUpdated(result.statistics.fetched_at) : '';
      retrospective.value = result.statistics;
      return;
    }

    initiatedGenerationHere.value = true;
    const generated = await store.generateRetrospective(recapYear);
    if (request !== recapRequest || userId !== auth.user?.id || !isDecember.value) return;

    if (generated?.status === 'ready' && generated.snapshot && !retrospective.value) {
      initiatedGenerationHere.value = false;
      if (player.is_playing) await player.toggle_play();
      cachedRetrospective.value = generated.generated_at ? formatUpdated(generated.generated_at) : '';
      retrospective.value = generated.snapshot;
      return;
    }

    if (generated?.status === 'failed') {
      initiatedGenerationHere.value = false;
      retrospectiveMessage.value = generated.error_message || 'Não foi possível gerar sua retrospectiva agora.';
      return;
    }

    if (!generated) {
      initiatedGenerationHere.value = false;
      retrospectiveMessage.value = store.retrospectiveError || 'Não foi possível carregar sua retrospectiva agora.';
    }
  } catch (error) {
    initiatedGenerationHere.value = false;
    if (request === recapRequest) retrospectiveMessage.value = 'Não foi possível carregar sua retrospectiva agora.';
    console.warn('[Radio Flow] Retrospectiva:', error);
  } finally {
    if (request === recapRequest) loadingRetrospective.value = false;
  }
}
function closeRetrospective() {
  const wasOpen = !!retrospective.value;
  retrospective.value = null;
  cachedRetrospective.value = '';
  if (wasOpen) nextTick(() => retrospectiveButton.value?.focus());
}

let startingTop = false;
async function playTop() {
  if (startingTop) return;
  startingTop = true;
  const userId = auth.user?.id;
  try {
    const topTracks = (retrospective.value?.tracks || []).slice(0, 10);
    const playable = await Promise.all(topTracks.filter(canPlay).map(resolveTrack));
    if (!playable.length || auth.user?.id !== userId || !retrospective.value) return;
    const [first, ...remaining] = playable;
    const ids = new Set(playable.map(track => track.youtube_id));
    radioFlowApi.queue.replace([...remaining, ...player.queue.filter(track => !ids.has(track.youtube_id))]);
    await radioFlowApi.play_track(first, null, { force_restart: true });
    closeRetrospective();
  } catch (error) {
    if (auth.user?.id === userId) {
      closeRetrospective();
      playbackError.value = 'Não foi possível tocar suas músicas mais ouvidas.';
    }
    console.warn('[Radio Flow] Reprodução da retrospectiva:', error);
  } finally {
    startingTop = false;
  }
}

const genreFeedback = ref('');
const genreFor = (track) => {
  const saved = owned.value && store.genres?.[track.youtube_id];
  return saved ? saved.genre : track.genre;
};
const isAutoGenre = (track) => {
  const saved = owned.value && store.genres?.[track.youtube_id];
  return !saved && track.genre_source === 'auto' && !!track.genre;
};
const genreTitleFor = (track) => (isAutoGenre(track)
  ? `Gênero identificado automaticamente: ${track.genre} · clique para alterar`
  : `Gênero de ${trackTitle(track)}`);

function genreOptionsFor(track) {
  const current = genreFor(track);
  const options = [];
  if (current) {
    options.push({ value: '', label: 'Sem gênero', icon: 'xmark' });
    const exists = RADIO_GENRES.some(g => g.value.toLowerCase() === current.toLowerCase());
    if (!exists) {
      options.push({ value: current, label: current, color: '#a78bfa' });
    }
  }
  return [...options, ...RADIO_GENRES];
}

async function onSelectGenre(track, selectedValue) {
  const userId = auth.user?.id;
  const nextValue = (typeof selectedValue === 'string' ? selectedValue.trim() : '') || null;
  const currentValue = genreFor(track) || null;
  if (nextValue === currentValue) return;

  genreFeedback.value = '';
  const saved = await store.setGenre(track, nextValue);
  if (userId !== auth.user?.id) return;
  if (!saved) {
    app.showToast({ message: 'Não foi possível salvar o gênero. Tente novamente.', type: 'error' });
  }
}

watch(editableTracks, async (rows, _old, onCleanup) => {
  let current = true;
  onCleanup(() => { current = false; });
  localUploads.value = {};
  const ids = [...new Set(rows.filter(track => track.source === 'upload').map(track => track.youtube_id))];
  try {
    const uploads = await Promise.all(ids.map(async id => [id, await radioRepository.getLocalTrackByYoutubeId(id)]));
    if (current) localUploads.value = Object.fromEntries(uploads);
  } catch (error) {
    console.warn('[Radio Flow] Leitura de uploads para o ranking:', error);
  }
}, { immediate: true });

watch([queryKey, () => auth.user?.id], ([, userId], [, previousUser]) => {
  if (userId !== previousUser) {
    recapRequest++;
    closeRetrospective();
    retrospectiveMessage.value = '';
    loadingRetrospective.value = false;
    genreFeedback.value = '';
    playbackError.value = '';
    refreshError.value = '';
    searchQuery.value = '';
    renderedStatistics.value = null;
  }
  hoveredBucketIndex.value = null;
  void refresh();
  if (isDecember.value && connected.value) {
    void store.fetchRetrospectiveStatus(currentYear.value);
  }
});
watch(connected, (online) => {
  if (online && !wasConnected) {
    void refresh();
    if (isDecember.value) void store.fetchRetrospectiveStatus(currentYear.value);
  }
  wasConnected = online;
});
watch(currentYear, (next, previous) => {
  if (year.value === previous) year.value = next;
});
watch(retrospectiveStatus, async (nextStatus, prevStatus) => {
  if (
    prevStatus === 'generating'
    && nextStatus === 'ready'
    && initiatedGenerationHere.value
    && !retrospective.value
    && isDecember.value
    && retrospectiveMeta.value?.snapshot
  ) {
    initiatedGenerationHere.value = false;
    if (player.is_playing) await player.toggle_play();
    cachedRetrospective.value = retrospectiveMeta.value.generated_at
      ? formatUpdated(retrospectiveMeta.value.generated_at)
      : '';
    retrospective.value = retrospectiveMeta.value.snapshot;
  }
});
onMounted(() => {
  wasConnected = connected.value;
  clock = window.setInterval(() => { now.value = new Date(); }, 30_000);
  void refresh();
  if (isDecember.value && connected.value) {
    void store.fetchRetrospectiveStatus(currentYear.value);
  }
});
onUnmounted(() => {
  window.clearInterval(clock);
  initiatedGenerationHere.value = false;
  refreshRequest++;
  recapRequest++;
});
</script>

<style scoped>
.insights-container {
  container: radio-insights / inline-size;
}

.insights-view {
  --insights-accent: var(--ai-accent, #7c3aed);
  --insights-blue: var(--blue, #355AFD);
  --insights-border: var(--glass-border, rgba(120, 128, 160, 0.16));
  --control-height: 38px;
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: min(100%, 1180px);
  margin-inline: auto;
  color: var(--text-primary);
}

.insights-view h2,
.insights-view h3,
.insights-view p {
  margin: 0;
}

.capitalize {
  text-transform: capitalize;
}

/* ---- Cabeçalho ---- */
.insights-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
}

.insights-title-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.insights-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--insights-blue);
}

.insights-title {
  font-size: clamp(1.5rem, 1.2rem + 1.2vw, 2.15rem);
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.insights-subtitle {
  font-size: 0.9rem;
  color: var(--text-muted);
}

/* ---- Botões compartilhados (padrão Radio Flow) ---- */
.action-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: var(--control-height);
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 200ms ease,
    border-color 200ms ease,
    box-shadow 220ms ease,
    color 200ms ease;
}

.action-pill.sm {
  min-height: 34px;
  padding: 6px 13px;
  font-size: 0.8rem;
  gap: 6px;
}

.action-pill:active:not(:disabled) {
  transform: scale(0.95);
}

.action-pill:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}

.action-pill.primary {
  background: var(--insights-blue);
  color: #ffffff;
  box-shadow: 0 4px 14px color-mix(in srgb, var(--insights-blue) 26%, transparent);
}

.action-pill.primary:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
  box-shadow: 0 8px 20px color-mix(in srgb, var(--insights-blue) 34%, transparent);
}

.action-pill.secondary {
  background: var(--surface-2);
  color: var(--text-primary);
  border-color: var(--insights-border);
}

.action-pill.secondary:hover:not(:disabled) {
  background: var(--surface-3);
  border-color: color-mix(in srgb, var(--insights-blue) 35%, transparent);
}

/* ---- Banner Sazonal da Retrospectiva ---- */
.season-banner {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--radius-lg);
  border: 1px solid color-mix(in srgb, #a78bfa 35%, transparent);
  background: linear-gradient(125deg, #161436 0%, #241956 52%, #192b68 100%);
  color: #f8f7ff;
  box-shadow: 0 14px 36px rgba(19, 14, 53, 0.28);
}

.season-aurora {
  position: absolute;
  inset: -40% -20%;
  z-index: -2;
  background:
    radial-gradient(circle at 22% 35%, rgba(124, 58, 237, 0.42), transparent 44%),
    radial-gradient(circle at 80% 65%, rgba(53, 90, 253, 0.38), transparent 46%),
    radial-gradient(circle at 60% 18%, rgba(44, 223, 254, 0.22), transparent 36%);
  filter: blur(18px);
  animation: aurora-drift 14s ease-in-out infinite alternate;
}

.season-waves {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  mask-image: linear-gradient(90deg, transparent 10%, #000 65%);
  pointer-events: none;
}

.season-waves i {
  position: absolute;
  inset: -38% -15% 0 40%;
  border-radius: 45%;
  border: 1px solid rgba(196, 181, 253, 0.42);
  box-shadow: inset 0 0 36px rgba(139, 92, 246, 0.26), 0 0 32px rgba(56, 189, 248, 0.22);
  animation: banner-drift 10s ease-in-out infinite alternate;
}

.season-waves i:nth-child(2) {
  inset: 14% -20% -42% 48%;
  border-color: rgba(103, 232, 249, 0.45);
  animation-delay: -3.5s;
}

.season-waves i:nth-child(3) {
  inset: 34% -26% -46% 52%;
  border-color: rgba(240, 171, 252, 0.32);
  animation-delay: -7s;
}

.season-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-4) var(--space-6);
  padding: clamp(20px, 3.2vw, 32px);
}

.season-copy {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.season-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  align-self: flex-start;
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.2);
  backdrop-filter: blur(8px);
  color: #dff7ff;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.season-content h3 {
  font-size: clamp(1.35rem, 3.2cqi, 2.2rem);
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.03em;
  color: #ffffff;
}

.season-subtitle {
  max-width: 560px;
  font-size: 0.9rem;
  line-height: 1.45;
  color: rgba(235, 232, 255, 0.85);
}

.season-actions {
  display: flex;
  align-items: center;
}

.season-button {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 10px 22px;
  border: 0;
  border-radius: var(--radius-pill);
  background: linear-gradient(135deg, #ffffff 0%, #ebe5ff 100%);
  color: #191138;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 10px 26px rgba(9, 6, 28, 0.35);
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease;
}

.season-button:hover:not(:disabled) {
  transform: translateY(-2px) scale(1.015);
  box-shadow: 0 14px 32px rgba(139, 92, 246, 0.45);
}

.season-button:active:not(:disabled) {
  transform: scale(0.96);
}

.season-button:disabled {
  opacity: 0.65;
  cursor: wait;
}

.season-button .cta-arrow {
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.season-button:hover .cta-arrow {
  transform: translateX(4px);
}

.season-progress {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(10, 8, 28, 0.38);
  border: 1px solid rgba(196, 181, 253, 0.24);
}

.season-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 0.84rem;
}

.season-progress-stage {
  color: rgba(235, 232, 255, 0.9);
  font-weight: 600;
}

.season-progress-pct {
  color: #a5f3fc;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.season-progress-track {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.14);
}

.season-progress-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #8b5cf6 0%, #38bdf8 55%, #f0abfc 100%);
  transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.season-message {
  grid-column: 1 / -1;
  font-size: 0.85rem;
  color: #f5d0fe;
}

/* ---- Toolbar: Abas + Switch de Período + Dropdown Ano + Busca ---- */
.insights-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--insights-border);
}

.insights-tabs {
  flex: 1 1 auto;
  min-width: 0;
}

.insights-tabs :deep(.kadem-tab-btn) {
  transition:
    color 200ms ease,
    background-color 220ms ease,
    border-color 220ms ease,
    transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 220ms ease;
}

.insights-tabs :deep(.kadem-tab-btn:active) {
  transform: scale(0.95);
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.period-controls {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

/* Segmented Control com pílula deslizante suave */
.period-segmented {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(74px, 1fr));
  align-items: center;
  height: var(--control-height);
  padding: 3px;
  border-radius: var(--radius-pill);
  background: var(--surface-1);
  border: 1px solid var(--insights-border);
  isolation: isolate;
}

.period-slider {
  position: absolute;
  top: 3px;
  left: 3px;
  width: calc((100% - 6px) / 3);
  height: calc(100% - 6px);
  border-radius: var(--radius-pill);
  background: var(--surface-0);
  box-shadow: var(--shadow-xs);
  transform: translateX(calc(var(--active-index, 0) * 100%));
  transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
  z-index: -1;
}

.period-pill {
  height: 100%;
  padding: 0 12px;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: color 200ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.period-pill:hover {
  color: var(--text-primary);
}

.period-pill[aria-pressed="true"] {
  color: var(--text-primary);
  font-weight: 700;
}

.period-pill:active {
  transform: scale(0.95);
}

/* Seletor personalizado de Ano (mesma altura de 38px) */
.year-dropdown-wrap {
  width: 106px;
}

.insights-year-dropdown :deep(.dropdown-trigger) {
  height: var(--control-height);
  padding: 0 12px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-1);
  border: 1px solid var(--insights-border);
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--text-primary);
  transition: border-color 200ms ease, background-color 200ms ease, transform 180ms ease;
}

.insights-year-dropdown :deep(.dropdown-trigger:hover) {
  background-color: var(--surface-2);
  border-color: color-mix(in srgb, var(--insights-blue) 35%, transparent);
}

.insights-year-dropdown :deep(.dropdown-trigger:active) {
  transform: scale(0.97);
}

.insights-year-dropdown :deep(.item-icon-box) {
  color: var(--insights-blue);
  font-size: 0.8rem;
}

/* Campo de busca limpo, transparente e com a mesma altura de 38px */
.list-search-box {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: var(--control-height);
  padding: 0 8px 0 13px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--insights-border);
  background: var(--surface-1);
  transition: border-color 200ms ease, box-shadow 200ms ease, background-color 200ms ease;
}

.list-search-box:hover {
  background: var(--surface-2);
}

.list-search-box:focus-within {
  background: var(--surface-0);
  border-color: var(--insights-blue);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--insights-blue) 14%, transparent);
}

.list-search-icon {
  color: var(--text-muted);
  font-size: 0.8rem;
  flex-shrink: 0;
}

.list-search-input {
  width: clamp(148px, 20vw, 210px) !important;
  height: 100% !important;
  min-height: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  border: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
  outline: none !important;
  color: var(--text-primary) !important;
  font-family: inherit !important;
  font-size: 0.82rem !important;
  line-height: 1 !important;
}

.list-search-input::placeholder {
  color: var(--text-muted);
}

.list-search-input::-webkit-search-cancel-button {
  -webkit-appearance: none;
  appearance: none;
}

.list-search-clear {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border: 0;
  border-radius: 50%;
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 0.7rem;
  cursor: pointer;
  transition: background-color 180ms ease, color 180ms ease, transform 180ms ease;
}

.list-search-clear:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.list-search-clear:active {
  transform: scale(0.9);
}

.feedback-banner {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in srgb, var(--amber) 34%, transparent);
  background: color-mix(in srgb, var(--amber) 10%, var(--surface-1));
  color: var(--text-primary);
  font-size: 0.84rem;
}

/* ---- Stage & Bento Grid ---- */
.tab-stage {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  transition: opacity 240ms ease;
}

.tab-stage.is-period-loading {
  opacity: 0.62;
}

.period-stage-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.bento-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.38fr) minmax(0, 1fr);
  gap: var(--space-4);
  align-items: stretch;
}

.bento-side-stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

.bento-card {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: clamp(18px, 2.5vw, 24px);
  border-radius: var(--radius-lg);
  border: 1px solid var(--insights-border);
  background: var(--surface-1);
  box-shadow: var(--shadow-card);
  transition: border-color 220ms ease, box-shadow 220ms ease, transform 220ms ease;
}

.bento-card:hover {
  border-color: color-mix(in srgb, var(--insights-blue) 28%, transparent);
  box-shadow: var(--shadow-elevated);
}

.bento-activity {
  background:
    radial-gradient(circle at 92% 10%, color-mix(in srgb, var(--insights-accent) 12%, transparent), transparent 48%),
    linear-gradient(155deg, color-mix(in srgb, var(--insights-blue) 7%, var(--surface-1)), var(--surface-1));
}

.bento-kpis {
  grid-column: 1 / -1;
  padding: var(--space-4);
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.card-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.card-title-row h3 {
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-primary);
}

.card-caption {
  display: block;
  font-size: 0.78rem;
  color: var(--text-muted);
}

.section-icon {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.92rem;
  flex-shrink: 0;
  background: var(--surface-2);
  color: var(--text-primary);
}

.section-icon.accent-blue {
  background: color-mix(in srgb, var(--blue) 14%, transparent);
  color: var(--blue);
}

.section-icon.accent-ai {
  background: color-mix(in srgb, var(--ai-accent) 14%, transparent);
  color: var(--ai-accent);
}

.section-icon.accent-green {
  background: var(--green-high);
  color: var(--green);
}

.section-icon.accent-amber {
  background: var(--amber-high);
  color: var(--amber);
}

.section-icon.accent-red {
  background: var(--red-high);
  color: var(--red);
}

.metric-chip,
.formatted-duration-pill {
  display: inline-flex;
  align-items: center;
  padding: 5px 11px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  border: 1px solid var(--insights-border);
  color: var(--text-secondary);
  font-size: 0.76rem;
  font-weight: 600;
}

/* ---- Hero metric + Gráfico interativo ---- */
.hero-metric-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}

.main-number {
  font-size: clamp(2.4rem, 5cqi, 3.8rem);
  font-weight: 800;
  line-height: 0.98;
  letter-spacing: -0.05em;
  font-variant-numeric: tabular-nums;
  color: var(--text-primary);
}

.main-number span {
  font-size: 0.4em;
  font-weight: 700;
  letter-spacing: 0;
  color: var(--text-muted);
  margin-left: 2px;
}

.chart-shell {
  position: relative;
  margin-top: auto;
  padding-top: 28px;
}

.chart-gridlines {
  position: absolute;
  inset: 28px 0 22px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  pointer-events: none;
}

.chart-gridlines span {
  border-top: 1px dashed color-mix(in srgb, var(--text-muted) 20%, transparent);
}

.chart {
  position: relative;
  display: flex;
  align-items: end;
  gap: 5px;
  min-width: 0;
}

.chart.dense {
  gap: 2px;
}

.chart-column {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  display: grid;
  grid-template-rows: 122px 20px;
  text-align: center;
  outline: none;
  cursor: pointer;
}

.chart-track {
  display: flex;
  align-items: end;
  padding-bottom: 1px;
  border-bottom: 1px solid var(--insights-border);
}

.chart-bar {
  width: 100%;
  margin-inline: 2px;
  height: var(--bar-height);
  border-radius: 6px 6px 2px 2px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--insights-blue) 78%, #fff 10%), color-mix(in srgb, var(--insights-accent) 62%, transparent));
  transform-origin: bottom;
  animation: chart-rise 520ms cubic-bezier(0.22, 1, 0.36, 1) var(--bar-delay, 0ms) both;
  transition: height 400ms cubic-bezier(0.22, 1, 0.36, 1), filter 180ms ease, transform 180ms ease;
}

.chart.dense .chart-bar {
  margin-inline: 0;
  border-radius: 3px 3px 1px 1px;
}

.chart-bar.peak {
  background: linear-gradient(180deg, var(--insights-blue), var(--insights-accent));
  box-shadow: 0 4px 16px color-mix(in srgb, var(--insights-accent) 34%, transparent);
}

.chart-column.is-active .chart-bar {
  filter: brightness(1.18);
  transform: scaleY(1.04);
}

.chart-column.is-empty .chart-bar {
  min-height: 2px;
  background: color-mix(in srgb, var(--text-muted) 18%, transparent);
}

.chart-label {
  padding-top: 5px;
  color: var(--text-muted);
  font-size: 0.67rem;
  font-weight: 600;
  text-transform: capitalize;
  white-space: nowrap;
}

.chart-column.is-peak .chart-label,
.chart-column.is-active .chart-label {
  color: var(--text-primary);
}

.chart-tooltip {
  position: absolute;
  bottom: calc(100% - 18px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-0);
  border: 1px solid var(--insights-border);
  box-shadow: var(--shadow-elevated);
  white-space: nowrap;
  pointer-events: none;
  font-size: 0.72rem;
  animation: tooltip-pop 150ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.chart-tooltip strong {
  color: var(--text-primary);
  font-weight: 700;
}

.chart-tooltip span {
  color: var(--insights-blue);
  font-weight: 700;
}

.card-footer-highlight {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-top: 10px;
  border-top: 1px solid var(--insights-border);
  font-size: 0.84rem;
  color: var(--text-secondary);
}

.card-footer-highlight strong {
  color: var(--text-primary);
}

.highlight-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--insights-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--insights-accent) 20%, transparent);
}

.muted-note {
  color: var(--text-muted);
  font-size: 0.85rem;
  line-height: 1.45;
}

/* ---- Card Música Destaque ---- */
.featured-track {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.featured-cover-wrap {
  position: relative;
  flex-shrink: 0;
  width: 96px;
  height: 96px;
  border-radius: var(--radius-md);
  overflow: hidden;
  box-shadow: var(--shadow-elevated);
}

.featured-cover-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.bento-featured:hover .featured-cover-wrap img {
  transform: scale(1.05);
}

.featured-play-fab {
  position: absolute;
  right: 6px;
  bottom: 6px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 0;
  background: var(--insights-blue);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 0.8rem;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.35);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease;
}

.featured-play-fab:hover:not(:disabled) {
  transform: scale(1.1);
}

.featured-play-fab:active:not(:disabled) {
  transform: scale(0.92);
}

.featured-play-fab:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.featured-meta {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.featured-title {
  font-size: 1.04rem;
  font-weight: 750;
  color: var(--text-primary);
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.featured-channel {
  font-size: 0.82rem;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.featured-stats-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.mini-pill {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 0.74rem;
  font-weight: 600;
}

/* ---- Card Gêneros ---- */
.inline-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border: 0;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--insights-accent) 12%, transparent);
  color: var(--insights-accent);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.inline-link-btn:hover {
  background: color-mix(in srgb, var(--insights-accent) 20%, transparent);
  transform: translateX(2px);
}

.inline-link-btn:active {
  transform: scale(0.95);
}

.top-genre-hero {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.genre-name {
  font-size: clamp(1.35rem, 3cqi, 1.85rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.genre-plays {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.genre-bars {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.genre-bar-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.genre-bar-labels {
  display: flex;
  justify-content: space-between;
  font-size: 0.77rem;
}

.genre-bar-name {
  font-weight: 600;
  color: var(--text-primary);
}

.genre-bar-count {
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.genre-bar-track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  overflow: hidden;
}

.genre-bar-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--insights-accent);
  transition: width 480ms cubic-bezier(0.22, 1, 0.36, 1);
}

.genre-bar-fill.tone-1 { background: var(--insights-blue); }
.genre-bar-fill.tone-2 { background: var(--green); }
.genre-bar-fill.tone-3 { background: var(--amber); }

.pending-sync-note {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  color: var(--amber);
}

/* ---- KPI Grid ---- */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-3);
}

.kpi-tile {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--surface-0);
  border: 1px solid var(--insights-border);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), border-color 200ms ease;
}

.kpi-tile:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--insights-blue) 28%, transparent);
}

.kpi-content {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.kpi-label {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-muted);
}

.kpi-value {
  font-size: clamp(1.15rem, 2.5cqi, 1.55rem);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--text-primary);
  line-height: 1.2;
}

.kpi-sub {
  margin-left: 4px;
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--green);
}

/* ---- Card de Lista de Faixas ---- */
.tracks-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: clamp(16px, 2.5vw, 24px);
  border-radius: var(--radius-lg);
  border: 1px solid var(--insights-border);
  background: var(--surface-1);
  box-shadow: var(--shadow-card);
}

.tracks-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.track-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.track-row {
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  transition: background-color 180ms ease, border-color 180ms ease;
}

.track-row:hover {
  background: var(--surface-2);
  border-color: var(--insights-border);
}

.track-row.is-playing {
  background: color-mix(in srgb, var(--insights-blue) 8%, var(--surface-2));
  border-color: color-mix(in srgb, var(--insights-blue) 24%, transparent);
}

.track-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.track-rank {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  font-size: 0.82rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.track-rank.podium {
  background: var(--surface-2);
  color: var(--text-primary);
}

.rank-top-1 .track-rank.podium {
  background: color-mix(in srgb, var(--amber) 22%, transparent);
  color: var(--amber);
}

.rank-top-2 .track-rank.podium {
  background: color-mix(in srgb, var(--insights-blue) 18%, transparent);
  color: var(--insights-blue);
}

.rank-top-3 .track-rank.podium {
  background: color-mix(in srgb, var(--insights-accent) 18%, transparent);
  color: var(--insights-accent);
}

.track-cover {
  position: relative;
  flex: 0 0 48px;
  width: 48px;
  height: 48px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--surface-2);
  cursor: pointer;
}

.track-cover:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.track-cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.play-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  opacity: 0;
  background: rgba(15, 23, 42, 0.56);
  color: #ffffff;
  font-size: 0.85rem;
  transition: opacity 180ms ease;
}

.track-row:hover .play-overlay,
.track-cover:focus-visible .play-overlay,
.play-overlay.playing {
  opacity: 1;
}

.track-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
  min-width: 0;
}

.track-title-line {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.track-meta strong {
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-meta small {
  font-size: 0.78rem;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-intensity-bar {
  height: 3px;
  width: min(220px, 100%);
  margin-top: 2px;
  border-radius: var(--radius-pill);
  background: var(--surface-3);
  overflow: hidden;
}

.track-intensity-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--insights-blue), var(--insights-accent));
}

.genre-badge-readonly {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  border: 1px solid var(--insights-border);
  color: var(--text-secondary);
  font-size: 0.74rem;
  font-weight: 600;
  white-space: nowrap;
}

/* ---- Select personalizado de gênero na faixa (padrão Nexo) ---- */
.track-right-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.genre-dropdown-wrap {
  width: 162px;
}

.insights-genre-dropdown :deep(.dropdown-trigger) {
  height: 32px;
  padding: 0 11px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-0);
  border: 1px solid var(--insights-border);
  font-size: 0.77rem;
  font-weight: 600;
  color: var(--text-secondary);
  transition: border-color 180ms ease, background-color 180ms ease, color 180ms ease, transform 180ms ease;
}

.insights-genre-dropdown :deep(.dropdown-trigger:hover) {
  background-color: var(--surface-1);
  border-color: color-mix(in srgb, var(--insights-accent) 42%, transparent);
  color: var(--text-primary);
}

.insights-genre-dropdown :deep(.dropdown-trigger.has-active-value) {
  background-color: color-mix(in srgb, var(--insights-accent) 10%, var(--surface-0));
  border-color: color-mix(in srgb, var(--insights-accent) 32%, transparent);
  color: var(--text-primary);
}

.insights-genre-dropdown :deep(.dropdown-trigger:active) {
  transform: scale(0.97);
}

/* ---- Equalizer animado ---- */
.equalizer-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
  flex-shrink: 0;
}

.equalizer-bars span {
  width: 2.5px;
  border-radius: 2px;
  background: var(--insights-blue);
  animation: eq-bounce 0.8s ease-in-out infinite alternate;
}

.equalizer-bars span:nth-child(2) { animation-delay: -0.25s; }
.equalizer-bars span:nth-child(3) { animation-delay: -0.5s; }

/* ---- State Cards & Skeletons ---- */
.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
  padding: var(--space-9) var(--space-5);
  border-radius: var(--radius-lg);
  border: 1px solid var(--insights-border);
  background: var(--surface-1);
}

.state-card.compact {
  border: 0;
  background: transparent;
  padding: var(--space-7) var(--space-4);
}

.state-icon {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--insights-blue) 12%, transparent);
  color: var(--insights-blue);
  font-size: 1.2rem;
}

.state-card h3 {
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--text-primary);
}

.state-card p {
  max-width: 400px;
  font-size: 0.88rem;
  color: var(--text-muted);
}

.overview-skeleton .sk-card,
.list-skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sk-featured-row,
.sk-track-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sk-meta-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sk-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-3);
}

/* ---- Foco & Acessibilidade ---- */
.insights-view button:focus-visible,
.chart-column:focus-visible {
  outline: 2px solid var(--insights-blue);
  outline-offset: 2px;
}

/* ---- Transições Suaves ---- */
.tab-panel-enter-active {
  transition: opacity 260ms ease, transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
}

.tab-panel-leave-active {
  transition: opacity 170ms ease, transform 180ms ease;
}

.tab-panel-enter-from {
  opacity: 0;
  transform: translateY(10px) scale(0.992);
}

.tab-panel-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.995);
}

.period-fade-enter-active {
  transition: opacity 260ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.period-fade-leave-active {
  transition: opacity 160ms ease;
}

.period-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.period-fade-leave-to {
  opacity: 0;
}

.control-reveal-enter-active {
  transition: opacity 220ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.control-reveal-leave-active {
  transition: opacity 160ms ease, transform 160ms ease;
}

.control-reveal-enter-from,
.control-reveal-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.97);
}

.list-item-enter-active,
.list-item-leave-active {
  transition: opacity 220ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.list-item-enter-from,
.list-item-leave-to {
  opacity: 0;
  transform: translateX(-8px);
}

.list-item-move {
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes chart-rise {
  from { transform: scaleY(0); }
  to { transform: scaleY(1); }
}

@keyframes tooltip-pop {
  from { opacity: 0; transform: translateX(-50%) translateY(4px) scale(0.95); }
  to { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
}

@keyframes eq-bounce {
  from { height: 3px; }
  to { height: 12px; }
}

@keyframes aurora-drift {
  from { transform: translate3d(-3%, -2%, 0) scale(1); }
  to { transform: translate3d(4%, 3%, 0) scale(1.06); }
}

@keyframes banner-drift {
  from { transform: translate3d(0, 0, 0) rotate(-25deg); }
  to { transform: translate3d(-4%, 7%, 0) rotate(-18deg); }
}

@media (pointer: coarse) {
  .track-cover .play-overlay {
    opacity: 1;
    background: rgba(15, 23, 42, 0.42);
  }
}

@media (prefers-reduced-motion: reduce) {
  .insights-view *,
  .insights-view *::before,
  .insights-view *::after {
    animation: none !important;
    transition: none !important;
  }
}

@container radio-insights (max-width: 780px) {
  .bento-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .kpi-grid,
  .sk-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .season-content {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container radio-insights (max-width: 600px) {
  .track-main {
    flex-wrap: wrap;
  }
  .track-right-controls {
    width: 100%;
    justify-content: space-between;
    padding-left: 60px;
  }
  .genre-dropdown-wrap {
    flex: 1;
    max-width: 210px;
  }
}

@container radio-insights (max-width: 520px) {
  .chart-column {
    grid-template-rows: 96px 18px;
  }
  .chart-label {
    font-size: 0.6rem;
  }
  .genre-badge-readonly {
    display: none;
  }
  .track-right-controls {
    padding-left: 0;
  }
}
</style>
