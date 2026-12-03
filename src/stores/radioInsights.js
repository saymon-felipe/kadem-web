import { defineStore } from 'pinia';
import { useAuthStore } from './auth';
import { useUtilsStore } from './utils';
import { api } from '../plugins/api';
import { syncService } from '../services/syncService';
import { radioInsightsRepository as repository } from '../services/localData/radioInsightsRepository';
import { getRadioRetrospectivePeriod } from '../utils/radioInsightsDates';

let nextRequestId = 0;
let activeRetrospectivePoll = null;

function adjustGenreTotals(genresList, tracks, youtubeId, prevGenre, nextGenre) {
  const trackRow = tracks.find(item => item.youtube_id === youtubeId);
  const baseGenres = Array.isArray(genresList) ? genresList.map(g => ({ ...g })) : [];
  if (!trackRow) return baseGenres;

  const plays = Number(trackRow.play_count) || 0;
  const listened = Number(trackRow.listened_ms) || 0;
  const prevKey = typeof prevGenre === 'string' ? prevGenre.trim().toLowerCase() : '';
  const nextTrimmed = typeof nextGenre === 'string' ? nextGenre.trim() : '';
  const nextKey = nextTrimmed.toLowerCase();

  if (prevKey === nextKey) return baseGenres;

  if (prevKey && (plays > 0 || listened > 0)) {
    const existingPrev = baseGenres.find(item => item.genre?.toLowerCase() === prevKey);
    if (existingPrev) {
      existingPrev.play_count = Math.max(0, (Number(existingPrev.play_count) || 0) - plays);
      existingPrev.listened_ms = Math.max(0, (Number(existingPrev.listened_ms) || 0) - listened);
    }
  }

  if (nextKey && (plays > 0 || listened > 0)) {
    const existingNext = baseGenres.find(item => item.genre?.toLowerCase() === nextKey);
    if (existingNext) {
      existingNext.play_count = (Number(existingNext.play_count) || 0) + plays;
      existingNext.listened_ms = (Number(existingNext.listened_ms) || 0) + listened;
    } else {
      baseGenres.push({ genre: nextTrimmed, play_count: plays, listened_ms: listened });
    }
  }

  return baseGenres
    .filter(item => item.genre && ((Number(item.listened_ms) || 0) > 0 || (Number(item.play_count) || 0) > 0))
    .sort((a, b) => ((Number(b.listened_ms) || 0) - (Number(a.listened_ms) || 0))
      || ((Number(b.play_count) || 0) - (Number(a.play_count) || 0))
      || a.genre.toLowerCase().localeCompare(b.genre.toLowerCase()));
}

function applyOptimisticGenre(statistics, youtubeId, prevGenre, nextGenre) {
  if (!statistics) return statistics;
  const tracks = Array.isArray(statistics.tracks)
    ? statistics.tracks.map(item => (item.youtube_id === youtubeId ? { ...item, genre: nextGenre } : item))
    : [];
  const genres = adjustGenreTotals(statistics.genres, tracks, youtubeId, prevGenre, nextGenre);
  return { ...statistics, tracks, genres };
}

function applyPendingGenres(statistics, genreMap) {
  if (!statistics || !genreMap) return statistics;
  const pending = Object.values(genreMap).filter(row => row?.pending_sync && row.youtube_id);
  if (!pending.length) return statistics;
  let updated = statistics;
  for (const row of pending) {
    const trackInStats = updated.tracks?.find(item => item.youtube_id === row.youtube_id);
    if (!trackInStats) continue;
    const prev = trackInStats.genre || null;
    const next = row.genre || null;
    if ((prev || '').toLowerCase() === (next || '').toLowerCase() && prev === next) continue;
    updated = applyOptimisticGenre(updated, row.youtube_id, prev, next);
  }
  return updated;
}

export const useRadioInsightsStore = defineStore('radioInsights', {
  state: () => ({
    reactions: {},
    genres: {},
    statistics: null,
    loading: false,
    error: '',
    owner_id: null,
    request_id: 0,
    retrospective: null,
    retrospectiveLoading: false,
    retrospectiveGenerating: false,
    retrospectiveError: '',
  }),
  getters: {
    reactionFor: (state) => (track) => state.owner_id === useAuthStore().user?.id ? state.reactions[track?.youtube_id]?.reaction || 0 : 0,
  },
  actions: {
    async loadLocal() {
      const user_id = useAuthStore().user?.id;
      if (!user_id) return;
      if (this.owner_id !== user_id) this.$reset();
      this.owner_id = user_id;
      const [items, genres] = await Promise.all([repository.getReactions(user_id), repository.getGenres(user_id)]);
      if (useAuthStore().user?.id === user_id) {
        this.reactions = Object.fromEntries(items.map(item => [item.youtube_id, item]));
        this.genres = Object.fromEntries(genres.map(item => [item.youtube_id, item]));
      }
    },
    async setReaction(track, reaction) {
      const user_id = useAuthStore().user?.id;
      if (!user_id || !track?.youtube_id || ![-1, 0, 1].includes(reaction)) return;
      try {
        const row = await repository.setReaction(user_id, track, reaction);
        if (useAuthStore().user?.id !== user_id) return;
        this.owner_id = user_id;
        this.reactions[track.youtube_id] = row;
        this.error = '';
        void syncService.processSyncQueue();
      } catch (error) { this.error = 'Não foi possível salvar sua avaliação neste dispositivo.'; console.error(error); }
    },
    toggleReaction(track, reaction) {
      return this.setReaction(track, this.reactionFor(track) === reaction ? 0 : reaction);
    },
    async setGenre(track, genre) {
      const user_id = useAuthStore().user?.id;
      const value = typeof genre === 'string' ? genre.trim() : genre;
      if (!user_id || !track?.youtube_id || (value !== null && (typeof value !== 'string' || !value.length || value.length > 80))) return false;
      const previousGenre = this.owner_id === user_id && this.genres[track.youtube_id]
        ? this.genres[track.youtube_id].genre
        : (track.genre ?? null);
      try {
        const row = await repository.setGenre(user_id, track, value);
        if (useAuthStore().user?.id !== user_id) return false;
        this.owner_id = user_id;
        this.genres[track.youtube_id] = row;
        if (this.statistics) {
          this.statistics = applyOptimisticGenre(this.statistics, track.youtube_id, previousGenre, value);
        }
        this.error = '';
        void syncService.processSyncQueue();
        return true;
      } catch (error) {
        this.error = 'Não foi possível salvar o gênero neste dispositivo.';
        console.error(error);
        return false;
      }
    },
    async pullGenres(user_id) {
      for (let offset = 0; ; offset += 500) {
        const { data } = await api.get('/radio/insights/genres', { params: { offset, limit: 500 } });
        if (useAuthStore().user?.id !== user_id) return;
        await repository.mergeGenres(user_id, data);
        if (data.length < 500) break;
      }
      await this.loadLocal();
    },
    async pullReactions() {
      await this.loadLocal();
      const user_id = useAuthStore().user?.id;
      if (!user_id || !useUtilsStore().connection.connected) return;
      for (let offset = 0; ; offset += 500) {
        const { data } = await api.get('/radio/insights/reactions', { params: { offset, limit: 500 } });
        if (useAuthStore().user?.id !== user_id) return;
        await repository.mergeReactions(user_id, data);
        if (data.length < 500) break;
      }
      await this.loadLocal();
    },
    async refresh(year = new Date().getFullYear(), { start_date, end_date, slot } = {}) {
      const user_id = useAuthStore().user?.id;
      if (!user_id) return;
      if (this.owner_id !== user_id) this.$reset();
      this.owner_id = user_id;
      const request_id = ++nextRequestId;
      this.request_id = request_id;
      const current = () => useAuthStore().user?.id === user_id && this.owner_id === user_id && this.request_id === request_id;
      const ranged = Boolean(start_date && end_date && ['7', '30'].includes(slot));
      this.statistics = null;
      this.error = '';
      this.loading = false;
      await this.loadLocal();
      const cached = ranged ? await repository.getRangeStatistics(user_id, slot, start_date, end_date) : await repository.getStatistics(user_id, year);
      if (!current()) return;
      this.statistics = cached ? applyPendingGenres(cached, this.genres) : null;
      if (!useUtilsStore().connection.connected) return;
      this.loading = true;
      try {
        await syncService.processSyncQueue();
        await this.pullReactions();
        await this.pullGenres(user_id);
        if (!current()) return;
        const params = ranged ? { year, start_date, end_date } : { year };
        const { data } = await api.get('/radio/insights/statistics', { params });
        if (!current()) return;
        if (ranged && (data?.start_date !== start_date || data?.end_date !== end_date)) throw new Error('Período retornado inválido.');
        const saved = ranged ? await repository.saveRangeStatistics(user_id, slot, data) : await repository.saveStatistics(user_id, data);
        if (current()) this.statistics = applyPendingGenres(saved, this.genres);
      } catch (error) {
        if (useAuthStore().user?.id === user_id && this.request_id === request_id) this.error = 'Não foi possível atualizar agora. Suas avaliações salvas continuam disponíveis.';
        console.warn('[Radio Flow] Atualização das estatísticas:', error);
      } finally { if (current()) this.loading = false; }
    },
    async loadRetrospective(year) {
      const user_id = useAuthStore().user?.id;
      if (!user_id) return { statistics: null, error: 'Sessão indisponível.' };
      const { start_date, end_date } = getRadioRetrospectivePeriod(year);
      const slot = 'retrospective';
      await this.loadLocal();
      if (useAuthStore().user?.id !== user_id) return { statistics: null, error: 'Sessão alterada.' };
      const cached = await repository.getRangeStatistics(user_id, slot, start_date, end_date)
        || await repository.getStatistics(user_id, year)
        || null;
      let statistics = cached ? applyPendingGenres(cached, this.genres) : null;
      if (useAuthStore().user?.id !== user_id) return { statistics: null, error: 'Sessão alterada.' };
      if (!useUtilsStore().connection.connected) return { statistics, error: '' };
      try {
        await syncService.processSyncQueue();
        await this.pullGenres(user_id);
        if (useAuthStore().user?.id !== user_id) return { statistics: null, error: 'Sessão alterada.' };
        const { data } = await api.get('/radio/insights/statistics', { params: { year, start_date, end_date } });
        if (useAuthStore().user?.id !== user_id) return { statistics: null, error: 'Sessão alterada.' };
        if (data?.start_date !== start_date || data?.end_date !== end_date) throw new Error('Período retornado inválido.');
        const saved = await repository.saveRangeStatistics(user_id, slot, data);
        const annualPayload = { ...data };
        delete annualPayload.start_date;
        delete annualPayload.end_date;
        const savedAnnual = await repository.saveStatistics(user_id, annualPayload);
        statistics = applyPendingGenres(saved, this.genres);
        if (this.owner_id === user_id && this.statistics && !this.statistics.start_date && this.statistics.year === year) {
          this.statistics = applyPendingGenres(savedAnnual, this.genres);
        }
        return { statistics, error: '' };
      } catch (error) {
        console.warn('[Radio Flow] Retrospectiva:', error);
        return { statistics, error: 'Não foi possível atualizar a retrospectiva.' };
      }
    },
    async fetchRetrospectiveStatus(year = new Date().getFullYear()) {
      const user_id = useAuthStore().user?.id;
      if (!user_id) return null;
      if (this.owner_id !== user_id) this.$reset();
      this.owner_id = user_id;
      this.retrospectiveLoading = true;
      this.retrospectiveError = '';
      try {
        const { data } = await api.get('/radio/insights/retrospective', { params: { year } });
        if (useAuthStore().user?.id !== user_id) return null;
        this.retrospective = data;
        if (data?.status === 'generating') {
          void this.pollRetrospectiveStatus(year);
        }
        return data;
      } catch (error) {
        if (useAuthStore().user?.id === user_id) {
          this.retrospectiveError = error?.response?.data?.message || 'Não foi possível consultar a retrospectiva.';
        }
        return null;
      } finally {
        if (useAuthStore().user?.id === user_id) this.retrospectiveLoading = false;
      }
    },
    async pollRetrospectiveStatus(year = new Date().getFullYear()) {
      if (activeRetrospectivePoll) return activeRetrospectivePoll;
      const user_id = useAuthStore().user?.id;
      if (!user_id) return null;

      this.retrospectiveGenerating = true;
      activeRetrospectivePoll = (async () => {
        try {
          // A gravação do vídeo pela interface real leva alguns minutos; o servidor só considera
          // a geração travada após 15 min (STALE_GENERATING_BROWSER_MS), então o polling acompanha esse prazo.
          const deadline = Date.now() + 15 * 60 * 1000;
          while (Date.now() < deadline) {
            await new Promise(resolve => window.setTimeout(resolve, 2000));
            if (useAuthStore().user?.id !== user_id) return null;
            const polled = await api.get('/radio/insights/retrospective', { params: { year } });
            if (useAuthStore().user?.id !== user_id) return null;
            this.retrospective = polled.data;
            if (polled.data?.status === 'ready' || polled.data?.status === 'failed') {
              return polled.data;
            }
          }
          this.retrospectiveError = 'A geração está demorando mais que o normal. Tente novamente em instantes.';
          return this.retrospective;
        } finally {
          activeRetrospectivePoll = null;
          if (useAuthStore().user?.id === user_id) this.retrospectiveGenerating = false;
        }
      })();

      return activeRetrospectivePoll;
    },
    async generateRetrospective(year = new Date().getFullYear()) {
      const user_id = useAuthStore().user?.id;
      if (!user_id) return null;
      if (this.owner_id !== user_id) this.$reset();
      this.owner_id = user_id;
      this.retrospectiveGenerating = true;
      this.retrospectiveError = '';
      try {
        const { data } = await api.post('/radio/insights/retrospective/generate', { year });
        if (useAuthStore().user?.id !== user_id) return null;
        this.retrospective = data;
        if (data?.status === 'ready' || data?.status === 'failed') {
          this.retrospectiveGenerating = false;
          return data;
        }
        return await this.pollRetrospectiveStatus(year);
      } catch (error) {
        if (useAuthStore().user?.id === user_id) {
          this.retrospectiveError = error?.response?.data?.message || 'Não foi possível criar sua retrospectiva.';
          this.retrospectiveGenerating = false;
        }
        return null;
      }
    },
    async fetchRetrospectiveVideoBlob(year = new Date().getFullYear()) {
      // `t` evita que o navegador devolva um MP4 antigo do cache depois de regerar a retrospectiva
      const { data } = await api.get('/radio/insights/retrospective/video', {
        params: { year, t: Date.now() },
        responseType: 'blob',
      });
      return data;
    },
    async fetchRetrospectiveClipBlob(year = new Date().getFullYear()) {
      const { data } = await api.get('/radio/insights/retrospective/clip', {
        params: { year, t: Date.now() },
        responseType: 'blob',
      });
      return data;
    },
  },
});
