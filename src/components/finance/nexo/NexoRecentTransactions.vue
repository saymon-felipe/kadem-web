<template>
  <section class="panel">
    <div class="panel-title">
      <div class="title-group">
        <h3>Recentes</h3>
        <Transition name="fade-scale">
          <span
            v-if="selectedCategory"
            class="filter-pill"
            :style="{ '--pill-color': activeCategoryColor }"
          >
            {{ selectedCategory }}
            <button class="clear-pill-btn" @click="$emit('clear-filter')" title="Remover filtro">
              &times;
            </button>
          </span>
        </Transition>
      </div>
      <button v-if="!showAll" class="text-btn" @click="$emit('view-all')">Ver todos</button>
    </div>
    <div class="compact-list" :class="{ 'filtered-list': selectedCategory || showAll }">
      <article
        v-for="transaction in selectedCategory || showAll ? recentTransactions : recentTransactions.slice(0, 8)"
        :key="transaction.local_id || transaction.id"
        class="movement-entry"
      >
        <div class="movement-row" :class="{ ignored: transaction.is_ignored }">
        <div class="movement-copy">
          <strong>{{ transactionDescription(transaction) }}</strong>
          <NexoPaymentBadges v-if="isGenosNotification(transaction)" class="recent-payment-badges" :transaction="transaction" :credit-cards="creditCards" />
          <span>{{ categoryLabel(transaction) }} | {{ formatShortDate(transactionCalendarDate(transaction)) }}</span>
        </div>
        <div class="movement-actions">
          <b :class="transaction.type">{{ formatSignedMoney(transaction) }}</b>
          <div class="row-actions">
            <button
              type="button"
              class="icon-btn"
              :disabled="Boolean(transaction.physical_linked)"
              :title="transaction.is_ignored ? 'Reexibir' : 'Ignorar'"
              @click="$emit('toggle-ignored', transaction)"
            >
              <font-awesome-icon :icon="transaction.is_ignored ? 'eye-slash' : 'eye'" />
            </button>
            <button
              type="button"
              class="icon-btn danger"
              :disabled="Boolean(transaction.has_physical_history || transaction.physical_linked)"
              title="Excluir"
              @click="$emit('delete-transaction', transaction)"
            >
              <font-awesome-icon icon="trash" />
            </button>
          </div>
        </div>
        </div>
        <div v-if="showCreditDetails" class="payment-card-details">
          <label>
            Cartão deste pagamento
            <select :value="transaction.payment_card_id || ''" :disabled="isSavingCard(transaction)" @change="$emit('select-payment-card', transaction, $event.target.value || null)">
              <option value="">Selecionar cartão</option>
              <option v-for="card in creditCards" :key="card.local_id || card.id" :value="card.id || card.local_key">{{ cardLabel(card) }}{{ Number(card.is_archived) ? ' (arquivado)' : '' }}</option>
            </select>
          </label>
          <details v-if="transaction.payment_card_id" class="card-group">
            <summary>
              <span><span class="card-expand" aria-hidden="true">▸</span> Compras deste cartão no mês <small>({{ purchasesForPayment(transaction).length }})</small></span>
              <strong>{{ formatMoney(purchasesTotal(transaction)) }}</strong>
            </summary>
            <p class="card-note">Compras do mês de referência; não representam necessariamente a fatura paga.</p>
            <div class="card-transactions">
              <div v-for="purchase in purchasesForPayment(transaction)" :key="purchase.local_id || purchase.id" class="card-transaction">
                <div class="movement-copy">
                  <strong>{{ transactionDescription(purchase) }}</strong>
                  <span>{{ categoryLabel(purchase) }} | {{ formatShortDate(transactionCalendarDate(purchase)) }}</span>
                </div>
                <b class="EXPENSE">{{ formatSignedMoney(purchase) }}</b>
              </div>
              <p v-if="!purchasesForPayment(transaction).length" class="empty-line">Nenhuma compra neste mês.</p>
            </div>
          </details>
        </div>
      </article>
      <p v-if="recentTransactions.length === 0" class="empty-line">Nenhum lançamento.</p>
    </div>
    <p v-if="paymentCardError" role="alert" class="card-error">{{ paymentCardError }}</p>
  </section>
</template>

<script>
import { isGenosNotification, transactionCalendarDate, transactionDescription } from "@/utils/financeNotificationDisplay";
import NexoPaymentBadges from './NexoPaymentBadges.vue'
import { cardLabel } from '@/utils/financeCredit'

export default {
  name: 'NexoRecentTransactions',
  components: { NexoPaymentBadges },
  emits: ['view-all', 'clear-filter', 'toggle-ignored', 'delete-transaction', 'select-payment-card'],
  props: {
    showAll: Boolean,
    creditCards: { type: Array, default: () => [] },
    savingPaymentCardIds: { type: Array, default: () => [] },
    paymentCardError: { type: String, default: '' },
    creditTransactions: { type: Array, default: () => [] },
    showCreditDetails: { type: Boolean, default: false },
    formatMoney: { type: Function, default: (amount) => String(amount) },
    recentTransactions: {
      type: Array,
      required: true,
    },
    categories: {
      type: Array,
      required: true,
    },
    formatShortDate: {
      type: Function,
      required: true,
    },
    formatSignedMoney: {
      type: Function,
      required: true,
    },
    selectedCategory: {
      type: String,
      default: null,
    },
  },
  computed: {
    purchasesByCard() {
      const groups = new Map()
      for (const transaction of this.creditTransactions) {
        if (!transaction.credit_card_id) continue
        const key = String(transaction.credit_card_id)
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(transaction)
      }
      return groups
    },
    activeCategoryColor() {
      if (!this.selectedCategory) return '#eab308'
      const category = this.categories.find(
        (current) =>
          String(current.macro_category || '').toLowerCase() === this.selectedCategory.toLowerCase(),
      )
      return category?.macro_color || category?.color || '#eab308'
    },
  },
  methods: {
    cardLabel,
    isSavingCard(transaction) { return this.savingPaymentCardIds.includes(String(transaction.id || transaction.local_id)) },
    purchasesForPayment(transaction) { return this.purchasesByCard.get(String(transaction.payment_card_id)) || [] },
    purchasesTotal(transaction) { return this.purchasesForPayment(transaction).reduce((total, item) => total + Math.round(Number(item.amount || 0) * 100), 0) / 100 },
    transactionCalendarDate,
    transactionDescription,
    isGenosNotification,
    categoryLabel(transaction) {
      return (
        transaction.category_name ||
        this.categories.find(
          (category) => String(category.id || '') === String(transaction.category_id || ''),
        )?.name ||
        'Sem categoria'
      )
    },
  },
}
</script>

<style scoped>
.recent-payment-badges { margin: 4px 0; }
.panel {
  background: var(--surface-0);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-card);
  transition:
    background var(--transition-base),
    border-color var(--transition-base);
  padding: var(--space-5);
  min-height: 0;
}

.panel-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
  flex-wrap: wrap;
}

.title-group {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  flex-wrap: wrap;
}

.title-group h3 {
  margin: 0;
  line-height: 1.2;
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  background: color-mix(in srgb, var(--pill-color, #eab308) 12%, transparent);
  color: var(--pill-color, #eab308);
  border: 1px solid color-mix(in srgb, var(--pill-color, #eab308) 40%, transparent);
  padding: 4px var(--space-3);
  border-radius: var(--radius-sm);
  font-size: var(--fontsize-xs);
  font-weight: 600;
  line-height: 1;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  backdrop-filter: blur(4px);
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  max-width: min(180px, 50vw);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.clear-pill-btn {
  background: color-mix(in srgb, var(--pill-color, #eab308) 15%, transparent);
  border: none;
  color: inherit;
  cursor: pointer;
  padding: 0;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  width: 16px;
  height: 16px;
  margin-left: 2px;
  transition: all 0.2s ease;
}

.clear-pill-btn:hover {
  background: var(--color-expense, #ef4444);
  color: #ffffff !important;
  transform: scale(1.1);
}

[data-theme='dark'] .clear-pill-btn:hover {
  background: var(--color-expense, #ef4444);
  color: #ffffff !important;
}

.compact-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.filtered-list { max-height: 460px; overflow-y: auto; }
.icon-btn:disabled { opacity: .45; cursor: not-allowed; }
.payment-card-details { padding: 0 var(--space-2) var(--space-3); }
.payment-card-details label { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; color: var(--text-secondary); font-size: var(--fontsize-xs); }
.payment-card-details select { max-width: 100%; padding: 7px; border: 1px solid var(--glass-border); border-radius: var(--radius-sm); background: var(--surface-1); color: var(--text-primary); }
.card-error { color: var(--color-expense); font-size: var(--fontsize-xs); }
.card-note { margin: 0 0 var(--space-3); color: var(--text-secondary); font-size: var(--fontsize-xs); }
.card-group { border: 1px solid var(--glass-border); border-radius: var(--radius-sm); margin-top: var(--space-2); }
.card-group summary { cursor: pointer; display: flex; align-items: center; gap: var(--space-2); justify-content: space-between; padding: var(--space-3); color: var(--text-primary); }
.card-group summary span { min-width: 0; overflow-wrap: anywhere; }
.card-group summary small { color: var(--text-secondary); }
.card-expand { display: inline-block; transition: transform var(--transition-fast); }
.card-group[open] .card-expand { transform: rotate(90deg); }
.card-group summary strong { flex-shrink: 0; }
.card-group .card-note { padding: 0 var(--space-3); }
.card-transactions { max-height: 300px; overflow-y: auto; padding: 0 var(--space-3); }
.card-transaction { display: flex; gap: var(--space-3); justify-content: space-between; align-items: center; padding: var(--space-3) 0; border-top: 1px solid var(--glass-border); }
.card-transaction .movement-copy { flex: 1; }
.card-transaction .movement-copy strong, .card-transaction .movement-copy span { display: block; overflow-wrap: anywhere; }
.card-transaction .movement-copy span { color: var(--text-secondary); font-size: var(--fontsize-xs); }
.card-transaction b { flex-shrink: 0; }

.movement-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  justify-content: space-between;
  padding: var(--space-3) var(--space-2);
  border-bottom: 1px solid var(--glass-border);
  transition: background var(--transition-fast);
  border-radius: var(--radius-xs);
}

.movement-row:hover {
  background: var(--surface-2);
}

.movement-row.ignored {
  opacity: 0.5;
}

.movement-copy {
  min-width: 0;
}

.movement-row strong,
.movement-row span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: block;
}

.movement-row span,
.empty-line {
  color: var(--text-secondary);
  font-size: var(--fontsize-xs);
}

.movement-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-3);
  margin-left: auto;
}

.movement-row b {
  margin-left: auto;
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
}

.icon-btn {
  border: none;
  cursor: pointer;
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  min-height: 32px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  transition:
    transform var(--transition-fast),
    background var(--transition-fast),
    box-shadow var(--transition-fast);
}

.icon-btn:hover {
  background: var(--dark-yellow-2);
}

.icon-btn.danger:hover {
  background: rgba(231, 76, 60, 0.12);
  color: var(--red);
}

.icon-btn:active {
  transform: scale(0.97);
}

.INCOME {
  color: var(--color-income);
}

.EXPENSE {
  color: var(--color-expense);
}

.text-btn {
  border: none;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 40px;
  border-radius: var(--radius-sm);
  font-weight: 600;
  background: transparent;
  color: var(--text-primary);
  padding: 0 var(--space-3);
  transition:
    transform var(--transition-fast),
    background var(--transition-fast);
}

.text-btn:hover {
  background: var(--dark-yellow-2);
}

.text-btn:active {
  transform: scale(0.97);
}

.fade-scale-enter-active,
.fade-scale-leave-active {
  transition:
    opacity 0.2s cubic-bezier(0.4, 0, 0.2, 1),
    transform 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.fade-scale-enter-from,
.fade-scale-leave-to {
  opacity: 0;
  transform: scale(0.85);
}

@container (max-width: 600px) {
  .panel {
    padding: var(--space-4);
  }

  .movement-row {
    align-items: flex-start;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .movement-copy {
    flex: 1 1 100%;
  }

  .movement-actions {
    width: 100%;
    justify-content: space-between;
    margin-left: 0;
  }

  .movement-row b {
    margin-left: 0;
  }
}

@container (max-width: 480px) {
  .panel {
    padding: var(--space-3);
  }

  .panel-title {
    margin-bottom: var(--space-3);
  }

  .movement-row {
    padding: var(--space-2) var(--space-1);
  }
}

@media (max-width: 600px) {
  .panel {
    padding: var(--space-4);
  }

  .movement-row {
    align-items: flex-start;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .movement-copy {
    flex: 1 1 100%;
  }

  .movement-actions {
    width: 100%;
    justify-content: space-between;
    margin-left: 0;
  }

  .movement-row b {
    margin-left: 0;
  }
}

@media (max-width: 480px) {
  .panel {
    padding: var(--space-3);
  }

  .panel-title {
    margin-bottom: var(--space-3);
  }

  .movement-row {
    padding: var(--space-2) var(--space-1);
  }
}
</style>
