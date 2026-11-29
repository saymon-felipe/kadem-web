<template>
  <BaseModal
    :model-value="show"
    title="Adicionar Podcast"
    size="md"
    @update:model-value="onModelUpdate"
    @close="handleClose"
  >
    <div class="add-podcast-modal">
      <div class="modal-tabs" role="tablist" aria-label="Modo de adição">
        <button
          type="button"
          role="tab"
          class="modal-tab-btn"
          :class="{ active: activeTab === 'link' }"
          :aria-selected="activeTab === 'link'"
          @click="activeTab = 'link'"
        >
          <font-awesome-icon icon="rss" />
          <span>Colar Link (RSS / YouTube)</span>
        </button>
        <button
          type="button"
          role="tab"
          class="modal-tab-btn"
          :class="{ active: activeTab === 'search' }"
          :aria-selected="activeTab === 'search'"
          @click="activeTab = 'search'"
        >
          <font-awesome-icon icon="magnifying-glass" />
          <span>Buscar no Diretório</span>
        </button>
      </div>

      <!-- Aba 1: Colar Link -->
      <form v-if="activeTab === 'link'" class="link-form" @submit.prevent="handleSubscribeByUrl">
        <div class="field-block">
          <label class="field-label" for="add-podcast-url">URL do feed RSS ou YouTube</label>
          <input
            id="add-podcast-url"
            ref="urlInput"
            v-model.trim="urlInput"
            type="url"
            class="kadem-input"
            placeholder="https://.../feed.xml ou https://youtube.com/@canal"
            :disabled="isSubmitting"
            required
          />
        </div>

        <div class="field-block">
          <label class="field-label" for="add-podcast-collection">Coleção (opcional)</label>
          <select
            id="add-podcast-collection"
            v-model="selectedCollectionId"
            class="kadem-select"
            :disabled="isSubmitting"
          >
            <option value="">Sem pasta</option>
            <option
              v-for="col in availableCollections"
              :key="col.id"
              :value="col.id"
            >
              {{ col.name }}
            </option>
          </select>
        </div>

        <div class="format-hint">
          <font-awesome-icon icon="podcast" class="hint-icon" />
          <div class="hint-text">
            <strong>Formatos aceitos:</strong>
            <span>Feed RSS XML (<code>feed.xml</code>, <code>rss</code>), canal do YouTube (<code>youtube.com/@canal</code>) ou playlist do YouTube (<code>youtube.com/playlist?list=...</code>).</span>
          </div>
        </div>

        <p v-if="feedbackError" class="feedback-banner is-error" role="alert">
          <font-awesome-icon icon="xmark" />
          <span>{{ feedbackError }}</span>
        </p>

        <p v-if="feedbackSuccess" class="feedback-banner is-success" role="status">
          <font-awesome-icon icon="circle-check" />
          <span>{{ feedbackSuccess }}</span>
        </p>

        <div class="modal-actions-row">
          <button
            type="button"
            class="rf-btn rf-btn-ghost"
            :disabled="isSubmitting"
            @click="handleClose"
          >
            Cancelar
          </button>
          <button
            type="submit"
            class="rf-btn rf-btn-primary"
            :disabled="isSubmitting || !urlInput"
          >
            <font-awesome-icon v-if="isSubmitting" icon="spinner" spin />
            <font-awesome-icon v-else icon="plus" />
            <span>{{ isSubmitting ? 'Assinando...' : 'Assinar Podcast' }}</span>
          </button>
        </div>
      </form>

      <!-- Aba 2: Buscar no Diretório -->
      <div v-else class="directory-search">
        <form class="search-bar-row" @submit.prevent="runSearch">
          <div class="search-input-box">
            <font-awesome-icon icon="magnifying-glass" class="search-box-icon" />
            <input
              v-model.trim="searchQuery"
              type="search"
              class="kadem-input with-left-icon"
              placeholder="Nome do podcast, tema ou apresentador..."
              aria-label="Buscar podcasts no diretório"
            />
          </div>
          <button
            type="submit"
            class="rf-btn rf-btn-primary search-submit-btn"
            :disabled="discovery.search_loading || !searchQuery"
          >
            <font-awesome-icon v-if="discovery.search_loading" icon="spinner" spin />
            <span v-else>Buscar</span>
          </button>
        </form>

        <p v-if="searchError" class="feedback-banner is-error" role="alert">
          <font-awesome-icon icon="xmark" />
          <span>{{ searchError }}</span>
        </p>

        <div v-if="discovery.search_loading" class="search-state-box">
          <font-awesome-icon icon="spinner" spin class="state-spinner" />
          <p>Buscando podcasts no diretório...</p>
        </div>

        <div v-else-if="directoryResults.length > 0" class="directory-results custom-scrollbar">
          <div
            v-for="item in directoryResults"
            :key="itemKey(item)"
            class="directory-card"
          >
            <img
              :src="item.artwork_url || defaultMusicCover"
              :alt="decode_html_entities(item.title)"
              class="directory-cover"
              loading="lazy"
            />
            <div class="directory-meta">
              <strong class="directory-title" :title="decode_html_entities(item.title)">
                {{ decode_html_entities(item.title) }}
              </strong>
              <span class="directory-author">
                {{ decode_html_entities(item.author || 'Criador desconhecido') }}
              </span>
              <div class="directory-chips">
                <span class="source-pill">
                  <font-awesome-icon :icon="item.source_type === 'rss' ? 'rss' : 'film'" />
                  {{ item.source_type === 'rss' ? 'RSS' : 'YouTube' }}
                </span>
                <span v-if="item.episode_count" class="count-pill">
                  {{ item.episode_count }} ep.
                </span>
              </div>
            </div>

            <button
              type="button"
              class="follow-btn"
              :class="{ 'is-subscribed': isItemSubscribed(item) }"
              :disabled="isItemSubscribed(item) || subscribingKey === itemKey(item) || !itemTarget(item)"
              @click="handleSubscribeResult(item)"
            >
              <font-awesome-icon
                v-if="subscribingKey === itemKey(item)"
                icon="spinner"
                spin
              />
              <font-awesome-icon
                v-else-if="isItemSubscribed(item)"
                icon="check"
              />
              <font-awesome-icon v-else icon="plus" />
              <span>{{ isItemSubscribed(item) ? 'Seguindo' : 'Seguir' }}</span>
            </button>
          </div>
        </div>

        <div v-else-if="hasSearched" class="search-state-box">
          <font-awesome-icon icon="podcast" class="state-empty-icon" />
          <p>Nenhum podcast encontrado para "{{ lastSearchedQuery }}".</p>
        </div>

        <div v-else class="search-state-box">
          <font-awesome-icon icon="headphones" class="state-empty-icon" />
          <p>Digite o nome de um podcast para pesquisar e seguir em 1 clique.</p>
        </div>
      </div>
    </div>
  </BaseModal>
</template>

<script>
import BaseModal from '@/components/BaseModal.vue';
import { usePodcastsStore } from '@/stores/podcasts';
import { useDiscoveryStore } from '@/stores/discovery';
import { decode_html_entities } from '@/utils/string_helpers';
import defaultMusicCover from '@/assets/images/kadem-default-music.jpg';

export default {
  name: 'AddPodcastModal',
  components: { BaseModal },
  props: {
    show: { type: Boolean, default: false },
  },
  emits: ['close', 'subscribed'],
  setup() {
    return {
      podcasts: usePodcastsStore(),
      discovery: useDiscoveryStore(),
    };
  },
  data() {
    return {
      defaultMusicCover,
      activeTab: 'link',
      urlInput: '',
      selectedCollectionId: '',
      isSubmitting: false,
      feedbackError: '',
      feedbackSuccess: '',
      searchQuery: '',
      lastSearchedQuery: '',
      hasSearched: false,
      searchError: '',
      subscribingKey: null,
    };
  },
  computed: {
    availableCollections() {
      return (this.podcasts.collections || []).filter(
        (col) => !col.scope || col.scope === 'all' || col.scope === 'podcast',
      );
    },
    directoryResults() {
      return this.discovery.search_results?.podcasts || [];
    },
  },
  watch: {
    show(isOpen) {
      if (isOpen) {
        this.feedbackError = '';
        this.feedbackSuccess = '';
        this.searchError = '';
        this.$nextTick(() => {
          if (this.activeTab === 'link') this.$refs.urlInput?.focus();
        });
      }
    },
  },
  methods: {
    decode_html_entities,
    onModelUpdate(val) {
      if (!val) this.handleClose();
    },
    handleClose() {
      if (this.isSubmitting) return;
      this.$emit('close');
    },
    async handleSubscribeByUrl() {
      if (!this.urlInput || this.isSubmitting) return;
      this.isSubmitting = true;
      this.feedbackError = '';
      this.feedbackSuccess = '';
      try {
        const result = await this.podcasts.subscribe({
          url_or_id: this.urlInput,
          collection_id: this.selectedCollectionId || null,
        });
        const title = decode_html_entities(result?.title || 'Podcast');
        this.feedbackSuccess = `"${title}" adicionado aos seus shows!`;
        this.urlInput = '';
        this.$emit('subscribed', result);
      } catch (err) {
        this.feedbackError = err?.response?.data?.message || err?.message || 'Não foi possível assinar este link.';
      } finally {
        this.isSubmitting = false;
      }
    },
    async runSearch() {
      if (!this.searchQuery) return;
      this.searchError = '';
      this.hasSearched = true;
      this.lastSearchedQuery = this.searchQuery;
      try {
        await this.discovery.search(this.searchQuery, { type: 'podcast' });
      } catch (err) {
        this.searchError = err?.response?.data?.message || err?.message || 'Erro ao buscar no diretório.';
      }
    },
    itemTarget(item) {
      return item?.feed_url || item?.url_or_id || item?.source_key || null;
    },
    itemKey(item) {
      return item?.feed_url || item?.url_or_id || item?.itunes_id || item?.podcast_index_id || item?.title;
    },
    isItemSubscribed(item) {
      const target = this.itemTarget(item);
      return Boolean(target && this.podcasts.isSubscribed(target));
    },
    async handleSubscribeResult(item) {
      const target = this.itemTarget(item);
      const key = this.itemKey(item);
      if (!target || this.subscribingKey || this.isItemSubscribed(item)) return;

      this.subscribingKey = key;
      this.searchError = '';
      try {
        const result = await this.podcasts.subscribe({
          source_type: item.source_type || 'rss',
          url_or_id: target,
          collection_id: this.selectedCollectionId || null,
        });
        this.$emit('subscribed', result);
      } catch (err) {
        this.searchError = err?.response?.data?.message || err?.message || 'Erro ao seguir podcast.';
      } finally {
        this.subscribingKey = null;
      }
    },
  },
};
</script>

<style scoped>
.add-podcast-modal {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.modal-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
  padding: var(--space-2);
  background: var(--surface-2);
  border-radius: var(--radius-md);
  border: 1px solid var(--glass-border);
}

.modal-tab-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: 10px var(--space-3);
  border-radius: var(--radius-sm);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--fontsize-xs);
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast), box-shadow var(--transition-fast);
}

.modal-tab-btn:hover {
  color: var(--text-primary);
}

.modal-tab-btn.active {
  background: var(--surface-0);
  color: var(--blue);
  box-shadow: var(--shadow-xs);
}

.link-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.field-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.field-label {
  font-size: var(--fontsize-xs);
  font-weight: 600;
  color: var(--text-secondary);
}

.kadem-input,
.kadem-select {
  width: 100%;
  height: 44px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-sm);
  border: 1px solid var(--glass-border);
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 0.92rem;
  box-shadow: none;
  outline: none;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}

.kadem-input:focus,
.kadem-select:focus {
  border-color: var(--blue);
  outline: none;
  box-shadow: 0 0 0 3px var(--otp-focus-ring);
}

.kadem-input.with-left-icon {
  padding-left: 38px;
}

.format-hint {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  border: 1px solid var(--glass-border);
  color: var(--text-secondary);
  font-size: 0.82rem;
  line-height: 1.45;
}

.hint-icon {
  color: var(--blue);
  margin-top: 2px;
  flex-shrink: 0;
}

.hint-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hint-text code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.78rem;
  padding: 1px 5px;
  border-radius: var(--radius-xs);
  background: var(--surface-3);
  color: var(--text-primary);
}

.feedback-banner {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  font-size: 0.85rem;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.feedback-banner.is-error {
  background: var(--red-high);
  color: var(--red);
}

.feedback-banner.is-success {
  background: var(--green-high);
  color: var(--color-income);
}

.modal-actions-row {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-3);
  padding-top: var(--space-2);
}

.rf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  height: 40px;
  padding: 0 var(--space-5);
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast), opacity var(--transition-fast);
}

.rf-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.rf-btn-ghost {
  background: var(--surface-2);
  color: var(--text-secondary);
  border-color: var(--glass-border);
}

.rf-btn-ghost:hover:not(:disabled) {
  background: var(--surface-3);
  color: var(--text-primary);
}

.rf-btn-primary {
  background: var(--blue);
  color: #ffffff;
}

.rf-btn-primary:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

/* Aba Diretório */
.directory-search {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.search-bar-row {
  display: flex;
  flex-direction: row;
  gap: var(--space-2);
  align-items: center;
}

.search-input-box {
  position: relative;
  flex: 1;
  min-width: 0;
}

.search-box-icon {
  position: absolute;
  left: 13px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  font-size: 0.85rem;
  pointer-events: none;
}

.search-submit-btn {
  height: 44px;
  flex-shrink: 0;
}

.directory-results {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  max-height: 330px;
  overflow-y: auto;
  padding-right: 2px;
}

.directory-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  border: 1px solid var(--glass-border);
}

.directory-cover {
  width: 52px;
  height: 52px;
  border-radius: var(--radius-sm);
  object-fit: cover;
  flex-shrink: 0;
  background: var(--surface-2);
}

.directory-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.directory-title {
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.directory-author {
  font-size: 0.8rem;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.directory-chips {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: 2px;
}

.source-pill,
.count-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  font-size: 0.7rem;
  font-weight: 600;
  background: var(--surface-2);
  color: var(--text-secondary);
}

.follow-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-pill);
  border: 1px solid var(--blue);
  background: transparent;
  color: var(--blue);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.follow-btn:hover:not(:disabled) {
  background: var(--blue);
  color: #ffffff;
}

.follow-btn.is-subscribed {
  background: var(--green-high);
  border-color: transparent;
  color: var(--color-income);
  cursor: default;
}

.follow-btn:disabled:not(.is-subscribed) {
  opacity: 0.5;
  cursor: not-allowed;
}

.search-state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: var(--space-2);
  padding: var(--space-8) var(--space-4);
  color: var(--text-muted);
  font-size: 0.88rem;
}

.state-spinner,
.state-empty-icon {
  font-size: 1.5rem;
  color: var(--blue);
  opacity: 0.8;
}

@media (max-width: 540px) {
  .modal-tab-btn span {
    font-size: 0.75rem;
  }

  .directory-card {
    flex-wrap: wrap;
  }

  .follow-btn {
    width: 100%;
    justify-content: center;
  }
}
</style>
