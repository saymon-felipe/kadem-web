const draftsByOwner = new Map();

// Rascunhos ficam apenas nesta sessão do app e nunca são compartilhados entre contas.
export function notesDraftsFor(ownerId) {
  if (!ownerId) return new Map();
  const key = String(ownerId);
  if (!draftsByOwner.has(key)) draftsByOwner.set(key, new Map());
  return draftsByOwner.get(key);
}

export function clearNotesDrafts(ownerId) {
  if (ownerId) draftsByOwner.delete(String(ownerId));
  else draftsByOwner.clear();
}
