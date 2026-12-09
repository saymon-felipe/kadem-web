import { api } from "../plugins/api";
import {
  syncQueueRepository,
  userRepository,
  occupationRepository,
  medalRepository,
  projectRepository,
  kanbanRepository,
  accountsRepository,
  radioRepository,
  healthRepository,
  agendaRepository,
  notesRepository,
} from "./localData";

import { useProjectStore } from "../stores/projects";
import { useAuthStore } from "../stores/auth";
import { useUtilsStore } from "../stores/utils";
import { useRadioStore } from "../stores/radio";
import { useAppStore } from "../stores/app";
import { parse_srt } from "../utils/srt_parser";
import { apiServices } from "../plugins/apiServices";
import { db } from "../db";
import { radioInsightsRepository, isRadioInsightsTask, LISTENING_COUNTERS } from './localData/radioInsightsRepository';
import { reportAttachmentUpload, finishAttachmentUpload } from "./attachmentUploadProgress";
import { createPersonalSyncExecutor } from "./personalSyncExecutor";
const personalSync = createPersonalSyncExecutor({ api: { post: (...args) => api.post(...args), put: (...args) => api.put(...args), delete: (...args) => api.delete(...args) }, getUserId: () => useAuthStore().user?.id, syncReceipt: async (payload) => { const { receiptService } = await import("./receiptService"); await receiptService.sync(payload.local_key, payload.user_id); }, deleteReceipt: async (payload) => { const { receiptService } = await import("./receiptService"); await receiptService.syncDeletion(payload.local_key, payload.user_id); } });
import { captureSyncSession, requireSyncArray } from "../utils/syncState";

let isProcessing = false;
let rerunRequested = false;


// ============================================================================
// HELPERS & UTILS
// ============================================================================

/**
 * Utilitário para liberar a Thread Principal (UI)
 * Permite que o navegador renderize a tela entre tarefas pesadas.
 */
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Salva os dados do perfil recebidos do servidor no banco local.
 */
async function _saveServerData(apiUserData) {
  const authStore = useAuthStore();
  const { occupations, medals, ...profileData } = apiUserData;

  await userRepository.saveLocalUserProfile(profileData);
  await occupationRepository.mergeApiOccupations(occupations || []);
  await medalRepository.setLocalMedals(medals || []);

  const mergedOccupations = await occupationRepository.getLocalUserOccupations();
  const mergedMedals = await medalRepository.getLocalMedals();

  authStore.setUser({ ...profileData, occupations: mergedOccupations, medals: mergedMedals });
}

/**
 * Garante que temos um ID de projeto válido do servidor.
 */
const resolveServerProjectId = async (localProjectId) => {
  const numericLocalId = parseInt(localProjectId, 10);
  if (isNaN(numericLocalId)) return localProjectId;

  const localProject = await projectRepository.getLocalProject(numericLocalId);

  if (!localProject) return localProjectId;
  if (localProject.id) return localProject.id;

  throw new Error(`PROJECT_NOT_SYNCED: Aguardando ID do servidor para projeto local ${numericLocalId}`);
};

/**
 * Garante que temos um ID de playlist válido do servidor (Radio Flow).
 */
const resolveServerPlaylistId = async (localPlaylistId) => {
  const numericLocalId = parseInt(localPlaylistId, 10);
  if (isNaN(numericLocalId)) return localPlaylistId;

  const localPlaylist = await radioRepository.getLocalPlaylist(numericLocalId);

  if (!localPlaylist) return localPlaylistId;
  if (localPlaylist.id) return localPlaylist.id;

  throw new Error(`PLAYLIST_NOT_SYNCED: Aguardando ID do servidor para playlist local ${numericLocalId}`);
};

/**
 * Transforma um objeto plano em um array de alterações para Delta Sync.
 * Ignora chaves de controle interno.
 */
const buildChangesArray = (payload, timestamp) => {
  const changes = [];
  const ignoreKeys = [
    "id",
    "local_id",
    "localId",
    "project_id",
    "timestamp",
    "type",
    "entity_id",
    "playlist_id_is_server",
    "attachments",
  ];
  const changeTs = timestamp || new Date().toISOString();

  for (const key in payload) {
    if (ignoreKeys.includes(key)) continue;
    if (payload[key] !== undefined) {
      changes.push({
        field: key,
        value: payload[key],
        timestamp: changeTs,
      });
    }
  }
  return changes;
};

// ============================================================================
// BATCH PROCESSORS (Processamento em Lote)
// ============================================================================

async function processAccountsSync(accountTasks) {
  if (accountTasks.length === 0) return;

  const tasksByAccount = accountTasks.reduce((acc, task) => {
    const key = task.payload.id;
    if (!key) {
      console.warn(
        `[SyncService] Ignorando UPDATE_ACCOUNT para item local (${task.payload.localId}) sem ID de servidor.`,
      );
      return acc;
    }
    if (!acc[key]) acc[key] = [];
    acc[key].push(task);
    return acc;
  }, {});

  console.log(`[SyncService] Sincronizando mudanças para ${Object.keys(tasksByAccount).length} contas do cofre...`);

  for (const accountId of Object.keys(tasksByAccount)) {
    await delay(20);

    const tasksForThisAccount = tasksByAccount[accountId];
    const localId = tasksForThisAccount[0].payload.localId;

    const changes = tasksForThisAccount.map((task) => ({
      field: "data",
      value: task.payload.data,
      timestamp: task.timestamp,
    }));

    try {
      const response = await api.post(`/accounts/${accountId}/sync`, { changes });

      const accountToSave = {
        id: response.data.id,
        data: response.data.data,
        localId: localId,
      };

      await accountsRepository.saveLocalAccount(accountToSave);

      const taskIds = tasksForThisAccount.map((t) => t.id);
      await syncQueueRepository.deleteTasks(taskIds);

      console.log(`[SyncService] Conta ${accountId} (LocalID: ${localId}) sincronizada com sucesso.`);
    } catch (error) {
      console.error(`[SyncService] Falha ao sincronizar conta ${accountId}.`, error);
      if (error.response && error.response.status === 404) {
        console.warn(`[SyncService] Conta ${accountId} não encontrada (404). Limpando tarefas.`);
        const taskIds = tasksForThisAccount.map((t) => t.id);
        await syncQueueRepository.deleteTasks(taskIds);
      } else {
        throw error;
      }
    }
  }
}

async function processProfileSync(profileTasks) {
  if (profileTasks.length === 0) return;

  console.log(`[SyncService] Sincronizando ${profileTasks.length} mudanças de perfil...`);
  const changes = profileTasks.map((task) => task.payload);

  try {
    const response = await api.post("/users/profile/sync", { changes });
    await _saveServerData(response.data);

    const taskIds = profileTasks.map((t) => t.id);
    await syncQueueRepository.deleteTasks(taskIds);
    console.log(`[SyncService] Mudanças de perfil sincronizadas com sucesso.`);
  } catch (error) {
    console.error(`[SyncService] Falha ao sincronizar mudanças de perfil.`, error);
    throw error;
  }
}

async function processProjectSync(projectTasks) {
  if (projectTasks.length === 0) return;

  const tasksByProject = projectTasks.reduce((acc, task) => {
    const key = task.payload.project_id || `local_${task.payload.localId}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(task);
    return acc;
  }, {});

  console.log(`[SyncService] Sincronizando mudanças para ${Object.keys(tasksByProject).length} projetos...`);

  for (const projectKey of Object.keys(tasksByProject)) {
    await delay(20);

    const tasksForThisProject = tasksByProject[projectKey];
    const projectId = tasksForThisProject[0].payload.project_id;
    const localId = tasksForThisProject[0].payload.localId;

    if (!projectId) continue;

    const changes = tasksForThisProject.map((task) => ({
      field: task.payload.field,
      value: task.payload.value,
      timestamp: task.payload.timestamp,
    }));

    try {
      const response = await api.post(`/projects/${projectId}/sync`, { changes });

      const projectToSave = {
        ...response.data,
        localId: localId,
      };

      await projectRepository.saveLocalProject(projectToSave);

      const taskIds = tasksForThisProject.map((t) => t.id);
      await syncQueueRepository.deleteTasks(taskIds);

      console.log(`[SyncService] Projeto ${projectId} (LocalID: ${localId}) sincronizado com sucesso.`);
    } catch (error) {
      console.error(`[SyncService] Falha ao sincronizar projeto ${projectId}.`, error);
      if (error.response && error.response.status === 404) {
        console.warn(`[SyncService] Projeto ${projectId} não encontrado (404). Limpando tarefas.`);
        const taskIds = tasksForThisProject.map((t) => t.id);
        await syncQueueRepository.deleteTasks(taskIds);
      } else {
        throw error;
      }
    }
  }
}

// ============================================================================
// DOMAIN HANDLERS (Processadores por Módulo)
// ============================================================================

async function _handleProjectTask(task) {
  let serverId;
  switch (task.type) {
    case "CREATE_PROJECT":
      try {
        const { localId, ...projectData } = task.payload;
        const localProject = await projectRepository.getLocalProject(localId);
        if (!localProject || localProject.id) break;
        const response = await api.post("/projects", projectData);
        const serverProject = response.data.project;
        if (!serverProject?.id) throw new Error('Resposta inválida ao sincronizar projeto.');
        await projectRepository.saveLocalProject({
          ...localProject,
          ...serverProject,
          localId,
          is_synced: true,
        });

        const projectStore = useProjectStore();
        await projectStore._loadProjectsFromDB();
      } catch (error) {
        console.error(`[SyncService] Falha ao criar projeto na API:`, error);
        throw error;
      }
      break;

    case "DELETE_PROJECT":
      serverId = task.payload.id;
      if (serverId) {
        try {
          await api.delete(`/projects/${serverId}`);
        } catch (e) {
          if (e.response.status !== 404) throw e;
        }
      }
      break;

    case "REMOVE_PROJECT_MEMBER":
      await api.delete(`/projects/${task.payload.projectId}/members/${task.payload.targetUserId}`);
      break;

    case "REVOKE_PROJECT_INVITE": {
      const encodedEmail = encodeURIComponent(task.payload.targetEmail);
      await api.delete(`/projects/${task.payload.projectId}/invites/${encodedEmail}`);
      break;
    }
  }
}

async function resolveTaskParentId(parentLocalId) {
  if (parentLocalId == null) return null;
  const parent = await kanbanRepository.get_task_by_local_id(parentLocalId);
  if (!parent) return null; // Pai excluído localmente: a filha permanece independente.
  if (!parent.id) throw new Error('TASK_NOT_SYNCED: Aguardando tarefa pai.');
  return parent.id;
}

async function _handleKanbanTask(task) {
  let serverId, response;

  switch (task.type) {
    case "CREATE_COLUMN": {
      const serverProjId = await resolveServerProjectId(task.payload.project_id);
      const colPayload = {
        title: task.payload.title,
        type: task.payload.type || 'TODO',
        order: task.payload.order,
        project_id: serverProjId,
      };
      response = await api.post(`/kanban/columns`, colPayload);
      await kanbanRepository.setServerIdForColumn(task.entity_id, response.data.id);
      break;
    }

    case "UPDATE_COLUMN": {
      serverId = task.payload.id;
      if (!serverId) {
        const col = await kanbanRepository.get_column_by_local_id(task.entity_id);
        if (!col.id) throw new Error("COLUMN_NOT_SYNCED: Update em coluna sem ID server.");
        serverId = col.id;
      }

      // Delta Sync: Converte objeto em array changes
      const colChanges = ['title', 'type', 'order'].filter(field => task.payload[field] !== undefined)
        .map(field => ({ field, value: task.payload[field], timestamp: task.timestamp }));
      if (colChanges.length > 0) {
        await api.put(`/kanban/columns/${serverId}`, { changes: colChanges });
      }
      break;
    }

    case "DELETE_COLUMN":
      serverId = task.payload.id;
      if (serverId) {
        try {
          await api.delete(`/kanban/columns/${serverId}`);
        } catch (e) {
          if (e.response.status !== 404) throw e;
        }
      }
      break;

    case "REORDER_COLUMNS": {
      const pIdReorder = await resolveServerProjectId(task.payload.project_id);
      const colsOrder = [];
      for (const c of task.payload.columns_order) {
        let colServerId = c.id;
        if (!colServerId && c.local_id) {
          const localColumn = await kanbanRepository.get_column_by_local_id(c.local_id);
          colServerId = localColumn.id;
        }
        if (colServerId) colsOrder.push({ id: colServerId, order: c.order });
      }
      if (colsOrder.length) await api.post(`/kanban/projects/${pIdReorder}/reorder-columns`, { columns: colsOrder });
      break;
    }

    case "CREATE_TASK": {
      if (!await kanbanRepository.get_task_by_local_id(task.entity_id)) return;
      const tProjId = await resolveServerProjectId(task.payload.project_id);
      const parentCol = await kanbanRepository.get_column_by_local_id(task.payload.column_id);
      if (!parentCol || !parentCol.id) throw new Error("COLUMN_NOT_SYNCED: Coluna pai não sincronizada.");

      const taskPayload = { ...task.payload, project_id: tProjId, column_id: parentCol.id };
      taskPayload.parent_task_id = await resolveTaskParentId(task.payload.parent_task_local_id);
      delete taskPayload.parent_task_local_id;
      delete taskPayload.parent_link_timestamp;
      delete taskPayload.status;
      delete taskPayload.events;
      delete taskPayload.column_move_timestamp;
      response = await api.post(`/kanban/tasks`, taskPayload);
      await kanbanRepository.setServerIdForTask(task.entity_id, response.data.id);
      break;
    }

    case "UPDATE_TASK_PARENT": {
      const localTask = await kanbanRepository.get_task_by_local_id(task.entity_id);
      if (!localTask) return;
      if (!localTask.id) throw new Error("TASK_NOT_SYNCED: Aguardando tarefa para vincular.");
      const parentId = await resolveTaskParentId(task.payload.parent_task_local_id);
      await api.put(`/kanban/tasks/${localTask.id}`, {
        changes: [{ field: 'parent_task_id', value: parentId, timestamp: task.timestamp }],
      });
      break;
    }

    case "UPDATE_TASK": {
      if (!await kanbanRepository.get_task_by_local_id(task.entity_id)) return;
      delete task.payload.parent_task_local_id;
      delete task.payload.parent_task_id;
      delete task.payload.parent_link_timestamp;
      delete task.payload.status;
      delete task.payload.events;
      delete task.payload.column_move_timestamp;
      serverId = task.payload.id;
      if (task.payload.column_id) {
        const col = await kanbanRepository.get_column_by_local_id(task.payload.column_id);
        if (col && col.id) task.payload.column_id = col.id;
      }

      if (!serverId) {
        const t = await kanbanRepository.get_task_by_local_id(task.entity_id);
        serverId = t.id;
      }

      if (!serverId) {
        throw new Error("TASK_NOT_SYNCED: Update em tarefa sem ID server.");
      }

      const taskChanges = buildChangesArray(task.payload, task.timestamp);
      if (taskChanges.length > 0) {
        await api.put(`/kanban/tasks/${serverId}`, { changes: taskChanges });
      }
      break;
    }

    case "ADD_TASK_ATTACHMENT": {
      const attachment = await kanbanRepository.get_attachment_by_local_id(task.payload.attachment_local_id);
      if (!attachment) return;

      const parentTaskForAttachment = await kanbanRepository.get_task_by_local_id(attachment.task_local_id);
      if (!parentTaskForAttachment.id) throw new Error("TASK_NOT_SYNCED: Anexo aguardando Task.");
      if (!attachment.blob) throw new Error("ATTACHMENT_BLOB_MISSING");

      try {
        reportAttachmentUpload(attachment.local_id, 0, attachment.size_bytes || attachment.blob.size || 0);

        response = await api.post(`/kanban/tasks/${parentTaskForAttachment.id}/attachments`, attachment.blob, {
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Mime-Type": attachment.mime_type || "application/octet-stream",
            "X-File-Name": encodeURIComponent(attachment.name || "arquivo"),
            "X-File-Size": attachment.size_bytes || attachment.blob.size || 0,
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity,
          onUploadProgress: (progressEvent) => {
            reportAttachmentUpload(attachment.local_id, progressEvent.loaded, progressEvent.total || attachment.blob.size);
          },
        });

        await kanbanRepository.setServerDataForAttachment(attachment.local_id, response.data);
      } finally {
        finishAttachmentUpload(attachment.local_id);
      }
      break;
    }

    case "DELETE_TASK_ATTACHMENT":
      serverId = task.payload.id;
      if (!serverId && task.payload.local_id) {
        const localAttachment = await kanbanRepository.get_attachment_by_local_id(task.payload.local_id);
        serverId = localAttachment?.id;
      }
      if (serverId) {
        try {
          await api.delete(`/kanban/attachments/${serverId}`);
        } catch (e) {
          if (e.response?.status !== 404) throw e;
        }
      }
      break;

    case "DELETE_TASK":
      serverId = task.payload.id;
      if (serverId) {
        try {
          await api.delete(`/kanban/tasks/${serverId}`);
        } catch (e) {
          if (e.response.status !== 404) throw e;
        }
      }
      break;

    case "MOVE_TASK_LIST": {
      const targetColLocalId = task.payload.column_id;
      const targetCol = await kanbanRepository.get_column_by_local_id(targetColLocalId);

      if (!targetCol || !targetCol.id) {
        throw new Error("COLUMN_NOT_SYNCED: Tentativa de mover tarefas para coluna sem ID (Server).");
      }
      const serverColId = targetCol.id;
      const tasksToReorder = [];

      for (const t of task.payload.tasks) {
        const localTaskData = await kanbanRepository.get_task_by_local_id(t.local_id);
        if (!localTaskData) continue;
        const tServerId = t.id || localTaskData.id;

        if (tServerId) {
          tasksToReorder.push({
            id: tServerId,
            order: t.order,
          });
        } else {
          throw new Error('TASK_NOT_SYNCED: Aguardando tarefa para mover.');
        }
      }

      if (tasksToReorder.length > 0) {
        await api.post(`/kanban/columns/${serverColId}/reorder-tasks`, {
          tasks: tasksToReorder,
          timestamp: task.timestamp,
        });
      }
      break;
    }

    case "CREATE_TASK_COMMENT": {
      const localTask = await kanbanRepository.get_task_by_local_id(task.payload.task_local_id);
      if (!localTask.id) throw new Error("TASK_NOT_SYNCED: Comentário aguardando Task.");

      response = await api.post(`/kanban/tasks/${localTask.id}/comments`, {
        content: task.payload.content,
        created_at: task.payload.created_at,
      });
      const commentLocalId = task.payload.local_id || task.entity_id;
      await kanbanRepository.update_local_comment_state(task.payload.task_local_id, commentLocalId, {
        id: response.data.id,
      });
      break;
    }

    case "UPDATE_TASK_COMMENT": {
      const lTaskUpd = await kanbanRepository.get_task_by_local_id(task.payload.task_local_id);
      if (!lTaskUpd) return;
      const commToUpdate = lTaskUpd.comments.find((c) => c.local_id === task.payload.comment_local_id);
      if (commToUpdate && !commToUpdate.id) throw new Error("COMMENT_NOT_SYNCED: Edição aguardando ID do servidor.");
      if (!commToUpdate) return;

      await api.put(`/kanban/comments/${commToUpdate.id}`, { content: task.payload.content });
      break;
    }

    case "DELETE_TASK_COMMENT":
      serverId = task.payload.server_id;
      if (serverId) {
        try {
          await api.delete(`/kanban/comments/${serverId}`);
        } catch (error) {
          if (error.response && error.response.status === 404) return;
          throw error;
        }
      }
      break;

    case "TOGGLE_COMMENT_LIKE": {
      const lTaskLike = await kanbanRepository.get_task_by_local_id(task.payload.task_local_id);
      if (!lTaskLike) return;
      const targetComment = lTaskLike.comments.find((c) => c.local_id === task.payload.comment_local_id);
      if (!targetComment.id) throw new Error("COMMENT_NOT_SYNCED: Like aguardando comentário.");
      try {
        await api.post(`/kanban/comments/${targetComment.id}/like`);
      } catch (e) {
        if (e.response.status !== 404) throw e;
      }
      break;
    }
  }
}

async function _handleRadioTask(task) {
  let serverId, response;

  switch (task.type) {
    case "CREATE_PLAYLIST": {
      const { localId, ...playlistData } = task.payload;
      response = await api.post("/radio/playlists", playlistData);
      const serverData = response.data;

      await radioRepository.updateLocalPlaylist(localId, {
        id: serverData.id,
        updated_at: serverData.updated_at,
      });
      break;
    }

    case "DELETE_PLAYLIST":
      serverId = task.payload.id;
      if (serverId) {
        try {
          await api.delete(`/radio/playlists/${serverId}`);
        } catch (e) {
          if (e.response.status !== 404) throw e;
        }
      }
      break;

    case "SYNC_PLAYLIST_CHANGE":
      serverId = task.payload.playlist_id;
      if (!serverId) {
        const localPl = await radioRepository.getLocalPlaylist(task.payload.localId);
        serverId = localPl.id;
      }
      if (serverId) {
        await api.post(`/radio/playlists/${serverId}/sync`, {
          changes: [
            {
              field: task.payload.field,
              value: task.payload.value,
              timestamp: task.payload.timestamp,
            },
          ],
        });
      }
      break;

    case "ADD_TRACK": {
      let parentPlaylistId = task.payload.playlist_id;

      if (!task.payload.playlist_id_is_server) {
        parentPlaylistId = await resolveServerPlaylistId(task.payload.playlist_local_id);
      }

      const trackPayload = { ...task.payload, playlist_id: parentPlaylistId };
      delete trackPayload.playlist_local_id;
      delete trackPayload.localId;
      delete trackPayload.playlist_id_is_server;

      response = await api.post(`/radio/playlists/${parentPlaylistId}/tracks`, trackPayload);

      await radioRepository.updateLocalTrack(task.payload.localId, { id: response.data.id });
      break;
    }

    case "DELETE_TRACK":
      serverId = task.payload.id;
      if (serverId) {
        try {
          await api.delete(`/radio/playlists/0/tracks/${serverId}`);
        } catch (e) {
          if (e.response.status !== 404) throw e;
        }
      }
      break;
  }
}

async function _handleAccountTask(task) {
  if (task.type === "CREATE_ACCOUNT") {
    const response = await api.post("/accounts", { data: task.payload.data });
    await accountsRepository.setServerId(task.payload.localId, response.data.id);
  } else if (task.type === "DELETE_ACCOUNT") {
    const serverId = task.payload.id;
    if (!serverId) return;
    try {
      await api.delete(`/accounts/${serverId}`);
    } catch (error) {
      if (error.response && error.response.status === 404) return;
      throw error;
    }
  }
}

async function _handleUserTask(task) {
  if (task.type === "CREATE_OCCUPATION") {
    await api.post("/users/occupations", task.payload);
  } else if (task.type === "DELETE_OCCUPATION") {
    await api.delete(`/users/occupations/${task.payload.id}`);
  }
}

// ============================================================================
// MAIN PROCESSOR
// ============================================================================

async function _handleDownloadLyricsTask(task) {
  const { video_id, track_local_id, force = false } = task.payload;
  const radioStore = useRadioStore();

  // 1. Verifica Cache Local antes de bater na API
  try {
    const existing = await db.lyrics.get(video_id);
    const hasCachedContent =
      existing &&
      existing.content &&
      ((Array.isArray(existing.content) && existing.content.length > 0) ||
        (typeof existing.content === "string" && existing.content.trim().length > 0));

    if (hasCachedContent && !force) {
      console.log(`[SyncService] Legenda recuperada do cache local: ${video_id}`);
      radioStore.update_track_lyrics_content_in_memory(video_id, existing.content);
      await radioRepository.updateLocalTrack(track_local_id, {
        has_lyrics: true,
        lyrics_unavailable: false,
      });
      radioStore.update_track_lyrics_status_in_memory(video_id, {
        has_lyrics: true,
        lyrics_unavailable: false,
      });
      radioStore.set_lyric_downloading(video_id, false);
      return;
    }
  } catch (cacheErr) {
    console.warn(`[SyncService] Erro ao ler cache de legendas:`, cacheErr);
  }

  try {
    const authStore = useAuthStore();
    const token = authStore.token || authStore.getToken;
    const endpoint = `${apiServices.MEDIA_ENGINE}/subtitles/${video_id}?nocache=${Date.now()}`;

    const response = await api.get(endpoint, {
      headers: { Authorization: `Bearer ${token}` },
      // A detecção de idioma Enterprise pode baixar e analisar uma amostra de
      // áudio antes de devolver a legenda; não interromper esse processamento.
      timeout: 0,
    });

    const data = response.data;

    let subtitle_payload = data;
    if (data && typeof data === "object" && "subtitles" in data) {
      subtitle_payload = data.subtitles;
    }

    if (subtitle_payload === null || subtitle_payload === undefined) {
      throw new Error("LYRICS_EMPTY");
    }

    const isValidContent =
      (Array.isArray(subtitle_payload) && subtitle_payload.length > 0) ||
      (typeof subtitle_payload === "string" && subtitle_payload.trim().length > 0);

    if (!isValidContent) {
      throw new Error("LYRICS_EMPTY");
    }

    let final_content = subtitle_payload;
    if (typeof subtitle_payload === "string") {
      final_content = parse_srt(subtitle_payload);
    }

    await db.lyrics.put({
      video_id: video_id,
      content: final_content,
      downloaded_at: new Date().toISOString(),
    });

    await radioRepository.updateLocalTrack(track_local_id, {
      has_lyrics: true,
      lyrics_unavailable: false,
    });
    radioStore.update_track_lyrics_status_in_memory(video_id, {
      has_lyrics: true,
      lyrics_unavailable: false,
    });
    radioStore.update_track_lyrics_content_in_memory(video_id, final_content);

    console.log(`[SyncService] Legendas baixadas e salvas para ${video_id}`);
  } catch (error) {
    const isNotFound = error.response && error.response.status === 404;
    const isEmpty = error.message === "LYRICS_EMPTY";

    if (isNotFound || isEmpty) {
      console.warn(
        `[SyncService] Legenda indisponível para ${video_id} (Motivo: ${isEmpty ? "Vazio/Null" : "404"}). Marcando como indisponível.`,
      );

      try {
        await radioRepository.updateLocalTrack(track_local_id, {
          lyrics_unavailable: true,
          has_lyrics: false,
        });

        radioStore.update_track_lyrics_status_in_memory(video_id, {
          has_lyrics: false,
          lyrics_unavailable: true,
        });
      } catch (dbError) {
        console.error(`[SyncService] Erro ao salvar status 'unavailable' localmente:`, dbError);
      }

      return;
    }

    console.error(`[SyncService] Erro de rede/servidor ao baixar legenda:`, error);
    throw error;
  } finally {
    radioStore.set_lyric_downloading(video_id, false);
  }
}

async function syncHealthDelta() {
  const isCurrent = captureSyncSession();
  const authStore = useAuthStore();
  const userId = authStore.user?.id;
  if (!userId) return;

  let cursor = await healthRepository.getSyncCursor(String(userId));
  if (!isCurrent()) return;
  let hasMore = true;
  while (hasMore) {
    const response = await api.get("/health/sync", { params: { cursor, limit: 250 }, timeout: 15000 });
    if (!isCurrent() || authStore.user?.id !== userId) return;
    const payload = response.data;
    if (!payload || typeof payload !== 'object') throw new Error('Resposta de sincronização do Health inválida.');
    requireSyncArray(payload.changes);
    const nextCursor = Number(payload.next_cursor ?? cursor);
    if (!Number.isSafeInteger(nextCursor) || nextCursor < cursor || (payload.has_more && nextCursor <= cursor)) {
      throw new Error('Cursor de sincronização do Health inválido.');
    }
    await healthRepository.applyServerChanges(String(userId), payload.changes, nextCursor);
    if (!isCurrent()) return;
    cursor = nextCursor;
    hasMore = Boolean(payload.has_more);
  }
}

async function syncAgendaDelta() {
  const isCurrent = captureSyncSession();
  const authStore = useAuthStore();
  const userId = authStore.user?.id;
  if (!userId) return;

  let cursor = await agendaRepository.getSyncCursor(String(userId));
  if (!isCurrent()) return;
  let hasMore = true;
  while (hasMore) {
    const response = await api.get("/agenda/sync", { params: { cursor, limit: 250 }, timeout: 15000 });
    if (!isCurrent() || authStore.user?.id !== userId) return;
    const payload = response.data;
    if (!payload || typeof payload !== 'object') throw new Error('Resposta de sincronização da agenda inválida.');
    requireSyncArray(payload.changes);
    const nextCursor = Number(payload.next_cursor ?? cursor);
    if (!Number.isSafeInteger(nextCursor) || nextCursor < cursor || (payload.has_more && nextCursor <= cursor)) {
      throw new Error('Cursor de sincronização da agenda inválido.');
    }
    await agendaRepository.applyServerChanges(String(userId), payload.changes, nextCursor);
    if (!isCurrent()) return;
    cursor = nextCursor;
    hasMore = Boolean(payload.has_more);
  }
}

async function syncNotesDelta() {
  const isCurrent = captureSyncSession();
  const authStore = useAuthStore();
  const userId = authStore.user?.id;
  if (!userId) return;
  let cursor = await notesRepository.getCursor(String(userId));
  while (isCurrent()) {
    const response = await api.get('/notes/sync', { params: { cursor, limit: 250 }, timeout: 15000 });
    if (!isCurrent() || authStore.user?.id !== userId) return;
    const payload = response.data;
    if (!payload || typeof payload !== 'object') throw new Error('Resposta de sincronização das notas inválida.');
    requireSyncArray(payload.changes);
    const next = Number(payload.next_cursor ?? cursor);
    if (!Number.isSafeInteger(next) || next < cursor || (payload.has_more && next <= cursor)) throw new Error('Cursor de notas inválido.');
    await notesRepository.applyChanges(String(userId), payload.changes, next);
    cursor = next;
    if (!payload.has_more) return;
  }
}

async function processTaskItem(task) {
  if (isRadioInsightsTask(task)) {
    const { user_id, revision: _revision, youtube_id: _youtube_id, ...payload } = task.payload;
    if (user_id !== useAuthStore().user?.id) throw new Error('NOT_SYNCED: aguardando a conta proprietária do Radio Flow.');
    if (task.type === 'RADIO_REACTION') {
      const { data } = await api.put('/radio/insights/reaction', payload);
      await radioInsightsRepository.acknowledgeReaction(user_id, payload, data);
    } else if (task.type === 'RADIO_GENRE') {
      const { data } = await api.put('/radio/insights/genre', payload);
      await radioInsightsRepository.acknowledgeGenre(user_id, payload, data);
    } else {
      const item = Object.fromEntries(['song', 'client_id', 'event_date', 'last_played_at', ...LISTENING_COUNTERS].map(key => [key, payload[key]]));
      await api.put('/radio/insights/listening', { items: [item] });
    }
  } else if (task.type === "DOWNLOAD_LYRICS") {
    await _handleDownloadLyricsTask(task);
  } else if (task.type === "CORRECT_FINANCE_RECEIPT") {
    const { receiptService } = await import("./receiptService");
    await receiptService.syncCorrection(task.payload);
  } else if (task.type.includes("FINANCE")) {
    await personalSync.finance(task);
  } else if (task.type.includes("HEALTH")) {
    await personalSync.health(task);
  } else if (task.type.includes("AGENDA")) {
    await personalSync.agenda(task);
  } else if (task.type.endsWith("PERSONAL_NOTE")) {
    await personalSync.notes(task);
  } else if (
    ["CREATE_PROJECT", "DELETE_PROJECT", "REMOVE_PROJECT_MEMBER", "REVOKE_PROJECT_INVITE"].includes(task.type)
  ) {
    await _handleProjectTask(task);
  } else if (task.type.includes("COLUMN") || task.type.includes("TASK") || task.type.includes("COMMENT")) {
    await _handleKanbanTask(task);
  } else if (task.type.includes("ACCOUNT")) {
    await _handleAccountTask(task);
  } else if (task.type.includes("OCCUPATION")) {
    await _handleUserTask(task);
  } else if (task.type.includes("PLAYLIST") || task.type.includes("TRACK")) {
    await _handleRadioTask(task);
  } else {
    console.warn(`[SyncService] Tarefa desconhecida: ${task.type}`);
  }
}

// Enquanto `runDeferred` executa algo, os pedidos de sincronização só ficam anotados: a gravação local termina na hora
// (o Genos espera a resposta) e a fila roda uma vez no fim, sem ser aguardada.
let deferDepth = 0;
let deferredRequested = false;

export const syncService = {
  async runDeferred(action) {
    deferDepth += 1;
    try {
      return await action();
    } finally {
      deferDepth -= 1;
      if (deferDepth === 0 && deferredRequested) {
        deferredRequested = false;
        void syncService.processSyncQueue().catch((error) => console.warn("[SyncService] Sincronização adiada falhou:", error));
      }
    }
  },
  async processSyncQueue() {
    if (deferDepth > 0) {
      deferredRequested = true;
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request('kadem-background', () => syncService._processSyncQueue());
    }
    return syncService._processSyncQueue();
  },
  async _processSyncQueue() {
    if (isProcessing) {
      // Uma tarefa enfileirada depois da ultima leitura da fila, mas antes da execucao
      // atual terminar, ficaria parada ate o proximo gatilho. Pede mais uma passada.
      rerunRequested = true;
      return;
    }

    const utilsStore = useUtilsStore();
    if (!utilsStore.connection.connected) return;

    isProcessing = true;

    try {
      const readRunnableTasks = async () => (await syncQueueRepository.getPendingTasks()).filter(task =>
        task.type.endsWith('PERSONAL_NOTE')
          ? String(task.payload?.user_id) === String(useAuthStore().user?.id ?? '')
          : ((!isRadioInsightsTask(task) && task.type !== "CORRECT_FINANCE_RECEIPT") ||
            task.payload.user_id === useAuthStore().user?.id));

      while (true) {
        const pendingTasks = await readRunnableTasks();
        if (pendingTasks.length === 0) break;

        console.log(`[SyncService] Iniciando sincronização de ${pendingTasks.length} tarefas...`);

        const profileTasks = pendingTasks.filter((t) => t.type === "SYNC_PROFILE_CHANGE");
        const projectFieldTasks = pendingTasks.filter((t) => t.type === "SYNC_PROJECT_CHANGE");
        const accountSyncTasks = pendingTasks.filter((t) => t.type === "UPDATE_ACCOUNT");

        const individualTasks = pendingTasks.filter(
          (t) => t.type !== "SYNC_PROFILE_CHANGE" && t.type !== "SYNC_PROJECT_CHANGE" && t.type !== "UPDATE_ACCOUNT",
        );

        await processProfileSync(profileTasks);
        await processProjectSync(projectFieldTasks);
        await processAccountsSync(accountSyncTasks);

        const creationOrder = {
          CREATE_PROJECT: 1,
          CREATE_COLUMN: 2,
          CREATE_TASK: 3,
          ADD_TASK_ATTACHMENT: 4,
          CREATE_PLAYLIST: 5,
          ADD_TRACK: 6,
          CREATE_FINANCE_MACRO_CATEGORY: 7,
          CREATE_FINANCE_CATEGORY: 8,
          CREATE_FINANCE_CREDIT_CARD: 8,
          // a meta precisa existir antes do aporte que aponta para ela
          CREATE_FINANCE_INVESTMENT_GOAL: 8,
          CREATE_FINANCE_TRANSACTION: 9,
          CREATE_FINANCE_TRANSACTIONS_BATCH: 9,
          SAVE_FINANCE_BUDGETS: 11,
          CREATE_FINANCE_INVESTMENT_EVENT: 12,
        };
        const healthTaskOrder = (task) => {
          if (task.type === "DELETE_HEALTH_RECORD") return 17;
          if (task.type !== "UPSERT_HEALTH_RECORD") return null;
          return {
            HEALTH_OBJECT: 13,
            OBJECT_RELATION: 14,
            OVERVIEW_WIDGET: 15,
            HEALTH_EVENT: 16,
          }[task.payload?.record_type] || 16;
        };
        const sortedTasks = individualTasks.sort((a, b) => {
          const orderA = healthTaskOrder(a) || creationOrder[a.type] || 10;
          const orderB = healthTaskOrder(b) || creationOrder[b.type] || 10;
          if (orderA !== orderB) return orderA - orderB;
          return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
        });

        let hadFailure = false;

        for (const task of sortedTasks) {
          if (hadFailure) {
            console.log(`[SyncService] Sincronização interrompida devido a falha anterior.`);
            break;
          }
          await delay(50);

          try {
            // Uma resolução de conflito pode ter removido tarefas que estavam no snapshot da fila.
            if (task.type.endsWith('PERSONAL_NOTE') && !(await db.syncQueue.get(task.id))) continue;
            await processTaskItem(task);
            if (isRadioInsightsTask(task)) await radioInsightsRepository.deleteAcknowledgedTask(task);
            else await syncQueueRepository.deleteTask(task.id);
            console.log(`[SyncService] OK: ${task.type} (${task.id})`);
          } catch (error) {
            const isReceiptTask = ["SYNC_FINANCE_RECEIPT", "DELETE_FINANCE_RECEIPT", "CORRECT_FINANCE_RECEIPT"].includes(task.type);
            // Uma ação fiscal pode ter substituído ou cancelado a tarefa durante o envio.
            if (isReceiptTask) {
              const current = await db.syncQueue.get(task.id);
              if (!current || current.status === "FAILED") continue;
            }
            if (!isReceiptTask && !task.type.endsWith('PERSONAL_NOTE') && task.type !== "MOVE_FINANCE_TRANSACTIONS" && task.type !== "RADIO_GENRE" &&
                error.response && (error.response.status === 403 || error.response.status === 404)) {
              console.warn(`[SyncService] Erro Fatal (${error.response.status}). Removendo tarefa ${task.type}.`);
              await syncQueueRepository.deleteTask(task.id);

              if (error.response.status === 403 && task.payload && task.payload.projectId) {
                const projectStore = useProjectStore();
                projectStore.forceLocalProjectRemoval(task.payload.projectId);
              }
              continue;
            }

            const msg = error.message || "";
            if (msg.includes("NOT_SYNCED")) {
              console.warn(`[SyncService] Adiado: ${task.type} (Dependência não resolvida)`);
              continue;
            }

            const current_retries = task.retry_count || 0;
            const max_retries = 5;

            if (
              task.type === "RADIO_GENRE" &&
              task.payload?.user_id === useAuthStore().user?.id &&
              (current_retries === 0 || current_retries >= max_retries)
            ) {
              useAppStore().showToast({
                message: "Não foi possível sincronizar o gênero da música. A alteração segue salva na fila.",
                type: "error",
              });
            }

            const rejectedCorrection = task.type === "CORRECT_FINANCE_RECEIPT" &&
              [400, 403, 404, 410, 422].includes(error.response?.status);
            if (rejectedCorrection || current_retries >= max_retries) {
              console.error(rejectedCorrection
                ? `[SyncService] Conferência fiscal rejeitada (${error.response.status}).`
                : `[SyncService] FALHA FINAL: Tarefa ${task.id} excedeu ${max_retries} tentativas.`);
              await syncQueueRepository.updateTask(task.id, {
                status: "FAILED",
                last_error: error.response?.data?.message || error.message || "Erro desconhecido",
              });
            } else {
              const new_count = current_retries + 1;
              const retryDelayMs = Math.min(5 * 60 * 1000, 1000 * 2 ** (new_count - 1));
              console.warn(`[SyncService] Falha na tarefa ${task.type}. Tentativa ${new_count}/${max_retries}.`);

              await syncQueueRepository.updateTask(task.id, {
                retry_count: new_count,
                status: "RETRY",
                next_attempt_at: new Date(Date.now() + retryDelayMs).toISOString(),
                last_error: error.response?.data?.message || error.message || "Erro desconhecido",
              });
              hadFailure = true;
            }
          }
        }

        if (hadFailure) {
          break;
        }

        // Uma nova passada so adianta se a anterior tirou alguma tarefa da fila (concluida, descartada ou
        // reagendada para o futuro). Sem progresso, repetir a leitura nao muda nada e o laco girava para sempre
        // enquanto sobrasse uma tarefa que ninguem conclui (dependencia adiada, tarefa de projeto ou conta sem
        // ID de servidor...). Como `processSyncQueue` segura o lock `kadem-background` ate aqui, isso travava
        // todo `await` de sincronizacao, inclusive o "Salvando..." dos formularios, e as demais sincronizacoes.
        const remainingIds = new Set((await readRunnableTasks()).map((task) => task.id));
        if (!pendingTasks.some((task) => !remainingIds.has(task.id))) break;
      }
      await syncHealthDelta();
      // A agenda também recebe compromissos criados fora do app (Alexa e Google); uma falha aqui não pode travar o resto.
      await syncAgendaDelta().catch((agendaError) => console.warn("[SyncService] Delta da agenda falhou:", agendaError));
      await syncNotesDelta().catch((notesError) => console.warn("[SyncService] Delta das notas falhou:", notesError));
    } catch (globalError) {
      console.error("[SyncService] Erro Crítico na Fila:", globalError);
    } finally {
      isProcessing = false;
    }

    if (rerunRequested) {
      rerunRequested = false;
      await syncService._processSyncQueue();
    }
  },
};
