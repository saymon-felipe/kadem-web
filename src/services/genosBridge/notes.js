import { BRIDGE_ERRORS, BridgeError } from "@/utils/genos_bridge";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const normalize = (text) => String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const describe = (note) => ({ id: note.local_key, title: note.title || "", content: note.content || "" });

export function createNotesOps({ notes }) {
  const load = async () => { await notes.loadLocalNotes(); return notes.notes; };
  const validId = (id) => { if (typeof id !== "string" || !uuid.test(id)) throw new BridgeError(BRIDGE_ERRORS.BAD_REQUEST, "Identificador de nota inválido."); };
  return {
    async search({ query = "", limit = 5 }) {
      if (typeof query !== "string" || query.length > 500 || !Number.isInteger(limit) || limit < 1 || limit > 50) throw new BridgeError(BRIDGE_ERRORS.BAD_REQUEST, "Busca de notas inválida.");
      const term = normalize(query.trim());
      const matches = (await load()).filter((note) => normalize(`${note.title || ""} ${note.content || ""}`).includes(term));
      return { notes: matches.slice(0, limit).map((note) => ({ id: note.local_key, title: note.title || "", excerpt: (note.content || "").slice(0, 200) })), has_more: matches.length > limit };
    },
    async read({ id }) {
      validId(id);
      const note = (await load()).find((item) => item.local_key === id);
      if (!note) throw new BridgeError(BRIDGE_ERRORS.NOT_FOUND, "Não encontrei essa nota.");
      return { note: describe(note) };
    },
    async create({ id, title = "", content = "" }) {
      validId(id);
      if (typeof title !== "string" || typeof content !== "string" || title.length > 255 || content.length > 100000 || (!title.trim() && !content.trim())) throw new BridgeError(BRIDGE_ERRORS.BAD_REQUEST, "Conteúdo da nota inválido.");
      const existing = (await load()).find((item) => item.local_key === id);
      if (existing) return { note: { id: existing.local_key, title: existing.title || "" }, already_exists: true };
      const created = await notes.createNote({ local_key: id, title, content });
      return { note: { id: created.local_key, title: created.title || "" } };
    },
  };
}
