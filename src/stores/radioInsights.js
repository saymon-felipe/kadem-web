import { defineStore } from 'pinia';
import { useAuthStore } from './auth';
import { useUtilsStore } from './utils';
import { api } from '../plugins/api';
import { syncService } from '../services/syncService';
import { radioInsightsRepository as repository } from '../services/localData/radioInsightsRepository';
import { getRadioRetrospectivePeriod } from '../utils/radioInsightsDates';

let nextRequestId = 0;

export const useRadioInsightsStore = defineStore('radioInsights', {
  state: () => ({ reactions: {}, genres: {}, statistics: null, loading: false, error: '', owner_id: null, request_id: 0 }),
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
      try {
        const row = await repository.setGenre(user_id, track, value);
        if (useAuthStore().user?.id !== user_id) return false;
        this.owner_id = user_id;
        this.genres[track.youtube_id] = row;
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
      this.statistics = cached || null;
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
        if (current()) this.statistics = saved;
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
      let statistics = await repository.getRangeStatistics(user_id, slot, start_date, end_date) || null;
      if (useAuthStore().user?.id !== user_id) return { statistics: null, error: 'Sessão alterada.' };
      if (!useUtilsStore().connection.connected) return { statistics, error: '' };
      try {
        await syncService.processSyncQueue();
        if (useAuthStore().user?.id !== user_id) return { statistics: null, error: 'Sessão alterada.' };
        const { data } = await api.get('/radio/insights/statistics', { params: { year, start_date, end_date } });
        if (useAuthStore().user?.id !== user_id) return { statistics: null, error: 'Sessão alterada.' };
        if (data?.start_date !== start_date || data?.end_date !== end_date) throw new Error('Período retornado inválido.');
        statistics = await repository.saveRangeStatistics(user_id, slot, data);
        return { statistics, error: '' };
      } catch (error) {
        console.warn('[Radio Flow] Retrospectiva:', error);
        return { statistics, error: 'Não foi possível atualizar a retrospectiva.' };
      }
    },
  },
});
