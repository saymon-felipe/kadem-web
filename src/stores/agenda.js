import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/plugins/api";
import { agendaRepository } from "@/services/localData/agendaRepository";
import { syncService } from "@/services/syncService";
import {
  AGENDA_LEADS, AGENDA_TYPES, agendaOccursOn, browserTimezone, checklistCheckKey,
  dayKeyInTimezone, instantInTimezone, toAgendaItem,
} from "@/utils/agendaCalendar";
import { captureSyncSession, assertSyncSession } from "@/utils/syncState";

const now = () => new Date().toISOString();
const localKey = () => "agenda-" + (crypto.randomUUID?.() || Date.now() + "-" + Math.random());
const MAX_DURATION_MS = 366 * 24 * 60 * 60 * 1000;

function normalizeRepeat(repeat, firstDay, fallback = null) {
  const frequency = repeat?.frequency || fallback;
  if (!frequency) return null;
  const weekdays = [...new Set(repeat?.weekdays || [])];
  if (frequency === "weekly" && !weekdays.length) throw new Error("Escolha os dias da semana.");
  const until = repeat?.until || null;
  if (until && until < firstDay) throw new Error("A repetição deve terminar na data inicial ou depois.");
  return { frequency, ...(frequency === "weekly" ? { weekdays } : {}), until };
}

function normalizeChecklist(data, firstDay) {
  const tasks = data.tasks || [];
  if (!tasks.length || tasks.length > 50) throw new Error("Adicione de 1 a 50 tarefas à checklist.");
  return {
    repeat: normalizeRepeat(data.repeat, firstDay),
    tasks: tasks.map((task) => {
      const title = task.title.trim();
      const time = task.time || null;
      const lead = task.lead === "" || task.lead == null ? null : Number(task.lead);
      if (!title) throw new Error("Dê um nome a cada tarefa.");
      if (lead != null && (!time || !AGENDA_LEADS.includes(lead))) throw new Error(`Informe o horário para lembrar de “${title}”.`);
      return { id: task.id, title, time, lead };
    }),
  };
}

// O formulário trabalha com datas/horas locais; o armazenamento e a API usam instantes ISO.
// Compromissos de dia inteiro chegam como `start_day`/`end_day` (AAAA-MM-DD, fim inclusivo).
function normalizeInput(data) {
  const title = String(data.title || "").trim();
  if (!title) throw new Error("Informe o título do compromisso.");
  if (title.length > 200) throw new Error("O título deve ter no máximo 200 caracteres.");

  let start;
  let end;
  const kind = Object.hasOwn(AGENDA_TYPES, data.kind) ? data.kind : "appointment";
  const zone = data.timezone || browserTimezone();
  const allDay = kind === "checklist" || (kind !== "reminder" && Boolean(data.all_day));
  if (allDay) {
    const lastDay = kind === "checklist" ? data.start_day : data.end_day || data.start_day;
    const afterEnd = new Date(Date.parse(lastDay + "T00:00:00Z") + 86400000);
    start = instantInTimezone(data.start_day + "T00:00", zone);
    end = Number.isFinite(afterEnd.getTime()) ? instantInTimezone(afterEnd.toISOString().slice(0, 10) + "T00:00", zone) : afterEnd;
  } else {
    const instant = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
      ? instantInTimezone(value, zone)
      : new Date(value);
    start = instant(data.start_at);
    end = kind === "reminder" ? start : instant(data.end_at || data.start_at);
  }
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new Error("Informe uma data e hora válidas.");
  if (end < start) throw new Error("O fim do compromisso deve ser depois do início.");
  if (end - start > MAX_DURATION_MS) throw new Error("O compromisso pode durar no máximo um ano.");

  const firstDay = dayKeyInTimezone(start, zone);
  let details = {};
  if (kind === "checklist") details = normalizeChecklist(data, firstDay);
  if (kind === "recurring") details = { repeat: normalizeRepeat(data.repeat, firstDay, "daily") };
  if (kind === "reminder") details = { lead: Number(data.lead || 0) };
  return {
    title,
    description: String(data.description || "").trim().slice(0, 4000),
    location: String(data.location || "").trim().slice(0, 255),
    start_at: start.toISOString(),
    end_at: end.toISOString(),
    all_day: allDay,
    timezone: zone,
    kind,
    details,
  };
}

export const useAgendaStore = defineStore("agenda", () => {
  const records = ref([]);
  const isLoading = ref(false);
  const error = ref("");
  const googleStatus = ref(null);
  const googleBusy = ref(false);
  let loadGeneration = 0;

  function clearState() {
    loadGeneration++;
    records.value = [];
    error.value = "";
    isLoading.value = false;
    googleStatus.value = null;
    googleBusy.value = false;
  }

  // Os compromissos com origem "health" existem só para levar os agendamentos do Health ao Google (o servidor os
  // mantém); aqui o Health é exibido pela projeção em `healthItems`, que mostra também atrasados, feitos e repetições.
  const events = computed(() => records.value.filter((record) => !record.deleted_at && record.source !== "health" && record.kind !== "checklist_check"));
  const items = computed(() => events.value.map(toAgendaItem));
  const checklistChecks = computed(() => new Set(records.value
    .filter((record) => !record.deleted_at && record.kind === "checklist_check" && record.details.checked)
    .map((record) => record.local_key)));

  function currentUserId() {
    const authStore = useAuthStore();
    if (!authStore.user?.id) throw new Error("Entre na sua conta para acessar a agenda.");
    return String(authStore.user.id);
  }

  async function persist(record, { background = false } = {}) {
    const session = captureSyncSession();
    const raw = { ...record, user_id: currentUserId(), pending_sync: true, deleted_at: null };
    const saved = JSON.parse(JSON.stringify(raw));
    const normalized = await agendaRepository.savePendingEvent(saved);
    assertSyncSession(session);
    const index = records.value.findIndex((item) => item.local_key === normalized.local_key);
    if (index === -1) records.value.push(normalized);
    else records.value.splice(index, 1, normalized);
    const sync = syncService.processSyncQueue();
    if (background) sync.catch(() => {});
    else await sync;
    return normalized;
  }

  // Lê o Dexie e depois deixa a fila enviar o que está pendente e baixar o delta (Google e outros dispositivos).
  async function loadEvents({ silent = false } = {}) {
    const sessionIsCurrent = captureSyncSession();
    const generation = ++loadGeneration;
    const isCurrent = () => sessionIsCurrent() && generation === loadGeneration;
    if (!silent) isLoading.value = true;
    error.value = "";
    try {
      const userId = currentUserId();
      const local = await agendaRepository.getEvents(userId);
      if (!isCurrent()) return;
      records.value = local;
      await syncService.processSyncQueue();
      if (!isCurrent()) return;
      records.value = await agendaRepository.getEvents(userId);
    } catch (loadError) {
      if (!isCurrent()) return;
      error.value = loadError.message || "Não foi possível abrir a agenda.";
      throw loadError;
    } finally {
      if (isCurrent()) isLoading.value = false;
    }
  }

  // Leitura somente do Dexie (sem rede nem fila), para quem precisa responder na hora (ex.: Genos).
  async function loadLocalEvents() {
    const sessionIsCurrent = captureSyncSession();
    const generation = loadGeneration;
    const local = await agendaRepository.getEvents(currentUserId());
    if (sessionIsCurrent() && generation === loadGeneration && (!isLoading.value || !records.value.length)) records.value = local;
    return local;
  }

  async function createEvent(data) {
    const timestamp = now();
    return persist({ local_key: localKey(), source: "manual", created_at: timestamp, ...normalizeInput(data) });
  }

  async function updateEvent(event, data) {
    const current = records.value.find((record) => record.local_key === event?.local_key);
    if (!current) throw new Error("Este compromisso não existe mais.");
    const kind = current.kind || "appointment";
    const input = {
      repeat: current.details?.repeat,
      tasks: current.details?.tasks,
      lead: current.details?.lead,
      ...data,
      kind,
    };
    return persist({ ...current, ...normalizeInput(input) });
  }

  async function setChecklistCheck(event, day, taskId, checked) {
    const checklist = events.value.find((record) => record.local_key === event?.local_key);
    if (checklist?.kind !== "checklist" || !checklist.details.tasks.some((task) => task.id === taskId)
      || !agendaOccursOn(dayKeyInTimezone(checklist.start_at, checklist.timezone), day, checklist.details.repeat)) {
      throw new Error("Esta tarefa não está disponível na checklist deste dia.");
    }
    const key = checklistCheckKey(checklist.local_key, day, taskId);
    const current = records.value.find((record) => record.local_key === key);
    const date = day + "T00:00:00.000Z";
    return persist({
      ...current,
      local_key: key,
      source: "manual",
      kind: "checklist_check",
      title: checklist.title,
      start_at: date,
      end_at: date,
      all_day: false,
      timezone: "UTC",
      created_at: current?.created_at || now(),
      details: { checklist_key: checklist.local_key, day, task_id: taskId, checked },
    }, { background: true });
  }

  async function deleteEvent(event) {
    const current = records.value.find((record) => record.local_key === event?.local_key);
    if (!current) return;
    const session = captureSyncSession();
    await agendaRepository.deletePendingEvent(currentUserId(), current.local_key);
    assertSyncSession(session);
    records.value = records.value.filter((record) => record.local_key !== current.local_key);
    await syncService.processSyncQueue();
  }

  // --- Google Agenda ---

  async function loadGoogleStatus() {
    const isCurrent = captureSyncSession();
    try {
      const response = await api.get("/agenda/google/status", { timeout: 15000 });
      assertSyncSession(isCurrent);
      googleStatus.value = response.data;
    } catch {
      // Sem rede a agenda segue funcionando; o painel só não mostra o estado da conexão.
    }
    return googleStatus.value;
  }

  async function runGoogleAction(action, { silent = false } = {}) {
    if (!silent) googleBusy.value = true;
    try {
      return await action();
    } finally {
      if (!silent) googleBusy.value = false;
    }
  }

  const connectGoogle = () =>
    runGoogleAction(async () => {
      const response = await api.post("/agenda/google/connect", null, { timeout: 15000 });
      window.location.assign(response.data.url);
    });

  // `full` refaz a janela completa (botão "Sincronizar agora"); a atualização automática é incremental e silenciosa.
  const syncGoogle = ({ full = true, silent = false } = {}) =>
    runGoogleAction(async () => {
      const response = await api.post("/agenda/google/sync", { full }, { timeout: 60000 });
      googleStatus.value = response.data;
      await loadEvents({ silent: true });
      return response.data;
    }, { silent });

  const disconnectGoogle = () =>
    runGoogleAction(async () => {
      const response = await api.delete("/agenda/google", { timeout: 15000 });
      googleStatus.value = response.data;
      await loadEvents({ silent: true });
      return response.data;
    });

  return {
    records,
    events,
    items,
    checklistChecks,
    setChecklistCheck,
    isLoading,
    error,
    googleStatus,
    googleBusy,
    clearState,
    loadEvents,
    loadLocalEvents,
    createEvent,
    updateEvent,
    deleteEvent,
    loadGoogleStatus,
    connectGoogle,
    syncGoogle,
    disconnectGoogle,
  };
});
