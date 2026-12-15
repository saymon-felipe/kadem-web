import { defineStore } from "pinia";
import { api } from "../plugins/api";
import router from "../router/index";
import { useWindowStore } from "./windows";
import { syncService } from "../services/syncService";
import { useProjectStore } from "./projects";
import { useVaultStore } from "./vault";
import { useAppStore } from "./app";
import { useKanbanStore } from "./kanban";
import { useRadioStore } from "./radio";
import { usePlayerStore } from "./player";
import { useRadioInsightsStore } from './radioInsights';
import { useHealthStore } from './health';
import { useAgendaStore } from './agenda';
import { useNotesStore } from './notes';
import { clearNotesDrafts } from '@/components/notes/notesDrafts';
import { isLocalDbUnavailableError } from "@/db";
import { authenticateWithBiometrics } from "@/services/biometricAuth";
import { securityService } from "@/services/securityService";
import { captureSyncSession, invalidateSyncSession, normalizeSyncTimestamp, readSyncTimestamp, writeSyncTimestamp } from "@/utils/syncState";
import {
  clearSessionRefresh,
  getSessionRefreshRemainingMs,
  hasValidSessionRefresh,
  markSessionRefreshed,
  restoreSessionRefreshFromTimestamp,
} from "@/services/authSession";

import {
  userRepository,
  occupationRepository,
  medalRepository,
  syncQueueRepository,
  projectRepository,
  accountsRepository,
  kanbanRepository,
  radioRepository,
  financeRepository,
} from "../services/localData";

let sessionExpiryTimeoutId = null;

export const useAuthStore = defineStore("auth", {
  state: () => ({
    user: {},
    isAuthenticated: null,
    token: null,
    lastSyncTimestamp: readSyncTimestamp("kadem_user_last_sync"),
  }),
  getters: {
    isLoggedIn: (state) => state.isAuthenticated === true,
    getToken: (state) => state.token,
  },
  actions: {
    async requestPasswordReset(email) {
      try {
        const response = await api.post("/auth/request_reset_password", { email });

        return response.data.message;
      } catch (error) {
        console.error("Erro ao solicitar redefinição de senha:", error);
        throw error;
      }
    },
    // Devolve a resposta do servidor. Se `response.data.mfa_required` for verdadeiro, a conta usa 2FA
    // e nenhuma sessão foi aberta ainda: o chamador deve pedir o código e chamar completeMfaLogin().
    async login(email, password, invite_token, is_alexa = false) {
      try {
        const response = await api.post("/auth/login", { email, password, invite_token, is_alexa });

        if (response.data?.mfa_required) {
          return response;
        }

        await this._acceptLoginResponse(response);
        return response;
      } catch (error) {
        await this._abortLogin(error, "Login aceito, mas o logout de compensação falhou.");
        throw error;
      }
    },

    // A resposta traz `trust_offer`: o dispositivo pode ser marcado como confiável agora (ver authView).
    async completeMfaLogin({ mfaToken, method, code }) {
      try {
        const response = await securityService.verifyMfa({ mfaToken, method, code });
        await this._acceptLoginResponse(response);
        return response;
      } catch (error) {
        await this._abortLogin(error, "Verificação aceita, mas o logout de compensação falhou.");
        throw error;
      }
    },

    async _acceptLoginResponse(response) {
      await (await import('@/services/notificationService')).notificationService.reset().catch(() => {});
      invalidateSyncSession();
      const { token, user } = response.data;

      if (token) {
        this.token = token;
      }

      await this._saveUserData(user);
    },

    async _abortLogin(error, compensationWarning) {
      invalidateSyncSession();
      if (isLocalDbUnavailableError(error)) {
        try {
          await api.post("/auth/logout");
        } catch (logoutError) {
          console.warn(compensationWarning, logoutError);
        }
      }

      this.user = {};
      this.isAuthenticated = false;
      this.token = null;
    },

    async register(userData) {
      return api.post("/auth/register", userData);
    },

    async loginWithBiometrics(email) {
      try {
        const response = await authenticateWithBiometrics(email);
        await this._acceptLoginResponse(response);
        return response;
      } catch (error) {
        await this._abortLogin(error, "Login biométrico aceito, mas o logout de compensação falhou.");
        throw error;
      }
    },

    async checkPendingChanges() {
      try {
        const pending = await syncQueueRepository.getPendingTasks();
        return {
          hasPending: pending.length > 0,
          count: pending.length,
        };
      } catch (error) {
        console.error("Erro ao verificar fila de sync:", error);
        return { hasPending: false, count: 0 };
      }
    },

    async logout(force = false, not_redirect = false) {
      invalidateSyncSession();
      await (await import('@/services/notificationService')).notificationService.reset().catch(() => {});
      const windowStore = useWindowStore();
      const appStore = useAppStore();
      const projectStore = useProjectStore();
      const kanbanStore = useKanbanStore();
      const vaultStore = useVaultStore();
      const radioStore = useRadioStore();
      const playerStore = usePlayerStore();
      const userIdToClear = this.user?.id;
      clearNotesDrafts(String(userIdToClear || ''));
      // Invalida pulls em andamento antes de qualquer limpeza assíncrona do banco.
      kanbanStore.clearState();
      useHealthStore().clearState();
      useAgendaStore().clearState();
      useNotesStore().clearState();

      try {
        await playerStore.stop_listening_tracking();
        if (!force) await syncService.processSyncQueue();
        if (!force) {
          await api.post("/auth/logout", null, { timeout: 8000 });
        }
      } catch (error) {
        console.warn("Erro ao chamar API de logout, deslogando localmente.", error);
      } finally {
        appStore.closeStartMenu();

        if (userIdToClear) {
          windowStore.clearWindowsForUser(userIdToClear);
        }

        const cleanupResults = await Promise.allSettled([
          userRepository.clearLocalProfile(),
          occupationRepository.clearLocalUserOccupations(),
          medalRepository.clearLocalMedals(),
          syncQueueRepository.clearSyncQueue({ preserveRadioInsights: true }),
          projectRepository.clearLocalProjects(),
          accountsRepository.clearLocalAccounts(),
          kanbanRepository.clearLocalKanban(),
          radioRepository.clearLocalData(),
          financeRepository.clearLocalFinance(),
        ]);

        cleanupResults
          .filter((result) => result.status === "rejected")
          .forEach((result) => {
            console.warn("Falha ao limpar parte do armazenamento local durante o logout.", result.reason);
          });

        this.user = {};
        this.isAuthenticated = false;
        this.token = null;
        this.lastSyncTimestamp = null;
        this._clearSessionExpiry();
        clearSessionRefresh();
        projectStore.projects = [];
        projectStore.lastSyncTimestamp = null;
        projectStore.active_project_id = null;
        projectStore.workspace_tabs = [];
        projectStore.active_workspace_tab_id = null;
        projectStore.is_populating_offline_cache = false;
        projectStore.lastSyncTimestamp = null;
        kanbanStore.clearState();
        vaultStore.lockVault();
        vaultStore.purge_state();
        radioStore.clearState();
        useRadioInsightsStore().$reset();
        playerStore.clearState();
        localStorage.removeItem("kadem_user_last_sync");
        localStorage.removeItem("kadem_vault_last_sync");
        localStorage.removeItem("kadem_projects_last_sync");
        localStorage.removeItem("kadem_kanban_syncs");
        appStore.loadAnonymousTheme();

        if (!not_redirect) {
          if (
            this.$route &&
            (this.$route.query.from_site === "true" ||
              this.$route.query.from_site === true ||
              this.$route.query.from_site === 1 ||
              this.$route.query.from_site === "1")
          ) {
            this.$router.push({ path: "/auth", query: { from_site: "from_site" } });
          } else {
            router.push("/auth");
          }
        }
      }
    },
    async checkAuthStatus(recursive = false) {
      try {
        const hasLocalSession = await this._loadLocalUserToState();

        if (hasLocalSession) {
          const hasValidRefresh = hasValidSessionRefresh()
            || restoreSessionRefreshFromTimestamp(this.lastSyncTimestamp);

          if (!hasValidRefresh) {
            await this.logout(true, true);
            return false;
          }

          this._scheduleSessionExpiry();
          await this._loadLocalAppData();

          if (navigator.onLine) {
            void this._synchronizeWhenAvailable(recursive);
          }

          return true;
        }

        if (!navigator.onLine) {
          this.isAuthenticated = false;
          return false;
        }

        await this.syncProfile(recursive);
        return this.isLoggedIn;
      } catch {
        this.user = {};
        this.isAuthenticated = false;
        return false;
      }
    },
    async _loadLocalAppData() {
      try {
        const projectStore = useProjectStore();
        const vaultStore = useVaultStore();
        const radioStore = useRadioStore();

        await Promise.all([
          projectStore._loadProjectsFromDB(),
          vaultStore.loadAccountsFromDB(),
          radioStore._loadFromDB(),
        ]);
      } catch (error) {
        console.warn("Falha ao carregar parte dos dados locais. O perfil permanece disponível offline.", error);
      }
    },
    async _synchronizeWhenAvailable(recursive = false) {
      try {
        await this.syncProfile(recursive);
        await syncService.processSyncQueue();

        if (recursive) {
          const projectStore = useProjectStore();
          const vaultStore = useVaultStore();
          const radioStore = useRadioStore();
          const playerStore = usePlayerStore();
          const kanbanStore = useKanbanStore();

          await projectStore.pullProjects();
          await vaultStore.pullAccounts();
          await kanbanStore.syncAllBoards();
          await radioStore.pullPlaylists();
          await playerStore.pullPlayerState();
        }
      } catch (syncError) {
        console.warn("Falha na sincronização em segundo plano. O modo offline continua disponível.", syncError);
      }
    },
    _clearSessionExpiry() {
      if (sessionExpiryTimeoutId !== null) {
        clearTimeout(sessionExpiryTimeoutId);
        sessionExpiryTimeoutId = null;
      }
    },
    _scheduleSessionExpiry() {
      this._clearSessionExpiry();

      const remainingMs = getSessionRefreshRemainingMs();
      if (remainingMs <= 0) {
        void this.logout(true, true);
        return;
      }

      sessionExpiryTimeoutId = setTimeout(() => {
        sessionExpiryTimeoutId = null;

        if (!hasValidSessionRefresh()) {
          void this.logout(true);
        }
      }, remainingMs);
    },
    async _loadLocalUserToState() {
      const isCurrent = captureSyncSession();
      try {
        const localUser = await userRepository.getLocalUserProfile();
        if (localUser) {
          const appStore = useAppStore();
          const localOccupations = await occupationRepository.getLocalUserOccupations();
          const localMedals = await medalRepository.getLocalMedals();
          if (!isCurrent()) return false;

          this.user = {
            ...localUser,
            occupations: localOccupations,
            medals: localMedals,
          };
          this.isAuthenticated = true;
          appStore.loadThemeForUser(this.user);
          return true;
        }
      } catch (err) {
        console.error("Erro ao carregar usuário local:", err);
      }
      return false;
    },
    async syncProfile(recursive = false) {
      const isCurrent = captureSyncSession();
      const hasLocalData = await this._loadLocalUserToState();
      if (!isCurrent()) return;

      try {
        const params = {};
        if (normalizeSyncTimestamp(this.lastSyncTimestamp)) {
          params.since = normalizeSyncTimestamp(this.lastSyncTimestamp);
        }

        const response = await api.get("/users/profile", { params, timeout: 8000 });
        if (!isCurrent()) return;
        const { user: remoteUser, server_timestamp, token } = response.data;

        this.token = token;
        markSessionRefreshed();
        this._scheduleSessionExpiry();
        void useRadioStore().resumePendingDownloads();

        if (remoteUser) {
          await this._saveUserData(remoteUser);
        } else if (!hasLocalData) {
          await this._loadLocalUserToState();
        }

        if (isCurrent() && normalizeSyncTimestamp(server_timestamp)) {
          this.lastSyncTimestamp = writeSyncTimestamp("kadem_user_last_sync", server_timestamp);
        }
      } catch (error) {
        if (!isCurrent()) return;
        if (error.response && error.response.status === 401) {
          this.logout(true);
        } else {
          console.warn("Falha ao sincronizar perfil. Usando dados locais.", error);
          await this._loadLocalUserToState();
        }
      }

      if (recursive && isCurrent()) {
        setTimeout(
          () => {
            if (isCurrent()) this.syncProfile(recursive);
          },
          10 * 60 * 1000,
        ); // 10 minutos
      }
    },
    async _saveUserData(apiUserData) {
      const isCurrent = captureSyncSession();
      const appStore = useAppStore();
      const { occupations, medals, ...profileData } = apiUserData;

      await userRepository.saveLocalUserProfile(profileData);
      await occupationRepository.mergeApiOccupations(occupations || []);
      await medalRepository.setLocalMedals(medals || []);

      const mergedOccupations = await occupationRepository.getLocalUserOccupations();
      const mergedMedals = await medalRepository.getLocalMedals();
      if (!isCurrent()) return;

      this.user = {
        ...profileData,
        occupations: mergedOccupations,
        medals: mergedMedals,
      };
      this.isAuthenticated = true;
      markSessionRefreshed();
      this._scheduleSessionExpiry();
      appStore.loadThemeForUser(this.user);
    },
    async updateUserBio(newBio) {
      const currentUser = this.user;
      const { occupations, medals, ...profileData } = currentUser;
      const updatedProfileData = { ...profileData, bio: newBio };
      const updatedUserForState = { ...updatedProfileData, occupations, medals };

      try {
        await userRepository.saveLocalUserProfile(updatedProfileData);
        this.setUser(updatedUserForState);

        await syncQueueRepository.addSyncQueueTask({
          type: "SYNC_PROFILE_CHANGE",
          payload: {
            field: "bio",
            value: newBio,
            timestamp: new Date().toISOString(),
          },
          userId: currentUser.id,
          timestamp: new Date().toISOString(),
        });

        syncService.processSyncQueue();
      } catch (error) {
        console.error("Falha ao salvar bio localmente:", error);
      }
    },
    async updateUserAvatar(base64Image) {
      const currentUser = this.user;
      const { occupations, medals, ...profileData } = currentUser;
      const updatedProfileData = { ...profileData, avatar: base64Image };
      const updatedUserForState = { ...updatedProfileData, occupations, medals };

      try {
        await userRepository.saveLocalUserProfile(updatedProfileData);
        this.setUser(updatedUserForState);

        await syncQueueRepository.addSyncQueueTask({
          type: "SYNC_PROFILE_CHANGE",
          payload: {
            field: "avatar",
            value: base64Image,
            timestamp: new Date().toISOString(),
          },
          userId: currentUser.id,
          timestamp: new Date().toISOString(),
        });

        syncService.processSyncQueue();
      } catch (error) {
        console.error("Falha ao salvar avatar localmente:", error);
      }
    },
    async addNewOccupation(occupationName) {
      if (!occupationName || occupationName.trim() === "") return;

      const newOccupationData = {
        name: occupationName,
        id: null,
      };

      try {
        const newLocalId = await occupationRepository.addLocalUserOccupation(newOccupationData);

        await syncQueueRepository.addSyncQueueTask({
          type: "CREATE_OCCUPATION",
          payload: {
            name: occupationName,
          },
          timestamp: new Date().toISOString(),
        });

        this.user.occupations.push({
          ...newOccupationData,
          localId: newLocalId,
        });

        syncService.processSyncQueue();
      } catch (error) {
        console.error("Falha ao adicionar ocupação local:", error);
      }
    },

    async removeOccupation(occupation) {
      try {
        await occupationRepository.deleteLocalUserOccupation(occupation.localId);

        if (occupation.id) {
          await syncQueueRepository.addSyncQueueTask({
            type: "DELETE_OCCUPATION",
            payload: {
              id: occupation.id,
            },
            timestamp: new Date().toISOString(),
          });
        }

        this.user.occupations = this.user.occupations.filter((o) => o.localId !== occupation.localId);

        syncService.processSyncQueue();
      } catch (error) {
        console.error("Falha ao remover ocupação local:", error);
      }
    },
    setUser(user) {
      this.user = user;
    },
  },
});
