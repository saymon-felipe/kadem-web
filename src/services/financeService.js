import { api } from "@/plugins/api";
import { financeRepository, syncQueueRepository } from "@/services/localData";
import { syncService } from "@/services/syncService";
import { captureSyncSession, assertSyncSession, requireSyncArray } from "@/utils/syncState";
import { creditSummary } from '@/utils/financeCredit';
import { useAuthStore } from '@/stores/auth';

const response = (data) => ({ data });
const isServerId = (id) => id !== null && id !== undefined && Number.isFinite(Number(id));
const sameId = (left, right) => String(left ?? "") === String(right ?? "");
const entityReferenceIds = (entity) =>
  [entity?.server_id, entity?.id, entity?.local_key].filter((value) => value !== null && value !== undefined);
const entityServerId = (...ids) => {
  const id = ids.find((value) => isServerId(value));
  return id === undefined ? null : Number(id);
};
const entityMatchesAnyServerId = (entity, ids) =>
  ids.some((id) => isServerId(id) && sameId(entityServerId(entity?.server_id, entity?.id), id));

const pendingDeleteServerIds = async (...types) => {
  const tasks = await syncQueueRepository.getPendingTasks();
  return tasks
    .filter((task) => types.includes(task.type))
    .flatMap((task) => [
      entityServerId(task.payload?.server_id, task.payload?.id),
      ...(task.payload?.related_ids || []).map((id) => entityServerId(id)),
    ])
    .filter((id) => id !== null);
};

const withoutPendingDeletes = (items = [], ids = []) => {
  if (!ids.length) return items;
  return items.filter((item) => !entityMatchesAnyServerId(item, ids));
};

const toPlain = (value, fallback = {}) => {
  if (value === undefined || value === null) return fallback;
  return JSON.parse(JSON.stringify(value));
};

const openFinancePollInterval = 1500;
const openFinancePollTimeout = 3 * 60_000;

const waitForOpenFinance = async (request, isCurrent) => {
  const result = await request;
  assertSyncSession(isCurrent);
  if (result.status !== 202) return result;

  const itemIds = new Set(result.data?.item_ids);
  const startedAt = Date.parse(result.data?.started_at);
  if (!itemIds.size || !Number.isFinite(startedAt)) throw new Error('Resposta de sincronização inválida.');
  const deadline = Date.now() + openFinancePollTimeout;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, openFinancePollInterval));
    assertSyncSession(isCurrent);
    const response = await api.get('/finance/open-finance/connections', { timeout: 8000 });
    assertSyncSession(isCurrent);
    const connections = requireSyncArray(response.data).filter((item) => itemIds.has(item.item_id));
    if (connections.some((item) => item.running)) continue;

    const failure = connections.find((item) => item.last_error);
    if (failure) throw new Error(failure.last_error);
    if (connections.length === itemIds.size && connections.every((item) => Date.parse(item.last_sync_at) >= startedAt)) {
      return response;
    }
    if (connections.length !== itemIds.size) throw new Error('A conexão foi removida durante a sincronização.');
  }

  throw new Error('A sincronização ainda está em andamento. Atualize a página em alguns instantes.');
};

// A escrita local (Dexie + fila) ja aconteceu quando este await volta; o envio ao servidor e um passo a
// parte. Por padrao esperamos por ele; `waitForSync: false` devolve a promessa do envio para a tela
// poder fechar o modal na hora e esperar o servidor em segundo plano.
const enqueue = async (type, payload, { waitForSync = true } = {}) => {
  await syncQueueRepository.addSyncQueueTask({
    type,
    payload,
    timestamp: new Date().toISOString(),
  });
  const synced = syncService.processSyncQueue();
  if (waitForSync) await synced;
  // Objeto, nao a promessa: retornar a promessa de uma funcao async faria o `await` do chamador esperar por ela.
  return { synced };
};

const removePendingEntityTasks = async (tasks, types, localId) => {
  for (const task of tasks) {
    if (types.includes(task.type) && task.payload.local_id === localId) {
      await syncQueueRepository.deleteTask(task.id);
    }
  }
};

const removeDeletedCategoryReferencesFromQueue = async (category) => {
  const tasks = await syncQueueRepository.getPendingTasks();
  const deletedCategories = category.deleted_categories || [category];
  for (const deletedCategory of deletedCategories) {
    await removePendingEntityTasks(
      tasks,
      ["CREATE_FINANCE_CATEGORY", "UPDATE_FINANCE_CATEGORY"],
      deletedCategory.local_id,
    );
  }
  const deletedCategoryIds = deletedCategories.flatMap((deletedCategory) => entityReferenceIds(deletedCategory));

  for (const task of tasks) {
    if (task.type === "CREATE_FINANCE_TRANSACTION" || task.type === "UPDATE_FINANCE_TRANSACTION") {
      if (deletedCategoryIds.some((id) => sameId(task.payload.data.category_id, id))) {
        task.payload.data.category_id = null;
        await syncQueueRepository.updateTask(task.id, { payload: task.payload });
      }
    } else if (task.type === "CREATE_FINANCE_TRANSACTIONS_BATCH") {
      let changed = false;
      (task.payload.transactions || []).forEach((transaction) => {
        if (deletedCategoryIds.some((id) => sameId(transaction.category_id, id))) {
          transaction.category_id = null;
          changed = true;
        }
      });
      if (changed) {
        await syncQueueRepository.updateTask(task.id, { payload: task.payload });
      }
    } else if (task.type === "SAVE_FINANCE_BUDGETS") {
      let changed = false;
      const groups = (task.payload.groups || [])
        .map((group) => ({
          ...group,
          items: (group.items || []).filter((item) => {
            const keep = !deletedCategoryIds.some((id) => sameId(item.category_id, id));
            if (!keep) changed = true;
            return keep;
          }),
        }))
        .filter((group) => group.items.length > 0);
      if (changed || groups.length !== (task.payload.groups || []).length) {
        task.payload.groups = groups;
        await syncQueueRepository.updateTask(task.id, { payload: task.payload });
      }
    }
  }
};

const removeDeletedMacroReferencesFromQueue = async (macro) => {
  const tasks = await syncQueueRepository.getPendingTasks();
  await removePendingEntityTasks(
    tasks,
    ["CREATE_FINANCE_MACRO_CATEGORY", "UPDATE_FINANCE_MACRO_CATEGORY"],
    macro.local_id,
  );
  const deletedMacroIds = entityReferenceIds(macro);

  for (const task of tasks) {
    if (task.type === "CREATE_FINANCE_CATEGORY" || task.type === "UPDATE_FINANCE_CATEGORY") {
      if (task.payload.data.macro_category === macro?.name) {
        task.payload.data.macro_category = "Geral";
        task.payload.data.macro_color = "#999999";
        task.payload.data.color = "#999999";
        task.payload.data.investment_flow_type = "STANDARD";
        task.payload.data.linked_investment_category_id = null;
        await syncQueueRepository.updateTask(task.id, { payload: task.payload });
      }
    } else if (task.type === "SAVE_FINANCE_BUDGETS") {
      const groups = (task.payload.groups || []).filter(
        (group) => !deletedMacroIds.some((id) => sameId(group.macro_category_id, id)),
      );
      if (groups.length !== (task.payload.groups || []).length) {
        task.payload.groups = groups;
        await syncQueueRepository.updateTask(task.id, { payload: task.payload });
      }
    }
  }
};

const findLocalMacro = (macros, id) => {
  if (!id) return null;
  return (
    macros.find((macro) => sameId(macro.id, id) || sameId(macro.local_id, id) || sameId(macro.local_key, id)) || null
  );
};

const preparePendingMacroUpdate = async (current, local, changes) => {
  if (!current || !local) return true;

  const tasks = await syncQueueRepository.getPendingTasks();
  const nextName = changes.name !== undefined ? changes.name : current.name;
  const nextColor = changes.color !== undefined ? changes.color : current.color;
  let shouldEnqueueUpdate = true;

  for (const task of tasks) {
    if (
      ["CREATE_FINANCE_MACRO_CATEGORY", "UPDATE_FINANCE_MACRO_CATEGORY"].includes(task.type) &&
      (sameId(task.payload.local_id, local.local_id) ||
        sameId(task.payload.id, current.id) ||
        sameId(task.payload.id, current.local_key))
    ) {
      if (task.type === "CREATE_FINANCE_MACRO_CATEGORY") {
        task.payload.data = { ...task.payload.data, ...changes };
        await syncQueueRepository.updateTask(task.id, { payload: task.payload });
        shouldEnqueueUpdate = false;
      } else {
        await syncQueueRepository.deleteTask(task.id);
      }
      continue;
    }

    if (["CREATE_FINANCE_CATEGORY", "UPDATE_FINANCE_CATEGORY"].includes(task.type) && task.payload.data) {
      if (sameId(task.payload.data.macro_category, current.name)) {
        task.payload.data.macro_category = nextName;
        task.payload.data.macro_color = nextColor || "#999999";
        task.payload.data.color = nextColor || "#999999";
        await syncQueueRepository.updateTask(task.id, { payload: task.payload });
      }
      continue;
    }

    if (task.type === "SAVE_FINANCE_BUDGETS") {
      let changed = false;
      (task.payload.groups || []).forEach((group) => {
        if (
          sameId(group.macro_category_id, current.id) ||
          sameId(group.macro_category_id, current.local_key) ||
          sameId(group.macro_category, current.name)
        ) {
          group.macro_category_id = local.id || current.id || group.macro_category_id;
          group.macro_category = nextName;
          group.macro_color = nextColor || group.macro_color || "#999999";
          changed = true;
        }
      });
      if (changed) {
        await syncQueueRepository.updateTask(task.id, { payload: task.payload });
      }
    }
  }

  return shouldEnqueueUpdate;
};

const localDashboard = async (month) => {
  const transactions = await financeRepository.getTransactions({ month });
  const categories = await financeRepository.getCategories();
  const macros = await financeRepository.getMacroCategories();
  const categoryMap = new Map(categories.map((category) => [String(category.id || category.local_id), category]));
  const macroMap = new Map(macros.map((macro) => [macro?.name, macro]));
  // Saque (categoria de sistema) e vinculos fisicos sao transferencias patrimoniais: debito/credito digital, nunca despesa/receita.
  const isTransfer = (item) =>
    Boolean(Number(item.is_patrimonial_transfer) || Number(categoryMap.get(String(item.category_id || ""))?.is_patrimonial_transfer));
  const visible = transactions.filter((item) => !item.is_ignored && !isTransfer(item) && item.status !== 'CANCELED');
  const transfers = transactions
    .filter((item) => !item.is_ignored && isTransfer(item) && item.status !== 'CANCELED' && item.payment_method !== 'CREDIT_CARD')
    .reduce(
      (acc, item) => {
        acc[item.type === "INCOME" ? "transfer_in" : "transfer_out"] += Number(item.amount || 0);
        return acc;
      },
      { transfer_out: 0, transfer_in: 0 },
    );
  const accountingVisible = visible.filter((item) => {
    const category = categoryMap.get(String(item.category_id || ""));
    return category?.investment_flow_type !== "INVESTMENT_OUT" && !['CREDIT_CARD','CASH'].includes(item.payment_method);
  });
  const totals = accountingVisible.reduce(
    (acc, item) => {
      const amount = Number(item.amount || 0) - (item.payment_method === 'MIXED' ? Number(item.cash_amount || 0) : 0);
      if (item.type === "INCOME") acc.income += amount;
      else acc.expense += amount;
      acc.balance = acc.income - acc.expense;
      return acc;
    },
    { income: 0, expense: 0, balance: 0, ...transfers },
  );
  const byMacro = new Map();
  accountingVisible
    .filter((item) => item.type === "EXPENSE")
    .forEach((item) => {
      const category = categoryMap.get(String(item.category_id || ""));
      const name = category?.macro_category || "Geral";
      const current = byMacro.get(name) || {
        macro_category: name,
        color: category?.macro_color || category?.color || "#999999",
        total: 0,
      };
      current.total += Number(item.amount || 0) - (item.payment_method === 'MIXED' ? Number(item.cash_amount || 0) : 0);
      byMacro.set(name, current);
    });
  const month_invested = visible
    .filter((item) => {
      const category = categoryMap.get(String(item.category_id || ""));
      return (
        Boolean(macroMap.get(category?.macro_category || "Geral")?.is_investment) &&
        category?.investment_flow_type === "INVESTMENT_IN"
      );
    })
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const month_withdrawn = visible
    .filter((item) => {
      const category = categoryMap.get(String(item.category_id || ""));
      return (
        Boolean(macroMap.get(category?.macro_category || "Geral")?.is_investment) &&
        category?.investment_flow_type === "INVESTMENT_OUT"
      );
    })
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  return {
    credit: creditSummary(transactions,categories),
    totals,
    transactions: transactions.slice(0, 20),
    recent_transactions: transactions.slice(0, 20),
    macro_distribution: [...byMacro.values()],
    investment_summary: {
      month_invested,
      month_withdrawn,
      month_net: Number((month_invested - month_withdrawn).toFixed(2)),
    },
  };
};

const localBudgetActuals = async (month, groups) => {
  const [transactions, categories] = await Promise.all([
    financeRepository.getTransactions({ month }), financeRepository.getCategories(),
  ]);
  const categoryById = new Map(categories.map((category) => [String(category.id || category.local_id), category]));
  const eligible = transactions.filter((item) => !item.is_ignored && !Number(item.is_patrimonial_transfer));
  return groups.map((group) => ({
    ...group,
    actual_amount: eligible.reduce((total, item) => {
      const category = categoryById.get(String(item.category_id || ""));
      return category && category.macro_category === group.macro_category && category.type === item.type ? total + Number(item.amount || 0) : total;
    }, 0),
    items: (group.items || []).map((budget) => ({
      ...budget,
      actual_amount: eligible.reduce((total, item) => String(item.category_id) === String(budget.category_id) && item.type === budget.type ? total + Number(item.amount || 0) : total, 0),
    })),
  }));
};

export const financeService = {
  async getGenosPairingAccess() {
    const isCurrent = captureSyncSession();
    const result = await api.get('/finance/genos/access');
    assertSyncSession(isCurrent);
    return result;
  },
  async createGenosPairing() {
    const isCurrent = captureSyncSession();
    const result = await api.post('/finance/genos/pair', {});
    assertSyncSession(isCurrent);
    return result;
  },
  async listPaymentReviews(params) {
    const isCurrent = captureSyncSession();
    const local = await financeRepository.getTransactions(params);
    const pending = local.filter((t) => t.pending_sync);
    try {
      const {data} = await api.get('/finance/transactions',{params:{...params,payment_review:true,limit:100}});
      assertSyncSession(isCurrent);
      const ids = new Set((await financeRepository.getPendingTransactions()).map((t)=>String(t.id)));
      return response([...pending.filter((t)=>t.payment_review_reason && !t.is_ignored && t.status !== 'CANCELED'),...requireSyncArray(data).filter((t)=>!ids.has(String(t.id)) && !t.is_ignored && t.status !== 'CANCELED')].slice(0,100));
    } catch { return response(local.filter((t)=>t.payment_review_reason && !t.is_ignored && t.status !== 'CANCELED').slice(0,100)); }
  },
  async getCreditCards() {
    const isCurrent = captureSyncSession();
    try {
      const {data} = await api.get('/finance/credit-cards');
      assertSyncSession(isCurrent);
      await financeRepository.setCreditCards(requireSyncArray(data));
    } catch { /* Local registry remains available offline. */ }
    return response(await financeRepository.getCreditCards());
  },
  async saveCreditCard(id, data) {
    const local = await financeRepository.saveLocalCreditCard(id,toPlain(data));
    const clean = toPlain(data);
    if (!id) clean.client_id = local.client_id;
    const {synced} = await enqueue(id ? 'UPDATE_FINANCE_CREDIT_CARD' : 'CREATE_FINANCE_CREDIT_CARD', {id,local_id:local.local_id,data:clean}, {waitForSync:false});
    return {...response(local),synced};
  },
  async reviewPaymentOrigins(transaction_ids) { return api.post('/finance/ai/payment-origins',{transaction_ids}); },
  async getDashboard(params = {}) {
    const isCurrent = captureSyncSession();
    try {
      if ((await financeRepository.getPendingTransactions()).length) return response(await localDashboard(params.month));
      const result = await api.get("/finance/dashboard", { params });
      assertSyncSession(isCurrent);
      const recentTransactions = Array.isArray(result.data.transactions)
        ? result.data.transactions
        : Array.isArray(result.data.recent_transactions)
          ? result.data.recent_transactions
          : [];

      return response({
        ...result.data,
        transactions: recentTransactions,
        recent_transactions: recentTransactions,
      });
    } catch {
      return response(await localDashboard(params.month));
    }
  },

  async getInvestments(params = {}) {
    const isCurrent = captureSyncSession();
    try {
      if ((await financeRepository.getPendingTransactions()).length) return response(await financeRepository.getInvestmentsSummary(params));
      const result = await api.get("/finance/investments", { params });
      assertSyncSession(isCurrent);
      requireSyncArray(result.data.goals);
      requireSyncArray(result.data.events);
      await financeRepository.setInvestmentGoals(result.data.goals);
      assertSyncSession(isCurrent);
      await financeRepository.setInvestmentEvents(result.data.events);
      const [goals, events] = await Promise.all([
        financeRepository.getInvestmentGoals(),
        financeRepository.getInvestmentEvents(),
      ]);
      return response({ ...result.data, goals, events });
    } catch {
      return response(await financeRepository.getInvestmentsSummary(params));
    }
  },

  async listTransactions(params = {}) {
    const isCurrent = captureSyncSession();
    try {
      const requestedLimit = Number(params.limit || 0);
      const requestedOffset = Number(params.offset || 0);
      const chunkLimit = 250;

      let items = [];

      if (requestedLimit > chunkLimit) {
        let offset = requestedOffset;
        let remaining = requestedLimit;

        while (remaining > 0) {
          const currentLimit = Math.min(chunkLimit, remaining);
          const result = await api.get("/finance/transactions", {
            params: {
              ...params,
              limit: currentLimit,
              offset,
            },
          });
          assertSyncSession(isCurrent);
          const chunkItems = requireSyncArray(result.data);
          items = items.concat(chunkItems);

          if (chunkItems.length < currentLimit) {
            break;
          }

          offset += currentLimit;
          remaining -= currentLimit;
        }
      } else {
        const result = await api.get("/finance/transactions", { params });
        assertSyncSession(isCurrent);
        items = requireSyncArray(result.data);
      }

      await financeRepository.setTransactions(items, params);
      return response(await financeRepository.getTransactions(params));
    } catch (error) {
      return { ...response(await financeRepository.getTransactions(params)), serverError: error.response?.status >= 500 };
    }
  },

  async createTransaction(data, options) {
    const cleanData = toPlain(data);
    cleanData.client_id ||= crypto.randomUUID();
    const local = await financeRepository.createLocalTransaction(cleanData);
    const { synced } = await enqueue("CREATE_FINANCE_TRANSACTION", { local_id: local.local_id, data: cleanData }, options);
    return { ...response(local), synced };
  },

  async createTransactionsBatch(transactions) {
    const {receiptService} = await import('@/services/receiptService');
    await receiptService.queueImports(toPlain(transactions, []));
    await syncService.processSyncQueue();
    return response(transactions);
  },

  async updateTransaction(id, data, options) {
    const cleanData = toPlain(data);
    const local = await financeRepository.updateLocalTransaction(id, cleanData);
    const { synced } = await enqueue("UPDATE_FINANCE_TRANSACTION", { id, local_id: local.local_id, data: cleanData }, options);
    return { ...response(local), synced };
  },

  async moveTransactions(transactions, referenceMonth) {
    const rows = await financeRepository.moveTransactionsToMonth(transactions.map((item) => item.local_id), referenceMonth, useAuthStore().user?.id);
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      navigator.serviceWorker.getRegistration().then((registration) => registration?.sync?.register('kadem-personal-sync')).catch(() => {});
    }
    const synced = syncService.processSyncQueue();
    return { ...response(rows), synced };
  },

  async deleteTransaction(id) {
    const local = await financeRepository.deleteLocalTransaction(id);
    if (local) {
      const isLocalOnly = !local.id || !Number.isFinite(Number(local.id));
      if (isLocalOnly) {
        const tasks = await syncQueueRepository.getPendingTasks();
        for (const task of tasks) {
          if (task.type === "CREATE_FINANCE_TRANSACTION" && task.payload.local_id === local.local_id) {
            await syncQueueRepository.deleteTask(task.id);
          } else if (task.type === "UPDATE_FINANCE_TRANSACTION" && task.payload.local_id === local.local_id) {
            await syncQueueRepository.deleteTask(task.id);
          } else if (task.type === "CREATE_FINANCE_TRANSACTIONS_BATCH" && task.payload.local_ids) {
            const index = task.payload.local_ids.indexOf(local.local_id);
            if (index !== -1) {
              task.payload.local_ids.splice(index, 1);
              if (Array.isArray(task.payload.transactions)) {
                task.payload.transactions.splice(index, 1);
              }
              if (task.payload.local_ids.length === 0) {
                await syncQueueRepository.deleteTask(task.id);
              } else {
                await syncQueueRepository.updateTask(task.id, { payload: task.payload });
              }
            }
          }
        }
      } else {
        await enqueue("DELETE_FINANCE_TRANSACTION", {
          id: local.id,
          server_id: local.id,
          local_id: local.local_id,
        });
      }
    }
    return response(null);
  },

  async getCategories() {
    const isCurrent = captureSyncSession();
    try {
      const result = await api.get("/finance/categories");
      assertSyncSession(isCurrent);
      requireSyncArray(result.data);
      const deletedIds = await pendingDeleteServerIds("DELETE_FINANCE_CATEGORY");
      assertSyncSession(isCurrent);
      await financeRepository.setCategories(withoutPendingDeletes(result.data, deletedIds));
      return response(await financeRepository.getCategories());
    } catch {
      return response(await financeRepository.getCategories());
    }
  },

  async getMacroCategories() {
    const isCurrent = captureSyncSession();
    try {
      const result = await api.get("/finance/macro-categories");
      assertSyncSession(isCurrent);
      requireSyncArray(result.data);
      const deletedIds = await pendingDeleteServerIds("DELETE_FINANCE_MACRO_CATEGORY");
      assertSyncSession(isCurrent);
      await financeRepository.setMacroCategories(withoutPendingDeletes(result.data, deletedIds));
      return response(await financeRepository.getMacroCategories());
    } catch {
      return response(await financeRepository.getMacroCategories());
    }
  },

  // Macro e categoria seguem o mesmo contrato dos lancamentos: a escrita local ja aconteceu quando a chamada
  // volta e `synced` e a promessa do envio. Quem passa `{ waitForSync: false }` fecha o modal na hora e espera
  // `synced` em segundo plano; sem opcao, o comportamento antigo (aguardar o servidor) continua.
  async createMacroCategory(data, options) {
    const cleanData = toPlain(data);
    const local = await financeRepository.createLocalMacroCategory(cleanData);
    const { synced } = await enqueue("CREATE_FINANCE_MACRO_CATEGORY", { local_id: local.local_id, data: cleanData }, options);
    return { ...response(local), synced };
  },

  async updateMacroCategory(id, data, options) {
    const cleanData = toPlain(data);
    const current = findLocalMacro(await financeRepository.getMacroCategories(), id);
    const local = await financeRepository.updateLocalMacroCategory(id, cleanData);
    if (!local) throw new Error("Macro categoria local não encontrada.");
    const shouldEnqueueUpdate = await preparePendingMacroUpdate(current, local, cleanData);
    let synced;
    if (shouldEnqueueUpdate) {
      ({ synced } = await enqueue("UPDATE_FINANCE_MACRO_CATEGORY", {
        id,
        local_id: local.local_id,
        data: cleanData,
      }, options));
    } else {
      synced = syncService.processSyncQueue();
      if (options?.waitForSync !== false) await synced;
    }
    return { ...response(local), synced };
  },

  async deleteMacroCategory(id) {
    const requestedServerId = entityServerId(id);
    const local = await financeRepository.deleteLocalMacroCategory(id);
    if (local) {
      await removeDeletedMacroReferencesFromQueue(local);
      const serverId = requestedServerId || entityServerId(local.id, local.server_id);
      if (serverId) {
        await enqueue("DELETE_FINANCE_MACRO_CATEGORY", {
          id: serverId,
          server_id: serverId,
          local_id: local.local_id,
        });
      }
    } else if (requestedServerId) {
      await enqueue("DELETE_FINANCE_MACRO_CATEGORY", {
        id: requestedServerId,
        server_id: requestedServerId,
        local_id: null,
      });
    }
    return response(null);
  },

  async createInvestmentGoal(data) {
    const cleanData = toPlain(data);
    const local = await financeRepository.createLocalInvestmentGoal(cleanData);
    await enqueue("CREATE_FINANCE_INVESTMENT_GOAL", { local_id: local.local_id, data: cleanData });
    return response(local);
  },

  async updateInvestmentGoal(id, data) {
    const cleanData = toPlain(data);
    const local = await financeRepository.updateLocalInvestmentGoal(id, cleanData);
    await enqueue("UPDATE_FINANCE_INVESTMENT_GOAL", {
      id,
      local_id: local.local_id,
      data: cleanData,
    });
    return response(local);
  },

  async deleteInvestmentGoal(id) {
    const local = await financeRepository.archiveLocalInvestmentGoal(id);
    if (local) {
      const isLocalOnly = !local.id || !Number.isFinite(Number(local.id));
      if (isLocalOnly) {
        const tasks = await syncQueueRepository.getPendingTasks();
        await removePendingEntityTasks(
          tasks,
          ["CREATE_FINANCE_INVESTMENT_GOAL", "UPDATE_FINANCE_INVESTMENT_GOAL"],
          local.local_id,
        );
      } else {
        await enqueue("DELETE_FINANCE_INVESTMENT_GOAL", {
          id: local.id,
          server_id: local.id,
          local_id: local.local_id,
        });
      }
    }
    return response(null);
  },

  async createInvestmentEvent(data) {
    const cleanData = toPlain(data);
    const local = await financeRepository.createLocalInvestmentEvent(cleanData);
    await enqueue("CREATE_FINANCE_INVESTMENT_EVENT", { local_id: local.local_id, data: cleanData });
    return response(local);
  },

  async updateInvestmentEvent(id, data) {
    const cleanData = toPlain(data);
    const local = await financeRepository.updateLocalInvestmentEvent(id, cleanData);
    await enqueue("UPDATE_FINANCE_INVESTMENT_EVENT", {
      id,
      local_id: local.local_id,
      data: cleanData,
    });
    return response(local);
  },

  async deleteInvestmentEvent(id) {
    const local = await financeRepository.deleteLocalInvestmentEvent(id);
    if (local) {
      const isLocalOnly = !local.id || !Number.isFinite(Number(local.id));
      if (isLocalOnly) {
        const tasks = await syncQueueRepository.getPendingTasks();
        await removePendingEntityTasks(
          tasks,
          ["CREATE_FINANCE_INVESTMENT_EVENT", "UPDATE_FINANCE_INVESTMENT_EVENT"],
          local.local_id,
        );
      } else {
        await enqueue("DELETE_FINANCE_INVESTMENT_EVENT", {
          id: local.id,
          server_id: local.id,
          local_id: local.local_id,
        });
      }
    }
    return response(null);
  },

  async getInvestmentRates(params = {}) {
    try {
      const result = await api.get("/finance/investments/rates", { params });
      return response(result.data);
    } catch {
      return response({ updated_at: new Date().toISOString(), rates: [] });
    }
  },

  async createCategory(data, options) {
    const cleanData = toPlain(data);
    const local = await financeRepository.createLocalCategory(cleanData);
    const { synced } = await enqueue("CREATE_FINANCE_CATEGORY", { local_id: local.local_id, data: cleanData }, options);
    return { ...response(local), synced };
  },

  async updateCategory(id, data, options) {
    const cleanData = toPlain(data);
    const local = await financeRepository.updateLocalCategory(id, cleanData);
    const { synced } = await enqueue("UPDATE_FINANCE_CATEGORY", { id, local_id: local.local_id, data: cleanData }, options);
    return { ...response(local), synced };
  },

  async deleteCategory(id) {
    const requestedServerId = entityServerId(id);
    const local = await financeRepository.deleteLocalCategory(id);
    if (local) {
      await removeDeletedCategoryReferencesFromQueue(local);
      const serverId = requestedServerId || entityServerId(local.id, local.server_id);
      const relatedIds = (local.deleted_categories || [])
        .map((category) => entityServerId(category.server_id, category.id))
        .filter((relatedId) => relatedId && relatedId !== serverId);
      if (serverId) {
        await enqueue("DELETE_FINANCE_CATEGORY", {
          id: serverId,
          server_id: serverId,
          local_id: local.local_id,
          related_ids: [...new Set(relatedIds)],
        });
      }
    } else if (requestedServerId) {
      await enqueue("DELETE_FINANCE_CATEGORY", {
        id: requestedServerId,
        server_id: requestedServerId,
        local_id: null,
      });
    }
    return response(null);
  },

  async getBudgets(params = {}) {
    const isCurrent = captureSyncSession();
    let groups;
    try {
      const result = await api.get("/finance/budgets", { params });
      assertSyncSession(isCurrent);
      await financeRepository.setBudgetGroups(params.month, requireSyncArray(result.data));
      groups = result.data;
    } catch {
      groups = await financeRepository.getBudgetGroups(params.month);
    }
    if ((await financeRepository.getPendingTransactions()).some((t) => t.reference_month)) groups = await localBudgetActuals(params.month, groups);
    return response(groups);
  },

  async saveBudgets(data) {
    const cleanData = toPlain(data, { groups: [] });
    const local = await financeRepository.replaceLocalBudgetGroups(cleanData.month, cleanData.groups || []);
    await enqueue("SAVE_FINANCE_BUDGETS", {
      month: cleanData.month,
      groups: cleanData.groups || [],
    });
    return response(local);
  },

  getConnectToken() {
    return api.post("/finance/open-finance/connect-token");
  },
  getPersonalConnectionStatus() {
    return api.get("/finance/open-finance/personal");
  },
  connectPersonal() {
    return waitForOpenFinance(
      api.post("/finance/open-finance/personal", { async: true }),
      captureSyncSession(),
    );
  },
  async getConnections() {
    const isCurrent = captureSyncSession();
    try {
      const result = await api.get("/finance/open-finance/connections");
      assertSyncSession(isCurrent);
      await financeRepository.setConnections(requireSyncArray(result.data));
      return result;
    } catch {
      return response(await financeRepository.getConnections());
    }
  },
  saveConnection(data) {
    return api.post("/finance/open-finance/connections", data);
  },
  deleteConnection(itemId) {
    return api.delete(`/finance/open-finance/connections/${itemId}`);
  },
  syncConnections(data = {}) {
    return waitForOpenFinance(
      api.post("/finance/open-finance/sync", { ...data, async: true }),
      captureSyncSession(),
    );
  },
  async syncOpenFinanceOnEntry() {
    const isCurrent = captureSyncSession();
    const status = await financeService.getPersonalConnectionStatus();
    if (!isCurrent() || !status.data?.enabled) return;

    const { data } = await api.get("/finance/open-finance/connections");
    if (!isCurrent() || !requireSyncArray(data).length) return;

    await syncService.processSyncQueue();
    if (!isCurrent()) return;

    await financeService.syncConnections();
    if (isCurrent()) window.dispatchEvent(new Event("nexo-open-finance-synced"));
  },
  autoCategorize(data = {}) {
    return api.post("/finance/ai/categorize", data);
  },
  generateBudgetPlan(data) {
    return api.post("/finance/ai/budget-plan", data);
  },
  getBudgetPlanJob(jobId) {
    return api.get(`/finance/ai/budget-plan/${jobId}`);
  },
  getInsights(params) {
    return api.get("/finance/ai/insights", { params });
  },
  async getUsage() {
    try {
      return await api.get("/finance/ai/usage");
    } catch {
      return response({});
    }
  },
  analyzeCsvSchema(data) {
    return api.post("/finance/ai/analyze-csv-schema", data);
  },
};
