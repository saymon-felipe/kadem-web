import { financeService } from "@/services/financeService";
import { physicalWealthService } from "@/services/physicalWealthService";
import { syncService } from "@/services/syncService";
import { useAgendaStore } from "@/stores/agenda";
import { useAuthStore } from "@/stores/auth";
import { useNotesStore } from "@/stores/notes";
import { useHealthStore } from "@/stores/health";
import { useUtilsStore } from "@/stores/utils";
import { createGenosBridge } from "./index";
import { api } from "@/plugins/api";
import { captureSyncSession, assertSyncSession } from "@/utils/syncState";

/** A ponte do Genos ligada às stores e serviços reais do app (ver services/genosBridge/index.js). */
export const genosBridge = createGenosBridge({
  stores: { agenda: useAgendaStore, health: useHealthStore, notes: useNotesStore, auth: useAuthStore },
  finance: financeService,
  physical: physicalWealthService,
  sync: syncService,
  pairVoice: async () => {
    const isCurrent = captureSyncSession();
    const result = await api.post("/integrations/genos-voice/pair", {
      scopes: ["agenda.read", "agenda.write", "health.read", "health.write", "nexo.read", "notes.read", "notes.write", "radio.read", "radio.write"],
    });
    assertSyncSession(isCurrent);
    return result.data;
  },
  online: () => useUtilsStore().connection.connected,
});
