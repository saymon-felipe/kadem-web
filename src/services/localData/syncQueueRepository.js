import { db, runDbOperation } from "../../db";

export const syncQueueRepository = {
  async getPendingTasks() {
    return runDbOperation(async () => {
      const now = Date.now();
      const tasks = await db.syncQueue.orderBy("timestamp").toArray();
      return tasks.filter((task) => {
        const status = task.status || "PENDING";
        const nextAttemptAt = task.next_attempt_at || task.timestamp;
        const nextAttemptTime =
          typeof nextAttemptAt === "number" ? nextAttemptAt : Date.parse(nextAttemptAt);

        return (
          ["PENDING", "RETRY"].includes(status)
          && (!nextAttemptAt || !Number.isFinite(nextAttemptTime) || nextAttemptTime <= now)
        );
      });
    }, {
      userMessage: "Não foi possível ler a fila de sincronização offline deste navegador.",
    });
  },
  async getPendingTasksByType(type) {
    const tasks = await this.getPendingTasks();
    return tasks.filter((task) => task.type === type);
  },
  async reviveFailedTasks(type, predicate = () => true) {
    return runDbOperation(async () => {
      const failedTasks = await db.syncQueue.where("type").equals(type).toArray();
      const recoverable = failedTasks.filter(
        (task) => task.status === "FAILED" && predicate(task),
      );
      const retryAt = new Date().toISOString();
      await Promise.all(
        recoverable.map((task) =>
          db.syncQueue.update(task.id, {
            status: "PENDING",
            retry_count: 0,
            next_attempt_at: retryAt,
            last_error: null,
          }),
        ),
      );
      return recoverable.length;
    }, {
      userMessage: "Não foi possível recuperar tarefas antigas de sincronização.",
    });
  },
  async addSyncQueueTask(task) {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      navigator.serviceWorker.getRegistration().then(registration => registration?.sync?.register('kadem-personal-sync')).catch(() => {});
    }
    return runDbOperation(async () => {
      const timestamp = task.timestamp || new Date().toISOString();
      const idempotency_key =
        task.idempotency_key || crypto.randomUUID?.() || `${task.type}-${timestamp}-${Math.random()}`;
      const task_with_defaults = {
        ...task,
        timestamp,
        idempotency_key,
        retry_count: task.retry_count || 0,
        status: task.status || "PENDING",
        next_attempt_at: task.next_attempt_at || timestamp,
        last_error: task.last_error || null,
      };

      if (task_with_defaults.compact_key) {
        const existing = await db.syncQueue
          .where("compact_key")
          .equals(task_with_defaults.compact_key)
          .filter((item) => ["PENDING", "RETRY"].includes(item.status || "PENDING"))
          .first();

        if (existing) {
          await db.syncQueue.update(existing.id, {
            ...task_with_defaults,
            id: existing.id,
            retry_count: 0,
            status: "PENDING",
            last_error: null,
          });
          return existing.id;
        }
      }

      return db.syncQueue.add(task_with_defaults);
    }, {
      userMessage: "Não foi possível gravar a fila de sincronização offline deste navegador.",
    });
  },
  async updateTask(task_id, updates) {
    return runDbOperation(() => db.syncQueue.update(task_id, updates), {
      userMessage: "Não foi possível atualizar a fila de sincronização offline deste navegador.",
    });
  },
  async deleteTask(taskId) {
    return runDbOperation(() => db.syncQueue.delete(taskId), {
      userMessage: "Não foi possível remover um item da fila de sincronização offline.",
    });
  },
  async deleteTasks(taskIds) {
    if (!taskIds || taskIds.length === 0) {
      return;
    }

    console.log(`[SyncQueue] Deletando ${taskIds.length} tarefas em lote.`);
    return runDbOperation(() => db.syncQueue.bulkDelete(taskIds), {
      userMessage: "Não foi possível limpar parte da fila de sincronização offline.",
    });
  },
  async clearSyncQueue({ preserveRadioInsights = false } = {}) {
    return runDbOperation(() => preserveRadioInsights
      ? db.syncQueue.filter(task => !['RADIO_REACTION', 'RADIO_GENRE', 'RADIO_LISTENING', 'UPSERT_PERSONAL_NOTE', 'DELETE_PERSONAL_NOTE'].includes(task.type)).delete()
      : db.syncQueue.clear(), {
      userMessage: "Não foi possível limpar a fila de sincronização offline deste navegador.",
    });
  },
};
