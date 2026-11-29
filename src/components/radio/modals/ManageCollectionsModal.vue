<template>
  <BaseModal
    :model-value="show"
    title="Gerenciar Coleções"
    size="md"
    @update:model-value="onModelUpdate"
    @close="handleClose"
  >
    <div class="manage-collections-modal">
      <form class="collection-form" @submit.prevent="handleSubmit">
        <div class="form-row-top">
          <div class="field-block flex-grow">
            <label class="field-label" for="collection-name-input">
              {{ editingId ? 'Editar coleção' : 'Nova coleção / pasta' }}
            </label>
            <input
              id="collection-name-input"
              v-model.trim="form.name"
              type="text"
              class="kadem-input"
              placeholder="Ex.: Tecnologia, Treino, Notícias..."
              maxlength="60"
              :disabled="isSaving"
              required
            />
          </div>

          <div class="field-block scope-block">
            <label class="field-label" for="collection-scope-select">Escopo</label>
            <select
              id="collection-scope-select"
              v-model="form.scope"
              class="kadem-select"
              :disabled="isSaving || Boolean(editingId)"
            >
              <option value="all">Tudo</option>
              <option value="podcast">Podcasts</option>
              <option value="music">Músicas</option>
            </select>
          </div>
        </div>

        <div class="palette-row">
          <span class="field-label">Cor</span>
          <div class="color-swatches" role="radiogroup" aria-label="Cor da coleção">
            <button
              v-for="color in colorPalette"
              :key="color"
              type="button"
              class="color-swatch"
              :class="{ active: form.color === color }"
              :style="{ backgroundColor: color }"
              :aria-checked="form.color === color"
              role="radio"
              :title="color"
              @click="form.color = color"
            >
              <font-awesome-icon v-if="form.color === color" icon="check" />
            </button>
          </div>

          <div class="form-submit-actions">
            <button
              v-if="editingId"
              type="button"
              class="rf-btn rf-btn-ghost"
              :disabled="isSaving"
              @click="resetForm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              class="rf-btn rf-btn-primary"
              :disabled="isSaving || !form.name"
            >
              <font-awesome-icon v-if="isSaving" icon="spinner" spin />
              <font-awesome-icon v-else :icon="editingId ? 'check' : 'folder-plus'" />
              <span>{{ editingId ? 'Salvar' : 'Criar' }}</span>
            </button>
          </div>
        </div>
      </form>

      <p v-if="errorMessage" class="error-banner" role="alert">
        <font-awesome-icon icon="xmark" />
        <span>{{ errorMessage }}</span>
      </p>

      <div class="collections-section">
        <div class="section-header">
          <span>Suas coleções ({{ podcasts.collections.length }})</span>
        </div>

        <div v-if="podcasts.collections.length === 0" class="empty-collections">
          <font-awesome-icon icon="folder" class="empty-icon" />
          <p>Nenhuma coleção criada ainda. Crie pastas para organizar seus podcasts e playlists.</p>
        </div>

        <div v-else class="collections-list custom-scrollbar">
          <div
            v-for="col in podcasts.collections"
            :key="col.id"
            class="collection-row"
            :class="{ 'is-editing': editingId === col.id }"
          >
            <span
              class="collection-color-dot"
              :style="{ backgroundColor: col.color || '#355AFD' }"
            ></span>

            <div class="collection-info">
              <strong class="collection-name">{{ col.name }}</strong>
              <span class="scope-badge">{{ formatScope(col.scope) }}</span>
            </div>

            <div v-if="confirmDeleteId === col.id" class="confirm-delete-actions">
              <button
                type="button"
                class="mini-btn danger"
                :disabled="deletingId === col.id"
                @click="confirmDelete(col)"
              >
                <font-awesome-icon v-if="deletingId === col.id" icon="spinner" spin />
                <span v-else>Excluir</span>
              </button>
              <button
                type="button"
                class="mini-btn"
                :disabled="deletingId === col.id"
                @click="confirmDeleteId = null"
              >
                Não
              </button>
            </div>

            <div v-else class="row-actions">
              <button
                type="button"
                class="icon-action-btn"
                title="Editar coleção"
                aria-label="Editar coleção"
                @click="startEdit(col)"
              >
                <font-awesome-icon icon="pencil" />
              </button>
              <button
                type="button"
                class="icon-action-btn is-danger"
                title="Excluir coleção"
                aria-label="Excluir coleção"
                @click="confirmDeleteId = col.id"
              >
                <font-awesome-icon icon="trash-can" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </BaseModal>
</template>

<script>
import BaseModal from '@/components/BaseModal.vue';
import { usePodcastsStore } from '@/stores/podcasts';

const COLLECTION_COLORS = [
  '#355AFD',
  '#7c3aed',
  '#86CD82',
  '#f59e0b',
  '#D64A2E',
  '#0ea5e9',
];

export default {
  name: 'ManageCollectionsModal',
  components: { BaseModal },
  props: {
    show: { type: Boolean, default: false },
  },
  emits: ['close'],
  setup() {
    return {
      podcasts: usePodcastsStore(),
    };
  },
  data() {
    return {
      colorPalette: COLLECTION_COLORS,
      editingId: null,
      confirmDeleteId: null,
      deletingId: null,
      isSaving: false,
      errorMessage: '',
      form: {
        name: '',
        scope: 'all',
        color: COLLECTION_COLORS[0],
      },
    };
  },
  watch: {
    show(isOpen) {
      if (!isOpen) {
        this.resetForm();
        this.confirmDeleteId = null;
        this.errorMessage = '';
      }
    },
  },
  methods: {
    onModelUpdate(val) {
      if (!val) this.handleClose();
    },
    handleClose() {
      if (this.isSaving || this.deletingId) return;
      this.$emit('close');
    },
    formatScope(scope) {
      if (scope === 'podcast') return 'Podcasts';
      if (scope === 'music') return 'Músicas';
      return 'Tudo';
    },
    startEdit(col) {
      this.editingId = col.id;
      this.confirmDeleteId = null;
      this.errorMessage = '';
      this.form = {
        name: col.name || '',
        scope: col.scope || 'all',
        color: col.color || COLLECTION_COLORS[0],
      };
    },
    resetForm() {
      this.editingId = null;
      this.form = {
        name: '',
        scope: 'all',
        color: COLLECTION_COLORS[0],
      };
    },
    async handleSubmit() {
      if (!this.form.name || this.isSaving) return;
      this.isSaving = true;
      this.errorMessage = '';
      try {
        if (this.editingId) {
          await this.podcasts.updateCollection(this.editingId, {
            name: this.form.name,
            color: this.form.color,
          });
        } else {
          await this.podcasts.createCollection({
            name: this.form.name,
            scope: this.form.scope,
            color: this.form.color,
          });
        }
        this.resetForm();
      } catch (err) {
        this.errorMessage = err?.response?.data?.message || err?.message || 'Erro ao salvar coleção.';
      } finally {
        this.isSaving = false;
      }
    },
    async confirmDelete(col) {
      if (!col?.id || this.deletingId) return;
      this.deletingId = col.id;
      this.errorMessage = '';
      try {
        await this.podcasts.deleteCollection(col.id);
        if (this.editingId === col.id) this.resetForm();
        this.confirmDeleteId = null;
      } catch (err) {
        this.errorMessage = err?.response?.data?.message || err?.message || 'Erro ao excluir coleção.';
      } finally {
        this.deletingId = null;
      }
    },
  },
};
</script>

<style scoped>
.manage-collections-modal {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.collection-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  border: 1px solid var(--glass-border);
}

.form-row-top {
  display: flex;
  gap: var(--space-3);
  align-items: flex-end;
}

.flex-grow {
  flex: 1;
  min-width: 0;
}

.scope-block {
  width: 132px;
  flex-shrink: 0;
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
  height: 42px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-sm);
  border: 1px solid var(--glass-border);
  background: var(--surface-0);
  color: var(--text-primary);
  font-size: 0.9rem;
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

.palette-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.color-swatches {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.color-swatch {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-full);
  border: 2px solid transparent;
  color: #ffffff;
  font-size: 0.7rem;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: transform var(--transition-fast), box-shadow var(--transition-fast);
}

.color-swatch:hover {
  transform: scale(1.1);
}

.color-swatch.active {
  box-shadow: 0 0 0 2px var(--surface-0), 0 0 0 4px var(--text-primary);
}

.form-submit-actions {
  margin-left: auto;
  display: flex;
  gap: var(--space-2);
}

.rf-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  height: 38px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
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

.rf-btn-primary {
  background: var(--blue);
  color: #ffffff;
}

.rf-btn-primary:hover:not(:disabled) {
  filter: brightness(1.08);
}

.error-banner {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  background: var(--red-high);
  color: var(--red);
  font-size: 0.85rem;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.collections-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.section-header {
  font-size: var(--fontsize-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.empty-collections {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-2);
  padding: var(--space-6) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  border: 1px dashed var(--glass-border);
  color: var(--text-muted);
  font-size: 0.86rem;
}

.empty-icon {
  font-size: 1.4rem;
  color: var(--blue);
  opacity: 0.75;
}

.collections-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  max-height: 270px;
  overflow-y: auto;
}

.collection-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--surface-1);
  border: 1px solid var(--glass-border);
  transition: border-color var(--transition-fast), background var(--transition-fast);
}

.collection-row.is-editing {
  border-color: var(--blue);
  background: var(--surface-2);
}

.collection-color-dot {
  width: 12px;
  height: 12px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
}

.collection-info {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.collection-name {
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scope-badge {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  font-size: 0.72rem;
  font-weight: 600;
  background: var(--surface-2);
  color: var(--text-secondary);
  flex-shrink: 0;
}

.row-actions,
.confirm-delete-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.icon-action-btn {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.icon-action-btn:hover {
  background: var(--surface-3);
  color: var(--text-primary);
}

.icon-action-btn.is-danger:hover {
  background: var(--red-high);
  color: var(--red);
}

.mini-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--glass-border);
  background: var(--surface-2);
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.mini-btn.danger {
  background: var(--red);
  border-color: var(--red);
  color: #ffffff;
}

@media (max-width: 540px) {
  .form-row-top {
    flex-direction: column;
    align-items: stretch;
  }

  .scope-block {
    width: 100%;
  }

  .form-submit-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
