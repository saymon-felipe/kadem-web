<template>
  <section class="discover-view">
    <header class="discover-header">
      <div class="discover-title-block">
        <span class="discover-eyebrow">
          <font-awesome-icon icon="compass" />
          <span>Descoberta</span>
        </span>
        <h2 class="discover-title">Explorar Áudio &amp; Podcasts</h2>
        <p class="discover-subtitle">
          Músicas em alta, rádios infinitas e novos episódios dos seus criadores favoritos.
        </p>
      </div>

      <div class="discover-header-actions">
        <button
          type="button"
          class="action-pill secondary"
          @click="$emit('open-add-podcast')"
        >
          <font-awesome-icon icon="rss" />
          <span>Adicionar podcast</span>
        </button>
        <button
          type="button"
          class="action-pill ghost"
          :disabled="discovery.home_loading"
          title="Atualizar recomendações"
          @click="refreshHome"
        >
          <font-awesome-icon icon="arrows-rotate" :spin="discovery.home_loading" />
          <span>Atualizar</span>
        </button>
      </div>
    </header>

    <section v-if="showRetroBanner" class="discover-retro-banner" aria-label="Retrospectiva Kadem">
      <div class="discover-retro-copy">
        <span class="discover-retro-badge">
          <font-awesome-icon icon="wand-magic-sparkles" />
          <span>Dezembro · Retrospectiva {{ currentYear }}</span>
        </span>
        <strong>{{ retroBannerTitle }}</strong>
        <span>{{ retroBannerSubtitle }}</span>
        <div v-if="retroStatus === 'generating'" class="discover-retro-progress" aria-live="polite">
          <div class="discover-retro-progress-track">
            <span class="discover-retro-progress-fill" :style="{ width: `${retroProgressPercent}%` }"></span>
          </div>
          <strong>{{ retroProgressPercent }}%</strong>
        </div>
      </div>
      <button type="button" class="action-pill primary" @click="$emit('open-insights')">
        <font-awesome-icon :icon="retroStatus === 'ready' ? 'play' : 'wand-magic-sparkles'" />
        <span>{{ retroStatus === 'ready' ? 'Ver retrospectiva' : 'Abrir retrospectiva' }}</span>
      </button>
    </section>

    <KademSkeletonGroup
      v-if="discovery.home_loading && !discovery.home"
      class="discover-skeleton"
      label="Carregando descoberta…"
    >
      <div class="sk-section">
        <KademSkeleton :width="220" :height="20" />
        <div class="sk-chips-row">
          <KademSkeleton v-for="n in 6" :key="n" shape="pill" :width="110" :height="34" />
        </div>
      </div>
      <div class="sk-section">
        <KademSkeleton :width="240" :height="20" />
        <div class="sk-cards-row">
          <div v-for="n in 5" :key="n" class="sk-card" :style="{ '--sk-delay': `${n * 70}ms` }">
            <KademSkeleton shape="block" width="100%" :height="156" />
            <KademSkeleton width="82%" :height="13" />
            <KademSkeleton width="56%" :height="11" />
          </div>
        </div>
      </div>
      <div class="sk-section">
        <KademSkeleton :width="210" :height="20" />
        <div class="sk-list-grid">
          <div v-for="n in 6" :key="n" class="sk-row">
            <KademSkeleton shape="block" :width="44" :height="44" />
            <div class="sk-row-meta">
              <KademSkeleton width="70%" :height="12" />
              <KademSkeleton width="42%" :height="10" />
            </div>
          </div>
        </div>
      </div>
    </KademSkeletonGroup>

    <div v-else-if="discovery.error && !discovery.home" class="state-card">
      <div class="state-icon">
        <font-awesome-icon icon="compass" />
      </div>
      <h3>Não foi possível carregar a descoberta</h3>
      <p>{{ discovery.error }}</p>
      <button type="button" class="action-pill primary" @click="refreshHome">
        <font-awesome-icon icon="arrows-rotate" />
        <span>Tentar novamente</span>
      </button>
    </div>

    <div v-else class="discover-sections">
      <!-- 1. Continuar de onde parou -->
      <section v-if="resumeItems.length > 0" class="shelf-section">
        <div class="section-head">
          <div class="section-title-group">
            <span class="section-icon accent-blue">
              <font-awesome-icon icon="clock" />
            </span>
            <div>
              <h3>Continuar de onde parou</h3>
              <p>Retome episódios e sessões recentes em um clique</p>
            </div>
          </div>
        </div>

        <div class="horizontal-scroll custom-scrollbar">
          <article
            v-for="item in resumeItems"
            :key="item.key"
            class="resume-card"
            :class="{ playing: item.isPlaying }"
            @click="handleResumeCardClick(item)"
          >
            <img
              :src="item.cover || defaultMusicCover"
              :alt="item.title"
              class="resume-cover"
              loading="lazy"
              @error="onImageError"
            />
            <div class="resume-meta">
              <span class="resume-kind">{{ item.kindLabel }}</span>
              <strong class="resume-title" :title="item.title">{{ item.title }}</strong>
              <span class="resume-subtitle" :title="item.subtitle">{{ item.subtitle }}</span>
              <div v-if="item.kind === 'episode'" class="resume-progress-wrap">
                <div class="resume-progress-track">
                  <div class="resume-progress-fill" :style="{ width: `${item.progressPct}%` }"></div>
                </div>
                <span v-if="item.remainingText" class="resume-remaining">{{ item.remainingText }}</span>
              </div>
            </div>
            <button
              type="button"
              class="play-fab"
              :class="{ active: item.isPlaying }"
              :title="item.isPlaying ? 'Pausar' : 'Continuar'"
              @click.stop="handleResumePlay(item)"
            >
              <font-awesome-icon :icon="item.isPlaying ? 'pause' : 'play'" />
            </button>
          </article>
        </div>
      </section>

      <!-- 2. Explorar por Tema / Mood -->
      <section class="shelf-section">
        <div class="section-head wrap">
          <div class="section-title-group">
            <span class="section-icon accent-ai">
              <font-awesome-icon icon="wand-magic-sparkles" />
            </span>
            <div>
              <h3>Explorar por Tema &amp; Mood</h3>
              <p>Navegue por categorias de podcast ou climas musicais</p>
            </div>
          </div>

          <KademTabs
            v-model="exploreTab"
            :tabs="exploreTabs"
            variant="pills"
            aria-label="Tipo de exploração"
            class="explore-tabs"
          />
        </div>

        <Transition name="fade-switch" mode="out-in">
          <div v-if="exploreTab === 'podcasts'" key="explore-podcasts" class="explore-tab-body">
            <div class="chips-scroll custom-scrollbar">
              <button
                v-for="cat in podcastCategories"
                :key="cat.id || cat.slug"
                type="button"
                class="chip-btn"
                :class="{ active: isCategoryActive(cat) }"
                @click="selectPodcastCategory(cat)"
              >
                <span>{{ cat.label }}</span>
              </button>
            </div>

            <Transition name="fade-switch" mode="out-in">
              <div v-if="discovery.category_loading" key="cat-loading" class="inline-grid-skeleton">
                <KademSkeletonGroup label="Carregando categoria de podcasts…">
                  <div class="podcast-cards-grid">
                    <div v-for="n in 4" :key="n" class="sk-card">
                      <KademSkeleton shape="block" width="100%" :height="140" />
                      <KademSkeleton width="80%" :height="12" />
                      <KademSkeleton width="55%" :height="10" />
                    </div>
                  </div>
                </KademSkeletonGroup>
              </div>

              <div
                v-else-if="discovery.active_category && discovery.category_items.length > 0"
                :key="`cat-panel-${discovery.active_category.id || discovery.active_category.slug || discovery.active_category}`"
                class="expanded-panel"
              >
                <div class="expanded-panel-head">
                  <h4>
                    <font-awesome-icon icon="podcast" />
                    <span>{{ discovery.active_category.label || discovery.active_category }}</span>
                  </h4>
                  <button type="button" class="icon-close-btn" title="Fechar categoria" @click="clearPodcastCategory">
                    <font-awesome-icon icon="xmark" />
                  </button>
                </div>

                <div class="horizontal-scroll custom-scrollbar">
                  <article
                    v-for="show in discovery.category_items"
                    :key="getPodcastKey(show)"
                    class="podcast-card"
                    @click="openShowItem(show)"
                  >
                    <div class="podcast-cover-wrap">
                      <img
                        :src="show.artwork_url || defaultMusicCover"
                        :alt="decodeTitle(show.title)"
                        class="podcast-cover"
                        loading="lazy"
                        @error="onImageError"
                      />
                      <button
                        type="button"
                        class="cover-play-btn"
                        :class="{ 'is-visible': isPlayingPodcast(show) }"
                        :disabled="isPlayingPodcast(show)"
                        title="Tocar episódio mais recente"
                        @click.stop="playPodcastQuick(show)"
                      >
                        <font-awesome-icon v-if="isPlayingPodcast(show)" icon="spinner" spin />
                        <font-awesome-icon v-else icon="play" />
                      </button>
                    </div>
                    <div class="podcast-card-body">
                      <strong class="card-title line-clamp-2" :title="decodeTitle(show.title)">
                        {{ decodeTitle(show.title) }}
                      </strong>
                      <button
                        v-if="show.author"
                        type="button"
                        class="card-author-link"
                        @click.stop="openShowCreator(show)"
                      >
                        {{ decodeTitle(show.author) }}
                      </button>
                    </div>
                    <div class="podcast-card-footer">
                      <button
                        type="button"
                        class="subscribe-btn"
                        :class="{ subscribed: isShowSubscribed(show) }"
                        :disabled="isSubscribing(show) || (!isShowSubscribed(show) && !canSubscribe(show))"
                        :title="subscribeButtonTitle(show)"
                        @click.stop="handleSubscribePodcast(show)"
                      >
                        <font-awesome-icon v-if="isSubscribing(show)" icon="spinner" spin />
                        <font-awesome-icon v-else :icon="isShowSubscribed(show) ? 'check' : 'plus'" />
                        <span>{{ isShowSubscribed(show) ? "Seguindo" : "Seguir" }}</span>
                      </button>
                      <button
                        type="button"
                        class="open-btn"
                        title="Abrir detalhes"
                        @click.stop="openShowItem(show)"
                      >
                        <font-awesome-icon icon="chevron-right" />
                      </button>
                    </div>
                  </article>
                </div>
              </div>

              <div v-else-if="discovery.active_category && !discovery.category_loading" key="cat-empty" class="empty-inline">
                Nenhum podcast encontrado nesta categoria.
              </div>
            </Transition>
          </div>

          <div v-else key="explore-music" class="explore-tab-body">
            <div class="chips-scroll custom-scrollbar">
              <button
                v-for="mood in musicMoods"
                :key="mood.slug"
                type="button"
                class="chip-btn"
                :class="{ active: isMoodActive(mood) }"
                @click="selectMood(mood)"
              >
                <span>{{ mood.title }}</span>
              </button>
            </div>

            <Transition name="fade-switch" mode="out-in">
              <div v-if="discovery.mood_loading" key="mood-loading" class="inline-grid-skeleton">
                <KademSkeletonGroup label="Carregando músicas do mood…">
                  <div class="tracks-two-col">
                    <div v-for="n in 4" :key="n" class="sk-row">
                      <KademSkeleton shape="block" :width="44" :height="44" />
                      <div class="sk-row-meta">
                        <KademSkeleton width="72%" :height="12" />
                        <KademSkeleton width="45%" :height="10" />
                      </div>
                    </div>
                  </div>
                </KademSkeletonGroup>
              </div>

              <div
                v-else-if="discovery.active_mood && discovery.mood_tracks.length > 0"
                :key="`mood-panel-${discovery.active_mood.slug}`"
                class="expanded-panel"
              >
                <div class="expanded-panel-head">
                  <h4>
                    <font-awesome-icon icon="headphones" />
                    <span>{{ discovery.active_mood.title }}</span>
                  </h4>
                  <button type="button" class="icon-close-btn" title="Fechar mood" @click="clearMood">
                    <font-awesome-icon icon="xmark" />
                  </button>
                </div>

                <div class="tracks-two-col">
                  <div
                    v-for="(track, idx) in discovery.mood_tracks"
                    :key="track.youtube_id || track.deezer_id || idx"
                    class="track-item"
                    :class="{ playing: isTrackPlaying(track), resolving: isResolvingTrack(track) }"
                    @click="playTrack(track)"
                  >
                    <div class="thumb-wrap">
                      <img
                        :src="track.thumbnail || defaultMusicCover"
                        :alt="decodeTitle(track.title)"
                        class="track-thumb"
                        loading="lazy"
                        @error="onImageError"
                      />
                      <div class="thumb-play-overlay" :class="{ visible: isResolvingTrack(track) }">
                        <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                        <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
                      </div>
                    </div>
                    <div class="track-meta">
                      <div class="track-title-line">
                        <span
                          v-if="isTrackPlaying(track) && player.is_playing"
                          class="equalizer-bars"
                          aria-hidden="true"
                        >
                          <span></span><span></span><span></span>
                        </span>
                        <strong class="track-title" :title="decodeTitle(track.title)">
                          {{ decodeTitle(track.title) }}
                        </strong>
                      </div>
                      <div class="track-sub">
                        <button
                          v-if="track.channel"
                          type="button"
                          class="card-author-link"
                          @click.stop="openTrackCreator(track)"
                        >
                          {{ decodeTitle(track.channel) }}
                        </button>
                        <span v-if="track.duration_seconds" class="track-duration">
                          • {{ formatDuration(track.duration_seconds) }}
                        </span>
                      </div>
                    </div>
                    <div class="track-actions">
                      <button
                        type="button"
                        class="icon-action primary"
                        :disabled="!canPlayTrack(track) || isResolvingTrack(track)"
                        :title="isTrackPlaying(track) && player.is_playing ? 'Pausar' : 'Tocar'"
                        @click.stop="playTrack(track)"
                      >
                        <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                        <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
                      </button>
                      <div class="secondary-actions">
                        <button
                          type="button"
                          class="icon-action radio-btn"
                          :disabled="!canStartRadio(track) || startingRadioKey === trackKey(track)"
                          title="Iniciar rádio infinita"
                          @click.stop="startRadio(track)"
                        >
                          <font-awesome-icon v-if="startingRadioKey === trackKey(track)" icon="spinner" spin />
                          <font-awesome-icon v-else icon="infinity" />
                        </button>
                        <button
                          type="button"
                          class="icon-action"
                          :disabled="!canPlayTrack(track)"
                          title="Adicionar à fila"
                          @click.stop="queueTrack(track)"
                        >
                          <font-awesome-icon icon="list-ul" />
                        </button>
                        <button
                          type="button"
                          class="icon-action"
                          :disabled="!canPlayTrack(track)"
                          title="Adicionar à playlist"
                          @click.stop="$emit('add-track-to-playlist', track)"
                        >
                          <font-awesome-icon icon="plus" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div v-else-if="discovery.active_mood && !discovery.mood_loading" key="mood-empty" class="empty-inline">
                Nenhuma faixa encontrada para este mood.
              </div>
            </Transition>
          </div>
        </Transition>
      </section>

      <!-- 3. Novidades de quem você segue -->
      <section v-if="inboxEpisodes.length > 0" class="shelf-section">
        <div class="section-head">
          <div class="section-title-group">
            <span class="section-icon accent-green">
              <font-awesome-icon icon="podcast" />
            </span>
            <div>
              <h3>Novidades de quem você segue</h3>
              <p>Últimos episódios dos seus podcasts inscritos</p>
            </div>
          </div>
        </div>

        <div class="horizontal-scroll custom-scrollbar">
          <article
            v-for="ep in inboxEpisodes"
            :key="ep.id"
            class="episode-shelf-card"
            :class="{ playing: isEpisodePlaying(ep) }"
            @click="playEpisode(ep)"
          >
            <div class="episode-shelf-top">
              <div class="thumb-wrap lg">
                <img
                  :src="ep.thumbnail_url || ep.show_artwork_url || defaultMusicCover"
                  :alt="decodeTitle(ep.title)"
                  class="episode-shelf-cover"
                  loading="lazy"
                  @error="onImageError"
                />
                <div class="thumb-play-overlay">
                  <font-awesome-icon :icon="isEpisodePlaying(ep) && player.is_playing ? 'pause' : 'play'" />
                </div>
              </div>
              <div class="episode-shelf-meta">
                <button
                  v-if="ep.show_title"
                  type="button"
                  class="card-author-link"
                  @click.stop="openEpisodeShow(ep)"
                >
                  {{ decodeTitle(ep.show_title) }}
                </button>
                <div class="track-title-line">
                  <span
                    v-if="isEpisodePlaying(ep) && player.is_playing"
                    class="equalizer-bars"
                    aria-hidden="true"
                  >
                    <span></span><span></span><span></span>
                  </span>
                  <strong class="card-title line-clamp-2" :title="decodeTitle(ep.title)">
                    {{ decodeTitle(ep.title) }}
                  </strong>
                </div>
                <span class="episode-date-line">
                  <span v-if="ep.published_at">{{ formatRelativeDate(ep.published_at) }}</span>
                  <span v-if="ep.published_at && ep.duration_seconds"> • </span>
                  <span v-if="ep.duration_seconds">{{ formatDuration(ep.duration_seconds) }}</span>
                </span>
              </div>
            </div>
            <div class="episode-shelf-actions">
              <button
                type="button"
                class="action-pill sm primary"
                @click.stop="playEpisode(ep)"
              >
                <font-awesome-icon :icon="isEpisodePlaying(ep) && player.is_playing ? 'pause' : 'play'" />
                <span>{{ isEpisodePlaying(ep) && player.is_playing ? "Pausar" : "Tocar" }}</span>
              </button>
              <button
                type="button"
                class="action-pill sm ghost secondary-row-btn"
                @click.stop="queueEpisode(ep)"
              >
                <font-awesome-icon icon="plus" />
                <span>Fila</span>
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- 4. Em Alta no Brasil — Podcasts -->
      <section v-if="topPodcasts.length > 0" class="shelf-section">
        <div class="section-head">
          <div class="section-title-group">
            <span class="section-icon accent-amber">
              <font-awesome-icon icon="fire" />
            </span>
            <div>
              <h3>Em Alta no Brasil — Podcasts</h3>
              <p>Os shows mais ouvidos do momento</p>
            </div>
          </div>
        </div>

        <div class="horizontal-scroll custom-scrollbar">
          <article
            v-for="(show, idx) in topPodcasts"
            :key="getPodcastKey(show)"
            class="podcast-card"
            @click="openShowItem(show)"
          >
            <div class="podcast-cover-wrap">
              <img
                :src="show.artwork_url || defaultMusicCover"
                :alt="decodeTitle(show.title)"
                class="podcast-cover"
                loading="lazy"
                @error="onImageError"
              />
              <span class="rank-badge">#{{ idx + 1 }}</span>
              <span v-if="show.categories?.[0]" class="category-badge">
                {{ show.categories[0] }}
              </span>
              <button
                type="button"
                class="cover-play-btn"
                :class="{ 'is-visible': isPlayingPodcast(show) }"
                :disabled="isPlayingPodcast(show)"
                title="Tocar episódio mais recente"
                @click.stop="playPodcastQuick(show)"
              >
                <font-awesome-icon v-if="isPlayingPodcast(show)" icon="spinner" spin />
                <font-awesome-icon v-else icon="play" />
              </button>
            </div>

            <div class="podcast-card-body">
              <strong class="card-title line-clamp-2" :title="decodeTitle(show.title)">
                {{ decodeTitle(show.title) }}
              </strong>
              <button
                v-if="show.author"
                type="button"
                class="card-author-link"
                @click.stop="openShowCreator(show)"
              >
                {{ decodeTitle(show.author) }}
              </button>
            </div>

            <div class="podcast-card-footer">
              <button
                type="button"
                class="subscribe-btn"
                :class="{ subscribed: isShowSubscribed(show) }"
                :disabled="isSubscribing(show) || (!isShowSubscribed(show) && !canSubscribe(show))"
                :title="subscribeButtonTitle(show)"
                @click.stop="handleSubscribePodcast(show)"
              >
                <font-awesome-icon v-if="isSubscribing(show)" icon="spinner" spin />
                <font-awesome-icon v-else :icon="isShowSubscribed(show) ? 'check' : 'plus'" />
                <span>{{ isShowSubscribed(show) ? "Seguindo" : "Seguir" }}</span>
              </button>
              <button
                type="button"
                class="open-btn"
                title="Abrir show"
                @click.stop="openShowItem(show)"
              >
                <font-awesome-icon icon="chevron-right" />
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- 5. Em Alta no Brasil — Músicas -->
      <section v-if="topMusic.length > 0" class="shelf-section">
        <div class="section-head">
          <div class="section-title-group">
            <span class="section-icon accent-blue">
              <font-awesome-icon icon="fire" />
            </span>
            <div>
              <h3>Em Alta no Brasil — Músicas</h3>
              <p>Toque imediatamente ou inicie uma rádio inteligente</p>
            </div>
          </div>
        </div>

        <div class="tracks-two-col">
          <div
            v-for="(track, idx) in topMusic"
            :key="track.youtube_id || track.deezer_id || idx"
            class="track-item"
            :class="{ playing: isTrackPlaying(track), resolving: isResolvingTrack(track) }"
            @click="playTrack(track)"
          >
            <span class="track-rank" :class="{ active: isTrackPlaying(track) }">{{ idx + 1 }}</span>
            <div class="thumb-wrap">
              <img
                :src="track.thumbnail || defaultMusicCover"
                :alt="decodeTitle(track.title)"
                class="track-thumb"
                loading="lazy"
                @error="onImageError"
              />
              <div class="thumb-play-overlay" :class="{ visible: isResolvingTrack(track) }">
                <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
              </div>
            </div>
            <div class="track-meta">
              <div class="track-title-line">
                <span
                  v-if="isTrackPlaying(track) && player.is_playing"
                  class="equalizer-bars"
                  aria-hidden="true"
                >
                  <span></span><span></span><span></span>
                </span>
                <strong class="track-title" :title="decodeTitle(track.title)">
                  {{ decodeTitle(track.title) }}
                </strong>
              </div>
              <div class="track-sub">
                <button
                  v-if="track.channel"
                  type="button"
                  class="card-author-link"
                  @click.stop="openTrackCreator(track)"
                >
                  {{ decodeTitle(track.channel) }}
                </button>
                <span v-if="track.duration_seconds" class="track-duration">
                  • {{ formatDuration(track.duration_seconds) }}
                </span>
              </div>
            </div>
            <div class="track-actions">
              <button
                type="button"
                class="icon-action primary"
                :disabled="!canPlayTrack(track) || isResolvingTrack(track)"
                :title="isTrackPlaying(track) && player.is_playing ? 'Pausar' : 'Tocar'"
                @click.stop="playTrack(track)"
              >
                <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
              </button>
              <div class="secondary-actions">
                <button
                  type="button"
                  class="icon-action radio-btn"
                  :disabled="!canStartRadio(track) || startingRadioKey === trackKey(track)"
                  title="Rádio infinita"
                  @click.stop="startRadio(track)"
                >
                  <font-awesome-icon v-if="startingRadioKey === trackKey(track)" icon="spinner" spin />
                  <font-awesome-icon v-else icon="infinity" />
                </button>
                <button
                  type="button"
                  class="icon-action"
                  :disabled="!canPlayTrack(track)"
                  title="Adicionar à fila"
                  @click.stop="queueTrack(track)"
                >
                  <font-awesome-icon icon="list-ul" />
                </button>
                <button
                  type="button"
                  class="icon-action"
                  :disabled="!canPlayTrack(track)"
                  title="Adicionar à playlist"
                  @click.stop="$emit('add-track-to-playlist', track)"
                >
                  <font-awesome-icon icon="plus" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 6. Feito para você -->
      <section
        v-for="shelf in personalizedShelves"
        :key="shelf.id || shelf.title"
        class="shelf-section"
      >
        <div class="section-head">
          <div class="section-title-group">
            <span class="section-icon accent-ai">
              <font-awesome-icon :icon="shelf.type === 'creators' ? 'users' : 'wand-magic-sparkles'" />
            </span>
            <div>
              <h3>{{ shelf.title }}</h3>
              <p v-if="shelf.type === 'creators'">Baseado nos artistas e canais que você acompanha</p>
              <p v-else>Seleção personalizada para o seu ritmo</p>
            </div>
          </div>
        </div>

        <div v-if="shelf.type === 'creators'" class="horizontal-scroll custom-scrollbar">
          <article
            v-for="creator in shelf.items || []"
            :key="`${creator.source_type}:${creator.external_id}`"
            class="creator-shelf-card"
            @click="$emit('open-creator', creator)"
          >
            <div class="creator-avatar-wrap">
              <img
                v-if="creator.avatar_url && !failedAvatars[creatorKey(creator)]"
                :src="creator.avatar_url"
                :alt="decodeTitle(creator.name)"
                class="creator-avatar"
                loading="lazy"
                @error="markAvatarFailed(creator)"
              />
              <div v-else class="creator-avatar-fallback">
                {{ getCreatorInitial(creator.name) }}
              </div>
            </div>
            <strong class="card-title text-center line-clamp-2" :title="decodeTitle(creator.name)">
              {{ decodeTitle(creator.name) }}
            </strong>
            <span class="creator-type-pill">{{ creatorSourceLabel(creator.source_type) }}</span>
            <button
              type="button"
              class="subscribe-btn full"
              :class="{ subscribed: isCreatorFollowed(creator) }"
              :disabled="isFollowingAction(creator)"
              @click.stop="toggleFollowCreator(creator)"
            >
              <font-awesome-icon v-if="isFollowingAction(creator)" icon="spinner" spin />
              <font-awesome-icon v-else :icon="isCreatorFollowed(creator) ? 'user-check' : 'user-plus'" />
              <span>{{ isCreatorFollowed(creator) ? "Seguindo" : "Seguir" }}</span>
            </button>
          </article>
        </div>

        <div v-else class="horizontal-scroll custom-scrollbar">
          <article
            v-for="(track, idx) in shelf.items || []"
            :key="track.youtube_id || track.deezer_id || idx"
            class="music-shelf-card"
            :class="{ playing: isTrackPlaying(track) }"
            @click="playTrack(track)"
          >
            <div class="music-cover-wrap">
              <img
                :src="track.thumbnail || defaultMusicCover"
                :alt="decodeTitle(track.title)"
                class="music-shelf-cover"
                loading="lazy"
                @error="onImageError"
              />
              <button
                type="button"
                class="cover-play-btn"
                :class="{ 'is-visible': isResolvingTrack(track) || isTrackPlaying(track) }"
                :disabled="!canPlayTrack(track) || isResolvingTrack(track)"
                :title="isTrackPlaying(track) && player.is_playing ? 'Pausar' : 'Tocar'"
                @click.stop="playTrack(track)"
              >
                <font-awesome-icon v-if="isResolvingTrack(track)" icon="spinner" spin />
                <font-awesome-icon v-else :icon="isTrackPlaying(track) && player.is_playing ? 'pause' : 'play'" />
              </button>
            </div>
            <div class="music-shelf-body">
              <div class="track-title-line">
                <span
                  v-if="isTrackPlaying(track) && player.is_playing"
                  class="equalizer-bars"
                  aria-hidden="true"
                >
                  <span></span><span></span><span></span>
                </span>
                <strong class="card-title line-clamp-2" :title="decodeTitle(track.title)">
                  {{ decodeTitle(track.title) }}
                </strong>
              </div>
              <button
                v-if="track.channel"
                type="button"
                class="card-author-link"
                @click.stop="openTrackCreator(track)"
              >
                {{ decodeTitle(track.channel) }}
              </button>
            </div>
            <div class="music-shelf-actions secondary-actions">
              <button
                type="button"
                class="icon-action radio-btn"
                :disabled="!canStartRadio(track) || startingRadioKey === trackKey(track)"
                title="Rádio infinita"
                @click.stop="startRadio(track)"
              >
                <font-awesome-icon v-if="startingRadioKey === trackKey(track)" icon="spinner" spin />
                <font-awesome-icon v-else icon="infinity" />
              </button>
              <button
                type="button"
                class="icon-action"
                :disabled="!canPlayTrack(track)"
                title="Adicionar à fila"
                @click.stop="queueTrack(track)"
              >
                <font-awesome-icon icon="list-ul" />
              </button>
              <button
                type="button"
                class="icon-action"
                :disabled="!canPlayTrack(track)"
                title="Adicionar à playlist"
                @click.stop="$emit('add-track-to-playlist', track)"
              >
                <font-awesome-icon icon="plus" />
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- Estado vazio global -->
      <div
        v-if="!discovery.home_loading && !hasAnyDiscoverContent"
        class="state-card"
      >
        <div class="state-icon">
          <font-awesome-icon icon="compass" />
        </div>
        <h3>Nada para descobrir ainda</h3>
        <p>Atualize o feed de descoberta ou adicione um podcast pelo endereço RSS / YouTube.</p>
        <div class="state-actions">
          <button type="button" class="action-pill primary" @click="refreshHome">
            <font-awesome-icon icon="arrows-rotate" />
            <span>Atualizar</span>
          </button>
          <button type="button" class="action-pill secondary" @click="$emit('open-add-podcast')">
            <font-awesome-icon icon="rss" />
            <span>Adicionar podcast</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import defaultMusicCover from "@/assets/images/kadem-default-music.jpg";
import { decode_html_entities } from "@/utils/string_helpers";
import KademSkeleton from "@/components/ui/KademSkeleton.vue";
import KademSkeletonGroup from "@/components/ui/KademSkeletonGroup.vue";
import { useDiscoveryStore } from "@/stores/discovery";
import { usePodcastsStore } from "@/stores/podcasts";
import { usePlayerStore } from "@/stores/player";
import { useRadioStore } from "@/stores/radio";
import { useAppStore } from "@/stores/app";
import { useRadioInsightsStore } from "@/stores/radioInsights";
import { useUtilsStore } from "@/stores/utils";
import { radioRepository } from "@/services/localData";
import { radioFlowApi } from "@/services/radioFlowApi";
import {
  canPlayTrack,
  canStartRadio,
  creatorSourceLabel,
  findFollowedCreatorRecord,
  findSubscribedShow,
  formatDuration,
  formatRelativeDate,
  formatRemainingMinutes,
  getCreatorInitial,
  getPodcastKey,
  isEpisodeCurrentlyPlaying,
  isTrackCurrentlyPlaying,
  normalizeDiscoveredEpisode,
  resolveSubscribePayload,
  toCreatorPayloadFromShow,
  toCreatorPayloadFromTrack,
  toSafeHttpUrl,
} from "./discoveryHelpers";

const emit = defineEmits([
  "open-show",
  "open-creator",
  "open-playlist",
  "open-add-podcast",
  "add-track-to-playlist",
  "open-insights",
]);

const discovery = useDiscoveryStore();
const podcasts = usePodcastsStore();
const player = usePlayerStore();
const radio = useRadioStore();
const app = useAppStore();
const insightsStore = useRadioInsightsStore();
const utils = useUtilsStore();

const nowDate = new Date();
const isDecember = nowDate.getMonth() === 11;
const currentYear = nowDate.getFullYear();
const retroMeta = computed(() => (
  insightsStore.retrospective?.year === currentYear ? insightsStore.retrospective : null
));
const retroStatus = computed(() => retroMeta.value?.status || "not_generated");
const retroProgressPercent = computed(() => {
  const raw = Number(retroMeta.value?.progress_percent);
  if (Number.isFinite(raw) && raw > 0) return Math.min(100, Math.max(0, Math.round(raw)));
  return retroStatus.value === "generating" ? 5 : 0;
});
const showRetroBanner = computed(() => (
  isDecember && (retroStatus.value !== "not_generated" || retroMeta.value?.eligible !== false)
));
const retroBannerTitle = computed(() => {
  if (retroStatus.value === "ready") return `Sua Retrospectiva ${currentYear} está pronta`;
  if (retroStatus.value === "generating") return `Preparando sua Retrospectiva ${currentYear}…`;
  return `Sua Retrospectiva ${currentYear} está pronta para ser criada`;
});
const retroBannerSubtitle = computed(() => {
  if (retroStatus.value === "ready") return "Assista com trilha sonora e compartilhe seu vídeo MP4.";
  if (retroStatus.value === "generating") {
    return retroMeta.value?.progress_stage || "Estamos montando seus slides e o trecho da sua música nº 1.";
  }
  return "Gere uma vez o vídeo com suas músicas mais ouvidas do ano.";
});

const exploreTab = ref("podcasts");
const exploreTabs = [
  { id: "podcasts", label: "Podcasts", icon: "podcast" },
  { id: "music", label: "Músicas", icon: "music" },
];

const subscribingKeys = ref({});
const followingKeys = ref({});
const startingRadioKey = ref(null);
const resolvingTrackKey = ref(null);
const playingPodcastKey = ref(null);
const failedAvatars = ref({});

onMounted(() => {
  if (!discovery.home && !discovery.home_loading) {
    void discovery.loadHome().catch(() => {});
  }
  if (isDecember && utils.connection.connected && !insightsStore.retrospective) {
    void insightsStore.fetchRetrospectiveStatus(currentYear);
  }
});

const decodeTitle = (text) => decode_html_entities(text || "");

const onImageError = (event) => {
  if (event?.target && event.target.src !== defaultMusicCover) {
    event.target.src = defaultMusicCover;
  }
};

const creatorKey = (creator) => `${creator?.source_type || ""}:${creator?.external_id || ""}`;
const markAvatarFailed = (creator) => {
  const key = creatorKey(creator);
  if (key) failedAvatars.value = { ...failedAvatars.value, [key]: true };
};

const trackKey = (track) => String(track?.youtube_id || track?.deezer_id || track?.id || track?.title || "");
const isResolvingTrack = (track) => Boolean(resolvingTrackKey.value && resolvingTrackKey.value === trackKey(track));
const isPlayingPodcast = (show) => Boolean(playingPodcastKey.value && playingPodcastKey.value === getPodcastKey(show));

const isTrackPlaying = (track) => (
  isTrackCurrentlyPlaying(player, track)
  || (
    player.active_context === "music"
    && Boolean(
      track?.deezer_id
      && player.current_music?.deezer_id
      && String(track.deezer_id) === String(player.current_music.deezer_id),
    )
  )
);
const isEpisodePlaying = (ep) => isEpisodeCurrentlyPlaying(player, ep);

const podcastCategories = computed(() => discovery.home?.podcast_categories || []);
const musicMoods = computed(() => discovery.home?.music_moods || []);
const topPodcasts = computed(() => discovery.home?.top_podcasts || []);
const topMusic = computed(() => discovery.home?.top_music || []);
const personalizedShelves = computed(() => discovery.home?.personalized_shelves || []);
const inboxEpisodes = computed(() => (podcasts.inbox || []).slice(0, 14));

const resumeItems = computed(() => {
  const items = [];
  const seenEpisodes = new Set();
  const rawEpisodes = [
    ...(podcasts.in_progress || []),
    ...(discovery.home?.in_progress_episodes || []),
  ];

  for (const ep of rawEpisodes) {
    if (!ep?.id || seenEpisodes.has(String(ep.id))) continue;
    seenEpisodes.add(String(ep.id));
    const progress = podcasts.progressFor(ep.id);
    const pos = Number(progress?.position_seconds ?? ep.position_seconds ?? 0);
    const dur = Number(ep.duration_seconds || progress?.duration_seconds || 0);
    const pct = dur > 0 ? Math.min(100, Math.max(4, Math.round((pos / dur) * 100))) : 0;
    items.push({
      key: `ep:${ep.id}`,
      kind: "episode",
      kindLabel: "Episódio",
      title: decodeTitle(ep.title),
      subtitle: decodeTitle(ep.show_title || ep.author || "Podcast"),
      cover: ep.thumbnail_url || ep.show_artwork_url || defaultMusicCover,
      progressPct: pct,
      remainingText: formatRemainingMinutes(pos, dur),
      isPlaying: isEpisodePlaying(ep) && player.is_playing,
      payload: ep,
    });
  }

  if (player.current_music) {
    const music = player.current_music;
    items.push({
      key: `music:${music.youtube_id || music.local_id || music.id || "current"}`,
      kind: "music",
      kindLabel: "Música",
      title: decodeTitle(music.title),
      subtitle: decodeTitle(music.channel || player.current_playlist?.name || "Tocando recentemente"),
      cover: music.thumbnail || defaultMusicCover,
      isPlaying: player.active_context === "music" && player.is_playing,
      payload: music,
    });
  }

  if (player.current_playlist) {
    const pl = player.current_playlist;
    const matchedPlaylist = radio.playlists.find((entry) => entry.local_id === pl.local_id) || pl;
    items.push({
      key: `playlist:${matchedPlaylist.local_id || matchedPlaylist.id || matchedPlaylist.name}`,
      kind: "playlist",
      kindLabel: "Playlist",
      title: decodeTitle(matchedPlaylist.name || "Playlist atual"),
      subtitle: "Continuar playlist",
      cover: matchedPlaylist.cover || defaultMusicCover,
      isPlaying: player.active_context === "music"
        && player.is_playing
        && player.current_playlist?.local_id === matchedPlaylist.local_id,
      payload: matchedPlaylist,
    });
  }

  return items;
});

const hasAnyDiscoverContent = computed(() => (
  resumeItems.value.length > 0
  || podcastCategories.value.length > 0
  || musicMoods.value.length > 0
  || inboxEpisodes.value.length > 0
  || topPodcasts.value.length > 0
  || topMusic.value.length > 0
  || personalizedShelves.value.length > 0
));

async function refreshHome() {
  try {
    await discovery.loadHome({ force: true });
  } catch {
    app.showToast({ message: discovery.error || "Falha ao atualizar descoberta.", type: "error" });
  }
}

async function handleResumePlay(item) {
  if (item.kind === "episode") {
    await player.play_episode(item.payload);
    return;
  }
  if (item.kind === "music") {
    if (player.active_context === "music" && isTrackPlaying(item.payload)) {
      await player.toggle_play();
    } else {
      await player.play_track(item.payload, player.current_playlist);
    }
    return;
  }
  if (item.kind === "playlist") {
    const pl = item.payload;
    if (player.active_context === "music" && player.current_playlist?.local_id === pl.local_id && player.current_music) {
      await player.toggle_play();
      return;
    }
    const tracks = pl.local_id && pl.local_id !== "liked"
      ? await radioRepository.getLocalTracks(pl.local_id).catch(() => [])
      : [];
    if (tracks.length > 0) {
      await radio.refreshPlaylistSimilar(pl).catch(() => {});
      await player.play_playlist_context(pl, tracks);
    } else {
      emit("open-playlist", pl);
    }
  }
}

function handleResumeCardClick(item) {
  if (item.kind === "playlist") {
    emit("open-playlist", item.payload);
    return;
  }
  if (item.kind === "episode" && item.payload?.show_id) {
    openEpisodeShow(item.payload);
    return;
  }
  void handleResumePlay(item);
}

function isCategoryActive(cat) {
  const active = discovery.active_category;
  if (!active || !cat) return false;
  if (typeof active === "object") {
    return (active.id && active.id === cat.id) || (active.slug && active.slug === cat.slug);
  }
  return active === cat.id || active === cat.slug || active === cat.label;
}

async function selectPodcastCategory(cat) {
  if (isCategoryActive(cat)) {
    clearPodcastCategory();
    return;
  }
  try {
    await discovery.loadPodcastCategory(cat);
  } catch {
    app.showToast({ message: discovery.error || "Erro ao carregar categoria.", type: "error" });
  }
}

function clearPodcastCategory() {
  discovery.active_category = null;
  discovery.category_items = [];
}

function isMoodActive(mood) {
  return Boolean(discovery.active_mood?.slug && mood?.slug && discovery.active_mood.slug === mood.slug);
}

async function selectMood(mood) {
  if (isMoodActive(mood)) {
    clearMood();
    return;
  }
  try {
    await discovery.loadMoodTracks(mood);
  } catch {
    app.showToast({ message: discovery.error || "Erro ao carregar faixas do mood.", type: "error" });
  }
}

function clearMood() {
  discovery.active_mood = null;
  discovery.mood_tracks = [];
}

function isShowSubscribed(show) {
  return Boolean(findSubscribedShow(podcasts, show));
}

function canSubscribe(show) {
  return Boolean(resolveSubscribePayload(show));
}

function isSubscribing(show) {
  return Boolean(subscribingKeys.value[getPodcastKey(show)]);
}

function subscribeButtonTitle(show) {
  if (isShowSubscribed(show)) return "Abrir show na sua biblioteca";
  if (!canSubscribe(show)) return "Feed RSS indisponível para assinatura rápida";
  return "Seguir podcast com 1 clique";
}

async function handleSubscribePodcast(show) {
  const existing = findSubscribedShow(podcasts, show);
  if (existing) {
    openShowItem(show);
    return;
  }
  let payload = resolveSubscribePayload(show);
  if (!payload) {
    app.showToast({ message: "Feed RSS indisponível para este podcast.", type: "warning" });
    return;
  }

  const key = getPodcastKey(show);
  subscribingKeys.value = { ...subscribingKeys.value, [key]: true };
  try {
    if (payload.itunes_id && !show.feed_url) {
      const preview = await discovery.previewPodcast(show);
      const resolvedFeedUrl = preview?.show?.feed_url || preview?.feed_url;
      if (resolvedFeedUrl) {
        payload = { source_type: "rss", url_or_id: resolvedFeedUrl };
      }
    }
    const subscribed = await podcasts.subscribe(payload);
    app.showToast({
      message: `Você começou a seguir ${decodeTitle(subscribed?.title || show.title)}.`,
      type: "success",
    });
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Não foi possível seguir o podcast.",
      type: "error",
    });
  } finally {
    const next = { ...subscribingKeys.value };
    delete next[key];
    subscribingKeys.value = next;
  }
}

async function playPodcastQuick(show) {
  if (!show) return;
  const key = getPodcastKey(show);
  if (playingPodcastKey.value === key) return;
  playingPodcastKey.value = key;
  try {
    const existing = findSubscribedShow(podcasts, show);
    if (existing) {
      const started = await radioFlowApi.play_podcast(existing);
      if (!started) {
        app.showToast({ message: "Nenhum episódio disponível para este podcast.", type: "warning" });
      }
      return;
    }
    const preview = await discovery.previewPodcast(show);
    const episodes = preview?.episodes || [];
    if (!episodes.length) {
      app.showToast({ message: "Nenhum episódio encontrado para este podcast.", type: "warning" });
      return;
    }
    await player.play_episode(episodes[0], { queue: episodes.slice(1, 15) });
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Não foi possível reproduzir este podcast.",
      type: "error",
    });
  } finally {
    if (playingPodcastKey.value === key) {
      playingPodcastKey.value = null;
    }
  }
}

function openShowItem(show) {
  const existing = findSubscribedShow(podcasts, show);
  if (existing) {
    emit("open-show", { ...show, ...existing, show_id: existing.show_id ?? existing.id });
  } else {
    emit("open-show", show);
  }
}

function openEpisodeShow(ep) {
  const existing = findSubscribedShow(podcasts, {
    show_id: ep.show_id,
    title: ep.show_title,
    author: ep.show_author || ep.author,
  });
  if (existing) {
    emit("open-show", existing);
  } else if (ep.show_id) {
    emit("open-show", {
      id: ep.show_id,
      show_id: ep.show_id,
      title: ep.show_title,
      artwork_url: ep.show_artwork_url,
      author: ep.show_author || ep.author,
    });
  }
}

function openShowCreator(show) {
  const creator = toCreatorPayloadFromShow(show);
  if (creator) emit("open-creator", creator);
}

function openTrackCreator(track) {
  const creator = toCreatorPayloadFromTrack(track);
  if (creator) emit("open-creator", creator);
}

async function playTrack(track) {
  if (!canPlayTrack(track)) return;
  const key = trackKey(track);
  const needsResolve = !track.youtube_id && track.source !== "upload" && !track.local_id;
  if (needsResolve) {
    resolvingTrackKey.value = key;
  }
  try {
    await player.play_track(track, null);
  } finally {
    if (resolvingTrackKey.value === key) {
      resolvingTrackKey.value = null;
    }
  }
}

async function startRadio(track) {
  if (!canStartRadio(track)) return;
  const key = trackKey(track);
  startingRadioKey.value = key;
  try {
    const queue = await player.start_music_radio(track);
    if (!queue?.length) {
      app.showToast({ message: "Não foi possível montar rádio para esta faixa.", type: "warning" });
    }
  } finally {
    if (startingRadioKey.value === key) startingRadioKey.value = null;
  }
}

function queueTrack(track) {
  if (!canPlayTrack(track)) return;
  player.add_to_queue(track);
  app.showToast({ message: `"${decodeTitle(track.title)}" adicionada à fila.`, type: "success" });
}

async function playEpisode(ep) {
  const normalized = normalizeDiscoveredEpisode(ep);
  if (!normalized) return;
  await player.play_episode(normalized);
}

function queueEpisode(ep) {
  const normalized = normalizeDiscoveredEpisode(ep);
  if (!normalized?.id) return;
  player.add_to_podcast_queue(normalized);
  app.showToast({ message: `"${decodeTitle(ep.title)}" adicionado à fila.`, type: "success" });
}

function isCreatorFollowed(creator) {
  return podcasts.isFollowingCreator(creator?.source_type, creator?.external_id);
}

function isFollowingAction(creator) {
  return Boolean(followingKeys.value[`${creator?.source_type}:${creator?.external_id}`]);
}

async function toggleFollowCreator(creator) {
  if (!creator?.source_type || !creator?.external_id) return;
  const key = `${creator.source_type}:${creator.external_id}`;
  followingKeys.value = { ...followingKeys.value, [key]: true };
  try {
    const existing = findFollowedCreatorRecord(podcasts, creator);
    if (existing?.id) {
      await podcasts.unfollowCreator(existing.id);
      app.showToast({ message: `Você deixou de seguir ${decodeTitle(creator.name)}.`, type: "info" });
    } else {
      await podcasts.followCreator({
        source_type: creator.source_type,
        external_id: String(creator.external_id),
        name: creator.name || String(creator.external_id),
        avatar_url: toSafeHttpUrl(creator.avatar_url),
        external_url: toSafeHttpUrl(creator.external_url),
      });
      app.showToast({ message: `Seguindo ${decodeTitle(creator.name)}.`, type: "success" });
    }
  } catch (error) {
    app.showToast({
      message: error?.response?.data?.message || error?.message || "Erro ao atualizar criador.",
      type: "error",
    });
  } finally {
    const next = { ...followingKeys.value };
    delete next[key];
    followingKeys.value = next;
  }
}
</script>

<style scoped>
.discover-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  padding: 0;
  color: var(--text-primary);
  container-type: inline-size;
}

.discover-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-5);
  flex-wrap: wrap;
}

.discover-title-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.discover-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--blue);
}

.discover-title {
  margin: 0;
  font-size: clamp(1.35rem, 1.1rem + 1vw, 1.85rem);
  font-weight: 700;
  color: var(--text-primary);
}

.discover-subtitle {
  margin: 0;
  font-size: 0.92rem;
  color: var(--text-muted);
}

.discover-retro-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 16px 20px;
  border-radius: 20px;
  background: linear-gradient(135deg, rgba(124, 58, 237, 0.2), rgba(53, 90, 253, 0.16));
  border: 1px solid rgba(167, 139, 250, 0.3);
}

.discover-retro-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.discover-retro-copy strong {
  font-size: 1rem;
  color: var(--text-primary);
}

.discover-retro-copy > span:last-child {
  font-size: 0.85rem;
  color: var(--text-muted);
}

.discover-retro-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #c4b5fd;
}

.discover-retro-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 6px;
}

.discover-retro-progress-track {
  flex: 1 1 auto;
  min-width: 160px;
  max-width: 320px;
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.14);
}

.discover-retro-progress-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #8b5cf6 0%, #38bdf8 60%, #f0abfc 100%);
  transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.discover-retro-progress strong {
  font-size: 0.8rem;
  color: #a5f3fc;
  font-variant-numeric: tabular-nums;
}

.discover-header-actions {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.action-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  padding: 9px var(--space-5);
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  font-size: 0.86rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform var(--transition-fast), background var(--transition-fast), border-color var(--transition-fast), opacity var(--transition-fast);
}

.action-pill.sm {
  padding: 6px var(--space-4);
  font-size: 0.8rem;
  gap: 6px;
}

.action-pill:active:not(:disabled) {
  transform: scale(0.97);
}

.action-pill:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.action-pill.primary {
  background: var(--blue);
  color: #ffffff;
}

.action-pill.primary:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.action-pill.secondary {
  background: var(--surface-2);
  color: var(--text-primary);
  border-color: var(--glass-border);
}

.action-pill.secondary:hover:not(:disabled) {
  background: var(--surface-3);
}

.action-pill.ghost {
  background: var(--surface-1);
  color: var(--text-secondary);
  border-color: var(--glass-border);
}

.action-pill.ghost:hover:not(:disabled) {
  background: var(--surface-2);
  color: var(--text-primary);
}

.discover-sections {
  display: flex;
  flex-direction: column;
  gap: var(--space-7);
}

.shelf-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
}

.section-head.wrap {
  flex-wrap: wrap;
}

.section-title-group {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.section-title-group h3 {
  margin: 0;
  font-size: 1.12rem;
  font-weight: 700;
  color: var(--text-primary);
}

.section-title-group p {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: var(--text-muted);
}

.section-icon {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.95rem;
  flex-shrink: 0;
  background: var(--surface-2);
  color: var(--deep-blue);
}

.section-icon.accent-blue {
  background: rgba(53, 90, 253, 0.14);
  color: var(--blue);
}

.section-icon.accent-ai {
  background: rgba(124, 58, 237, 0.14);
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

.explore-tabs {
  width: auto;
  max-width: 100%;
}

.explore-tab-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.chips-scroll,
.horizontal-scroll {
  display: flex;
  gap: var(--space-3);
  overflow-x: auto;
  padding-bottom: var(--space-2);
  scroll-snap-type: x proximity;
  scrollbar-width: thin;
  scrollbar-color: var(--surface-3) transparent;
}

.chips-scroll::-webkit-scrollbar,
.horizontal-scroll::-webkit-scrollbar {
  height: 5px;
}

.chips-scroll::-webkit-scrollbar-track,
.horizontal-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.chips-scroll::-webkit-scrollbar-thumb,
.horizontal-scroll::-webkit-scrollbar-thumb {
  background: var(--surface-3);
  border-radius: var(--radius-pill);
}

.chips-scroll::-webkit-scrollbar-thumb:hover,
.horizontal-scroll::-webkit-scrollbar-thumb:hover {
  background: var(--text-muted);
}

.chip-btn {
  flex-shrink: 0;
  padding: 8px var(--space-5);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast), transform var(--transition-fast);
}

.chip-btn:hover {
  background: var(--surface-2);
  color: var(--text-primary);
  transform: translateY(-1px);
}

.chip-btn:active {
  transform: scale(0.97);
}

.chip-btn.active {
  background: var(--deep-blue);
  color: var(--surface-0);
  border-color: transparent;
}

.expanded-panel {
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.expanded-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.expanded-panel-head h4 {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: var(--space-3);
  font-size: 0.98rem;
  color: var(--text-primary);
}

.icon-close-btn {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.icon-close-btn:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.icon-close-btn:active {
  transform: scale(0.97);
}

/* Resume cards */
.resume-card {
  flex: 0 0 296px;
  width: 296px;
  max-width: 296px;
  overflow: hidden;
  scroll-snap-align: start;
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  cursor: pointer;
  background: var(--surface-1);
  transition: transform var(--transition-fast), background var(--transition-fast);
}

.resume-card:hover {
  background: var(--surface-2);
}

.resume-card:active {
  transform: scale(0.97);
}

.resume-card.playing {
  background: var(--surface-3);
}

.resume-card.playing .resume-title {
  color: var(--color-info);
}

.resume-cover {
  width: 58px;
  height: 58px;
  border-radius: var(--radius-sm);
  object-fit: cover;
  flex-shrink: 0;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
}

.resume-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.resume-kind {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--blue);
}

.resume-title {
  font-size: 0.9rem;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.resume-subtitle {
  font-size: 0.79rem;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.resume-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 2px;
}

.resume-progress-track {
  height: 4px;
  width: 100%;
  border-radius: var(--radius-pill);
  background: var(--surface-3);
  overflow: hidden;
}

.resume-progress-fill {
  height: 100%;
  border-radius: var(--radius-pill);
  background: var(--blue);
}

.resume-remaining {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.play-fab {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--blue);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: transform var(--transition-fast), filter var(--transition-fast), background var(--transition-fast);
}

.play-fab:hover {
  transform: scale(1.06);
  filter: brightness(1.08);
}

.play-fab:active {
  transform: scale(0.97);
}

.play-fab.active {
  background: var(--ai-accent);
}

/* Podcast, Music & Creator Shelf Cards */
.podcast-card,
.music-shelf-card,
.creator-shelf-card {
  flex: 0 0 182px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: transparent;
  cursor: pointer;
  transition: transform var(--transition-fast), background var(--transition-fast);
}

.podcast-card:hover,
.music-shelf-card:hover,
.creator-shelf-card:hover {
  background: var(--surface-2);
}

.podcast-card:active,
.music-shelf-card:active,
.creator-shelf-card:active {
  transform: scale(0.97);
}

.music-shelf-card.playing {
  background: var(--surface-3);
}

.music-shelf-card.playing .card-title {
  color: var(--color-info);
}

.podcast-cover-wrap,
.music-cover-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
}

.podcast-cover,
.music-shelf-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.rank-badge {
  position: absolute;
  top: var(--space-3);
  left: var(--space-3);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  font-size: 0.72rem;
  font-weight: 700;
}

.category-badge {
  position: absolute;
  bottom: var(--space-3);
  left: var(--space-3);
  max-width: calc(100% - 56px);
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: rgba(15, 23, 42, 0.76);
  color: #ffffff;
  font-size: 0.7rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cover-play-btn {
  position: absolute;
  right: var(--space-3);
  bottom: var(--space-3);
  width: 38px;
  height: 38px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--blue);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: var(--shadow-elevated);
  opacity: 0;
  transform: translateY(6px);
  transition:
    opacity var(--transition-spring),
    transform var(--transition-spring),
    filter var(--transition-fast);
}

.podcast-card:hover .cover-play-btn,
.podcast-card:focus-within .cover-play-btn,
.music-shelf-card:hover .cover-play-btn,
.music-shelf-card:focus-within .cover-play-btn,
.cover-play-btn.is-visible {
  opacity: 1;
  transform: translateY(0);
}

.cover-play-btn:hover:not(:disabled) {
  transform: scale(1.08);
  filter: brightness(1.08);
}

.cover-play-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.cover-play-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.podcast-card-body,
.music-shelf-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}

.card-title {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.3;
}

.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-author-link {
  border: none;
  background: transparent;
  padding: 0;
  text-align: left;
  color: var(--text-muted);
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  transition: color var(--transition-fast);
}

.card-author-link:hover {
  color: var(--blue);
  text-decoration: underline;
}

.podcast-card-footer {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-top: auto;
}

.subscribe-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px var(--space-3);
  border-radius: var(--radius-pill);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast), transform var(--transition-fast);
}

.subscribe-btn.full {
  width: 100%;
  flex: 0 0 auto;
}

.subscribe-btn:hover:not(:disabled) {
  background: var(--blue);
  color: #ffffff;
  border-color: var(--blue);
}

.subscribe-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.subscribe-btn.subscribed {
  background: var(--green-high);
  color: var(--green);
  border-color: rgba(134, 205, 130, 0.35);
}

.subscribe-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.open-btn {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--surface-2);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
}

.open-btn:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.open-btn:active {
  transform: scale(0.97);
}

/* Inbox Episodes */
.episode-shelf-card {
  flex: 0 0 280px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: transparent;
  border-bottom: 1px solid var(--glass-border);
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.episode-shelf-card:hover {
  background: var(--surface-2);
}

.episode-shelf-card:active {
  transform: scale(0.97);
}

.episode-shelf-card.playing {
  background: var(--surface-3);
}

.episode-shelf-card.playing .card-title {
  color: var(--color-info);
}

.episode-shelf-top {
  display: flex;
  gap: var(--space-3);
  min-width: 0;
}

.episode-shelf-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.episode-shelf-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.episode-date-line {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.episode-shelf-actions {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.secondary-row-btn {
  opacity: 0.45;
  transition: opacity var(--transition-fast), background var(--transition-fast), transform var(--transition-fast);
}

.episode-shelf-card:hover .secondary-row-btn,
.episode-shelf-card:focus-within .secondary-row-btn {
  opacity: 1;
}

/* Flat Music Rows */
.tracks-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px var(--space-4);
}

.track-item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-3);
  border-radius: var(--radius-sm);
  border-bottom: 1px solid var(--glass-border);
  background: transparent;
  min-width: 0;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.track-item:hover {
  background: var(--surface-2);
}

.track-item:active {
  transform: scale(0.97);
}

.track-item.playing {
  background: var(--surface-3);
}

.track-item.playing .track-title {
  color: var(--color-info);
}

.track-rank {
  width: 22px;
  text-align: center;
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--text-muted);
  flex-shrink: 0;
}

.track-rank.active {
  color: var(--color-info);
}

.thumb-wrap {
  position: relative;
  width: 46px;
  height: 46px;
  border-radius: var(--radius-xs);
  overflow: hidden;
  flex-shrink: 0;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
}

.thumb-wrap.lg {
  width: 58px;
  height: 58px;
  border-radius: var(--radius-sm);
}

.track-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: filter var(--transition-fast);
}

.thumb-play-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.52);
  color: #ffffff;
  font-size: 0.85rem;
  opacity: 0;
  transition: opacity var(--transition-fast);
  pointer-events: none;
}

.thumb-play-overlay svg {
  transform: scale(0.8);
  transition: transform var(--transition-fast);
}

.track-item:hover .thumb-play-overlay,
.episode-shelf-card:hover .thumb-play-overlay,
.thumb-play-overlay.visible {
  opacity: 1;
}

.track-item:hover .thumb-play-overlay svg,
.episode-shelf-card:hover .thumb-play-overlay svg,
.thumb-play-overlay.visible svg {
  transform: scale(1);
}

.track-item:hover .track-thumb,
.episode-shelf-card:hover .episode-shelf-cover {
  filter: brightness(0.75);
}

.track-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.track-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.track-title {
  font-size: 0.88rem;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.equalizer-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
  flex-shrink: 0;
}

.equalizer-bars span {
  width: 2.5px;
  height: 100%;
  background: var(--color-info);
  border-radius: 1px;
  animation: eqBounce 0.72s ease-in-out infinite alternate;
}

.equalizer-bars span:nth-child(2) {
  animation-delay: 0.2s;
}

.equalizer-bars span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes eqBounce {
  0% { height: 25%; }
  100% { height: 100%; }
}

.track-sub {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.track-duration {
  font-size: 0.78rem;
  color: var(--text-muted);
  flex-shrink: 0;
}

.track-actions,
.music-shelf-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.secondary-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  opacity: 0.45;
  transition: opacity var(--transition-fast);
}

.track-item:hover .secondary-actions,
.track-item:focus-within .secondary-actions,
.music-shelf-card:hover .secondary-actions,
.music-shelf-card:focus-within .secondary-actions {
  opacity: 1;
}

.music-shelf-actions {
  justify-content: space-between;
  padding-top: var(--space-1);
}

.icon-action {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-full);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.78rem;
  cursor: pointer;
  transition: transform var(--transition-fast), background var(--transition-fast), color var(--transition-fast);
}

.icon-action:hover:not(:disabled) {
  transform: scale(1.06);
  background: var(--surface-3);
  color: var(--text-primary);
}

.icon-action:active:not(:disabled) {
  transform: scale(0.97);
}

.icon-action.primary {
  background: var(--blue);
  color: #ffffff;
  border-color: transparent;
}

.icon-action.radio-btn:hover:not(:disabled) {
  background: rgba(124, 58, 237, 0.18);
  color: var(--ai-accent);
  border-color: var(--ai-accent);
}

.icon-action:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Creators shelf */
.creator-shelf-card {
  align-items: center;
  text-align: center;
}

.creator-avatar-wrap {
  width: 96px;
  height: 96px;
  border-radius: var(--radius-full);
  overflow: hidden;
  background: var(--surface-3);
  box-shadow: var(--shadow-xs);
  display: flex;
  align-items: center;
  justify-content: center;
}

.creator-avatar {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.creator-avatar-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.7rem;
  font-weight: 700;
  color: #ffffff;
  background: var(--deep-blue-gradient);
}

.creator-type-pill {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.74rem;
  font-weight: 600;
}

.text-center {
  text-align: center;
}

/* States & Skeletons */
.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-4);
  padding: var(--space-9) var(--space-6);
  border-radius: var(--radius-md);
  background: var(--surface-1);
}

.state-card h3 {
  margin: 0;
  font-size: 1.1rem;
}

.state-card p {
  margin: 0;
  color: var(--text-muted);
  max-width: 440px;
}

.state-icon {
  width: 56px;
  height: 56px;
  border-radius: var(--radius-full);
  background: var(--surface-2);
  color: var(--blue);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.4rem;
}

.state-actions {
  display: flex;
  gap: var(--space-3);
  flex-wrap: wrap;
  justify-content: center;
}

.empty-inline {
  padding: var(--space-5);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  color: var(--text-muted);
  font-size: 0.88rem;
}

.discover-skeleton,
.sk-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.sk-chips-row {
  display: flex;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.sk-cards-row,
.podcast-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: var(--space-4);
}

.sk-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--surface-1);
}

.sk-list-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}

.sk-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
}

.sk-row-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

@media (hover: none) {
  .secondary-actions,
  .secondary-row-btn {
    opacity: 1;
  }

  .cover-play-btn {
    opacity: 1;
    transform: translateY(0);
  }
}

@container (max-width: 760px) {
  .tracks-two-col,
  .sk-list-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 760px) {
  .tracks-two-col,
  .sk-list-grid {
    grid-template-columns: 1fr;
  }
}
</style>
