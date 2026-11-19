function migrateCatalogueCollection(previous, catalogue) {
  const next = JSON.parse(JSON.stringify(previous)),
    aliases = catalogue.aliases || {},
    cards = new Map(catalogue.cards.map((c) => [c.id, c]));
  function update(entry) {
    if (!entry.cardId) return;
    const old = entry.cardId;
    entry.cardId = aliases[old] || old;
    if (old !== entry.cardId) entry.previousCardId = old;
    const card = cards.get(entry.cardId);
    if (card) {
      entry.name = card.name;
      if (entry.set) entry.set = card.setId;
      if (entry.setId) entry.setId = card.setId;
      if (entry.setName) entry.setName = card.setName;
    }
  }
  for (const entry of next.cards || []) update(entry);
  for (const key of ["binders", "wishes", "lists"])
    for (const list of next[key] || [])
      for (const entry of list.entries || []) update(entry);
  return next;
}
