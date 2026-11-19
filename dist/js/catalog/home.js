function collectionBlock(s) {
  if (s.id === "jumbo") return "Jumbos";
  if (s.id === "np") return "Promos";
  const names = {
    me: "Méga-Évolution",
    sv: "Écarlate et Violet",
    swsh: "Épée et Bouclier",
    sm: "Soleil et Lune",
    xy: "XY",
    bw: "Noir et Blanc",
    col: "Appel des légendes",
    hgss: "HeartGold SoulSilver",
    pl: "Platine",
    dp: "Diamant et Perle",
    ex: "EX",
    base: "Wizards",
    neo: "Wizards",
    ecard: "Wizards",
    pop: "Ligue Pokémon",
    tk: "Kit du Dresseur",
    mc: "McDonald's",
  };
  return names[s.serie?.id] || "Divers";
}

function home() {
  $("#main").innerHTML =
    `<form class="search" id="globalsearch"><input id="cardsearch" placeholder="Rechercher une carte dans le catalogue" aria-label="Rechercher une carte dans le catalogue"><button type="submit" class="searchgo" aria-label="Lancer la recherche">→</button></form><div class="home-image-tiles">${[
      "Mes cartes",
      "Statistiques",
      "Illustrateurs",
    ]
      .map(
        (name) =>
          `<button type="button" aria-label="${name}" data-tile="${name}"></button>`,
      )
      .join(
        "",
      )}</div><div class="sectionhead"><h2>Collection</h2><button class="browse-sets" id="browsesets">Parcourir les séries →</button></div>${choiceButtons("Présentation des séries", ["Liste", "Grille"], mode, "data-mode")}<div class="search"><input id="setsearch" placeholder="Rechercher une extension" aria-label="Rechercher une extension"></div><div id="groups">${ready ? "" : loading()}</div><p class="note">Catalogue TCGdex · Scans Pokécardex vérifiés pour les visuels complétés, images TCGdex en complément. Certaines images peuvent être indisponibles.</p>`;
  $("#browsesets").onclick = () => openCatalog();
  $("#globalsearch").onsubmit = (e) => {
    e.preventDefault();
    openCatalog($("#cardsearch").value);
  };
  document
    .querySelectorAll("[data-tile]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          ["Mes cartes", "Statistiques", "Illustrateurs"].includes(
            b.dataset.tile,
          )
            ? go(b.dataset.tile)
            : modal(
                `<h2>${b.dataset.tile}</h2><p class="note">Cet espace n’est pas encore connecté.</p>`,
              )),
    );
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.onclick = () => {
      mode = b.dataset.mode;
      document
        .querySelectorAll("[data-mode]")
        .forEach((x) =>
          x.setAttribute("aria-pressed", String(x.dataset.mode === mode)),
        );
      drawGroups($("#setsearch").value);
    };
  });
  $("#setsearch").oninput = (e) => drawGroups(e.target.value);
  if (ready) drawGroups("");
  if ($("#retry")) $("#retry").onclick = loadCatalog;
}
function drawGroups(q) {
  if (!ready) return;
  q = norm(q);
  const counts = countsBySet();
  const grouped = new Map();
  for (const s of catalog.sets) {
    const group = collectionBlock(s);
    if (!grouped.has(group)) grouped.set(group, []);
    grouped.get(group).push(s);
  }
  $("#groups").className = mode === "Grille" ? "grid" : "";
  $("#groups").innerHTML =
    [...grouped]
      .sort(
        (a, b) =>
          collectionBlockOrder.indexOf(a[0]) -
          collectionBlockOrder.indexOf(b[0]),
      )
      .map(([name, sets]) => {
        const found = sets.filter((s) =>
          norm(seriesKeywords(s) + " " + name).includes(q),
        );
        if (!found.length) return "";
        // Grille : toutes les extensions visibles d'un coup, sous le nom de la série.
        const [open, close] =
          mode === "Grille"
            ? [
                `<section class="group group-grid"><h3>${esc(name)}</h3>`,
                "</section>",
              ]
            : [
                `<details class="group" ${q ? "open" : ""}><summary>${esc(name)}</summary>`,
                "</details>",
              ];
        return `${open}<div class="series">${found
          .map((s) => {
            const n = counts.get(s.id) || 0,
              total = s.available;
            return `<button class="set" data-set="${esc(s.id)}"><div class="row">${setLogo(s)}<span class="code">${esc(setLogos[s.id] || imageMap[s.id] || s.id.toUpperCase())}</span><span class="setname">${esc(s.name)}</span><span class="count"><b>${n}</b>/${total} │ <b>${total ? Math.floor((n / total) * 100) : 0}%</b></span></div><div class="bar"><i style="width:${total ? Math.min(100, (n / total) * 100) : 0}%"></i></div></button>`;
          })
          .join("")}</div>${close}`;
      })
      .join("") || '<div class="empty">Aucune extension trouvée.</div>';
  document
    .querySelectorAll("[data-set]")
    .forEach((b) => (b.onclick = () => openSet(b.dataset.set)));
}
