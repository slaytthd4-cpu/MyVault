// Sprites Pokémon et objets distribués par https://github.com/PokeAPI/sprites.
const binderIconGroups = {
  "Poké Balls": [
    ["poke-ball", "Poké Ball"],
    ["great-ball", "Super Ball"],
    ["ultra-ball", "Hyper Ball"],
    ["master-ball", "Master Ball"],
    ["premier-ball", "Honor Ball"],
    ["luxury-ball", "Luxe Ball"],
  ],
  Pokémon: [
    ["charizard", "Dracaufeu"],
    ["pikachu", "Pikachu"],
    ["eevee", "Évoli"],
    ["gengar", "Ectoplasma"],
    ["mewtwo", "Mewtwo"],
    ["darkrai", "Darkrai"],
    ["bulbasaur", "Bulbizarre"],
    ["squirtle", "Carapuce"],
  ],
};
const binderIcons = new Map(Object.values(binderIconGroups).flat());

function binderIconPicker(current) {
  const selected = binderIcons.has(current) ? current : "poke-ball";
  return `<fieldset class="binder-icon-picker"><legend>Icône du classeur</legend>${Object.entries(
    binderIconGroups,
  )
    .map(
      ([group, icons]) =>
        `<div class="binder-icon-group"><strong>${group}</strong><div>${icons
          .map(
            ([id, name]) =>
              `<label><input type="radio" name="binderIcon" value="${id}" ${id === selected ? "checked" : ""}><span><img src="/assets/binder-${id}.webp" width="36" height="36" alt="">${name}</span></label>`,
          )
          .join("")}</div></div>`,
    )
    .join("")}</fieldset>`;
}

function binderListContent(binder) {
  const icon = binderIcons.has(binder.icon) ? binder.icon : "poke-ball";
  const filled = binder.slots.filter((slot) => slot?.recordId).length;
  const capacity = binder.pageSize * binder.pageCount;
  return `<img class="binder-avatar" src="/assets/binder-${icon}.webp" width="50" height="50" alt="${binderIcons.get(icon)}"><div><h3>${esc(binder.name)}</h3><small>${filled} / ${capacity} cartes · ${binder.pageCount} ${binder.pageCount === 1 ? "page" : "pages"}</small>${binder.id ? `<span class="binder-value" data-binder-value="${esc(binder.id)}"></span>` : ""}</div>`;
}

function collections() {
  const key = page === "Classeurs" ? "binders" : "wishes";
  const expanded =
    $("#unfiled-toggle")?.getAttribute("aria-expanded") === "true";
  const count = state[key].length;
  const label = key === "binders" ? "classeur" : "liste de souhaits";
  const plural = key === "binders" ? "classeurs" : "listes de souhaits";
  $("#main").innerHTML =
    `<div class="sectionhead"><p class="note">${count} ${count > 1 ? plural : label}</p><button class="primary" id="new">＋ ${key === "binders" ? "Créer un classeur" : "Créer une liste"}</button></div>${state[key].length ? state[key].map((b) => `<button class="collectionitem" ${key === "binders" && b.cover ? `data-color="${esc(b.cover.color)}" data-pattern="${esc(b.cover.pattern)}"` : ""} data-list="${esc(b.id)}">${key === "binders" ? binderListContent(b) : `<span class="symbol" aria-hidden="true">♡</span><div><h3>${esc(b.name)}</h3><small>${(b.entries || []).length} ${b.entries?.length > 1 ? "cartes" : "carte"}</small></div>`}<span class="arrow">›</span></button>`).join("") : `<div class="empty"><strong>${key === "binders" ? "Aucun classeur pour le moment." : "Aucune liste de souhaits pour le moment."}</strong>Crée ${key === "binders" ? "un classeur" : "une liste de souhaits"} pour commencer.</div>`}`;
  $("#new").onclick = () => createList();
  if (key === "binders") showBinderValues();
  function createList(onBinderCreated = openBinder) {
    modal(
      `<h2>${key === "binders" ? "Nouveau classeur" : "Nouvelle liste de souhaits"}</h2><form id="newform"><label for="listname">Nom</label><input id="listname" name="name" required maxlength="70" placeholder="${key === "binders" ? "Nouveau classeur" : "À trouver"}">${key === "binders" ? '<label for="newpagesize">Format des pages</label><select id="newpagesize"><option value="9">9 cartes · 3 × 3</option><option value="12">12 cartes · 4 × 3</option></select>' : ""}${key === "binders" ? binderAppearanceEditor() : ""}<button class="primary">Créer</button></form>`,
    );
    if (key === "binders") bindAppearanceEditor($("#newform"));
    $("#newform").onsubmit = async (e) => {
      e.preventDefault();
      const form = new FormData(e.target);
      const cover = key === "binders" && selectedBinderCover(e.currentTarget);
      const name = form.get("name").trim();
      if (!name) return;
      const id = crypto.randomUUID();
      if (
        !(await CollectionSync.change(() => {
          state[key].push({
            id,
            name,
            entries: [],
            ...(key === "binders"
              ? {
                  icon: form.get("binderIcon"),
                  ...(cover ? { cover } : {}),
                  pageSize: Number($("#newpagesize").value),
                  pageCount: 1,
                  slots: [],
                }
              : {}),
          });
        }))
      )
        return;
      closeModal();
      if (key === "binders") onBinderCreated(id);
      else render();
    };
  }
  document
    .querySelectorAll("[data-list]")
    .forEach((b) => (b.onclick = () => openList(key, b.dataset.list)));
  if (key === "binders") renderUnfiledCards(expanded, createList);
}

// Valeur de chaque classeur (cotes Cardmarket ou valeurs saisies), affichée
// dès que les cotes sont connues.
function showBinderValues() {
  const ids = state.cards
    .filter((r) => r.binder && r.cardId)
    .map((r) => r.cardId);
  loadMarketPrices(ids).then(() => {
    for (const el of document.querySelectorAll("[data-binder-value]")) {
      const value = binderValue(el.dataset.binderValue);
      el.textContent = value ? euros.format(value) : "";
    }
  });
}
