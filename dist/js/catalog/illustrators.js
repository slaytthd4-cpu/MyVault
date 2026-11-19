/**
 * Illustrateurs : liste rangée par grande période, puis les cartes d'un illustrateur.
 * Données : data/illustrators.json (catalogue/import-illustrators.py), chargé à la demande.
 */
let illustrators = null,
  illustratorsLoading = null,
  currentIllustrator = "",
  illustratorReturnScroll = 0;

function loadIllustrators() {
  illustratorsLoading ||= fetch("data/illustrators.json", {
    signal: AbortSignal.timeout(30000),
  })
    .then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    })
    .then((data) => {
      illustrators = data.illustrators
        .map((entry) => ({
          name: entry.name,
          cards: entry.cards.map((id) => byCard.get(id)).filter(Boolean),
        }))
        .filter((entry) => entry.cards.length);
      for (const entry of illustrators) {
        entry.cards.sort(
          (a, b) =>
            catalogOrder(a) - catalogOrder(b) || compareCardNumbers(a, b),
        );
        entry.era = illustratorEra(entry.cards);
      }
      return illustrators;
    })
    .catch((error) => {
      illustratorsLoading = null;
      throw error;
    });
  return illustratorsLoading;
}

let catalogOrderCache = null;
function catalogOrder(card) {
  if (!catalogOrderCache)
    catalogOrderCache = new Map(catalog.sets.map((s, i) => [s.id, i]));
  return catalogOrderCache.get(catalogSetId(card.setId)) ?? Infinity;
}

// Période où l'illustrateur a dessiné le plus de cartes (à égalité : la plus récente).
function illustratorEra(cards) {
  const counts = new Map();
  for (const card of cards) {
    const set = bySet.get(catalogSetId(card.setId));
    const block = set ? collectionBlock(set) : "Divers";
    counts.set(block, (counts.get(block) || 0) + 1);
  }
  return [...counts].sort(
    (a, b) =>
      b[1] - a[1] ||
      collectionBlockOrder.indexOf(a[0]) - collectionBlockOrder.indexOf(b[0]),
  )[0][0];
}

function illustratorCards() {
  return illustrators?.find((entry) => entry.name === currentIllustrator)
    ?.cards;
}

function illustratorsView() {
  $("#main").innerHTML =
    `<div class="catalog-selection-tools"><button class="back" id="back">← Retour à l’accueil</button></div>
    <p class="note">Les artistes qui dessinent les cartes Pokémon, rangés selon la période où ils ont illustré le plus de cartes. Touche un nom pour voir toutes ses cartes.</p>
    <div class="search"><input type="search" id="illustratorsearch" aria-label="Rechercher un illustrateur" placeholder="Nom de l’illustrateur…" value="${esc(query)}"></div>
    <p class="note result-total" id="resultcount" aria-live="polite"></p>
    <div id="groups">${illustrators ? "" : loading()}</div>`;
  $("#back").onclick = () => go("Accueil");
  $("#illustratorsearch").oninput = (e) => {
    query = e.target.value;
    drawIllustrators();
  };
  if (illustrators) drawIllustrators();
  else
    loadIllustrators()
      .then(() => page === "Illustrateurs" && drawIllustrators())
      .catch(() => {
        if (page !== "Illustrateurs") return;
        $("#groups").innerHTML =
          '<p role="alert">Impossible de charger les illustrateurs.</p><button class="primary" id="illustratorsretry">Réessayer</button>';
        $("#illustratorsretry").onclick = illustratorsView;
      });
}

function drawIllustrators() {
  const term = norm(query).trim();
  const { own } = playerHoldings();
  const found = illustrators.filter((entry) => norm(entry.name).includes(term));
  $("#resultcount").textContent =
    found.length + (found.length > 1 ? " illustrateurs" : " illustrateur");
  const groups = new Map();
  for (const entry of found) {
    if (!groups.has(entry.era)) groups.set(entry.era, []);
    groups.get(entry.era).push(entry);
  }
  $("#groups").className = "";
  $("#groups").innerHTML =
    [...groups]
      .sort(
        (a, b) =>
          collectionBlockOrder.indexOf(a[0]) -
          collectionBlockOrder.indexOf(b[0]),
      )
      .map(
        ([era, list]) =>
          `<details class="group" ${term ? "open" : ""}><summary>${esc(era)} <small class="group-count">${list.length}</small></summary><div class="series">${list
            .map((entry) => {
              const total = entry.cards.length,
                have = entry.cards.filter((c) => own.has(c.id)).length;
              return `<button class="set illustrator" data-illustrator="${esc(entry.name)}"><div class="row"><span class="illustrator-initial" aria-hidden="true">${esc(
                entry.name
                  .replace(/^[^\p{L}\p{N}]+/u, "")
                  .charAt(0)
                  .toUpperCase() || "?",
              )}</span><span class="setname">${esc(entry.name)}</span><span class="count"><b>${have}</b>/${total} │ <b>${Math.floor((have / total) * 100)}%</b></span></div><div class="bar"><i style="width:${Math.min(100, (have / total) * 100)}%"></i></div></button>`;
            })
            .join("")}</div></details>`,
      )
      .join("") || '<div class="empty">Aucun illustrateur trouvé.</div>';
  document
    .querySelectorAll("[data-illustrator]")
    .forEach((b) => (b.onclick = () => openIllustrator(b.dataset.illustrator)));
}

function openIllustrator(name) {
  if (page === "Illustrateurs") illustratorReturnScroll = window.scrollY;
  setBulkTarget(null);
  context = null;
  catalogHome = "Accueil";
  page = "Illustrateur";
  currentIllustrator = name;
  query = "";
  filter = newCardFilters();
  limit = 60;
  if (illustrators) {
    render();
    window.scrollTo(0, 0);
    return;
  }
  loadIllustrators()
    .then(() => {
      if (page !== "Illustrateur") return;
      render();
      window.scrollTo(0, 0);
    })
    .catch(() => toast("Impossible de charger les illustrateurs."));
}

function closeIllustrator() {
  page = "Illustrateurs";
  currentIllustrator = "";
  query = "";
  filter = newCardFilters();
  limit = 60;
  render();
  window.scrollTo(0, illustratorReturnScroll);
}

// Depuis la fiche d'une carte : le nom fourni par TCGdex peut différer en casse.
function openIllustratorNamed(name) {
  const wanted = norm(name).replace(/\s+/g, " ").trim();
  loadIllustrators()
    .then((list) => {
      const entry = list.find(
        (item) => norm(item.name).replace(/\s+/g, " ").trim() === wanted,
      );
      if (!entry)
        return toast("Aucune autre carte connue pour cet illustrateur.");
      closeModal();
      openIllustrator(entry.name);
    })
    .catch(() => toast("Impossible de charger les illustrateurs."));
}
