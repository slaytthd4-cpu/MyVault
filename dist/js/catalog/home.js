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
    `<form class="search" id="globalsearch"><input id="cardsearch" placeholder="Rechercher une carte dans le catalogue" aria-label="Rechercher une carte dans le catalogue"><button type="submit" class="searchgo" aria-label="Lancer la recherche">→</button></form><section class="home-hero" id="home-hero" aria-label="Ma collection en bref">${ready ? "" : '<span class="skeleton skeleton-row"></span>'}</section><div class="home-image-tiles">${[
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
      )}</div><div class="sectionhead"><h2>Collection</h2><button class="browse-sets" id="browsesets">Parcourir les séries →</button></div>${choiceButtons("Présentation des séries", ["Liste", "Grille"], mode, "data-mode")}<div class="search"><input id="setsearch" placeholder="Rechercher une extension" aria-label="Rechercher une extension"></div><div id="groups">${ready ? "" : loading("rows")}</div><p class="note">Catalogue TCGdex · Scans Pokécardex vérifiés pour les visuels complétés, images TCGdex en complément. Certaines images peuvent être indisponibles.</p>`;
  $("#browsesets").onclick = () => openCatalog();
  if (ready) {
    drawHomeHero($("#home-hero"));
    drawBadgeNudge($("#home-hero"));
  }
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

// Haut de l'accueil : la collection en bref, les dernières cartes ajoutées et
// l'extension la plus avancée.
function drawHomeHero(section) {
  const copies = state.cards.reduce((n, r) => n + Number(r.qty || 1), 0);
  if (!copies) {
    section.innerHTML = `<div class="hero-welcome"><strong>Bienvenue sur MyVault</strong><p>Ajoute tes premières cartes depuis le catalogue : ta collection, sa valeur et tes progrès s'afficheront ici.</p><button class="primary" id="hero-start" type="button">Parcourir les séries</button></div>`;
    $("#hero-start").onclick = () => openCatalog();
    return;
  }
  const counts = countsBySet();
  let best = null;
  for (const [id, have] of counts) {
    const set = bySet.get(id);
    if (!set?.available) continue;
    const ratio = have / set.available;
    if (!best || ratio > best.ratio) best = { set, have, ratio };
  }
  const recent = [];
  const seen = new Set();
  for (let i = state.cards.length - 1; i >= 0 && recent.length < 12; i--) {
    const card = byCard.get(state.cards[i].cardId);
    if (card && !seen.has(card.id)) {
      seen.add(card.id);
      recent.push(card);
    }
  }
  section.innerHTML = `<button class="hero-summary" type="button" id="hero-stats">
      <span class="hero-label">Ma collection</span>
      <span class="hero-value" id="hero-value"><span class="skeleton skeleton-text"></span></span>
      <span class="hero-facts"><b>${copies.toLocaleString("fr-FR")}</b> carte${copies > 1 ? "s" : ""} · <b>${counts.size}</b> extension${counts.size > 1 ? "s" : ""} commencée${counts.size > 1 ? "s" : ""}</span>
      <span class="hero-trend" id="hero-trend"></span>
      <span class="hero-more" aria-hidden="true">Statistiques ›</span>
    </button>
    ${
      recent.length
        ? `<div class="hero-recent"><h2>Ajoutées récemment</h2><div class="hero-rail">${recent
            .map(
              (c) =>
                `<button type="button" class="hero-card" data-hero-card="${esc(c.id)}" aria-label="${esc(c.name)}">${art(c)}</button>`,
            )
            .join("")}</div></div>`
        : ""
    }
    ${
      best
        ? `<button class="hero-best" type="button" data-set="${esc(best.set.id)}">${setLogo(best.set)}<span class="hero-best-text"><small>Ta meilleure extension</small><strong>${esc(best.set.name)}</strong><span class="hero-best-count">${best.have} / ${best.set.available} · ${Math.floor(best.ratio * 100)} %</span><span class="bar"><i style="width:${Math.min(100, best.ratio * 100)}%"></i></span></span></button>`
        : ""
    }`;
  $("#hero-stats").onclick = () => go("Statistiques");
  section.insertAdjacentHTML(
    "beforeend",
    '<button type="button" class="doubles-link" id="hero-doubles" hidden></button>',
  );
  showDoublesLink($("#hero-doubles"));
  section
    .querySelectorAll("[data-hero-card]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          cardDetail(b.dataset.heroCard, recent, "Collection")),
    );
  const bestButton = section.querySelector(".hero-best");
  if (bestButton) bestButton.onclick = () => openSet(bestButton.dataset.set);
  loadMarketPrices(
    state.cards.filter((r) => r.cardId).map((r) => r.cardId),
  ).then((ok) => {
    const el = $("#hero-value");
    if (el)
      el.textContent = ok ? euros.format(collectionValuation().value) : "—";
  });
  // Petite courbe des 30 derniers jours, dès qu'il y a deux points.
  loadValueHistory()
    .then((data) => {
      const trend = $("#hero-trend");
      const points = pointsInPeriod(data.points, "30", data.today);
      if (!trend || points.length < 2) return;
      const change = historyChange(points);
      trend.innerHTML = `${historySparkline(points)}<span class="${change.up ? "up" : "down"}">${changeText(change)} <small>sur ${Math.round((dayDate(points.at(-1).day) - dayDate(points[0].day)) / 86400000)} j</small></span>`;
    })
    .catch(() => {});
}
