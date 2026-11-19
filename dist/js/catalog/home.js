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
    `<form class="search" id="globalsearch"><input id="cardsearch" placeholder="Rechercher une carte dans le catalogue" aria-label="Rechercher une carte dans le catalogue"><button type="submit" class="searchgo" aria-label="Lancer la recherche">→</button></form><div class="tiles">${[
      ["Mes cartes", "Votre collection personnelle", "▱"],
      ["Statistiques", "Votre progression en un regard", "↗"],
      ["Illustrateurs", "Explorer les artistes", "✎"],
    ]
      .map(
        ([n, s, i]) =>
          `<button class="tile" data-tile="${n}"><strong>${n}</strong><small>${s}</small><span class="art">${i}</span></button>`,
      )
      .join(
        "",
      )}</div><div class="sectionhead"><h2>Collection</h2><span class="tag">◎ Français</span></div><div class="switch"><button data-mode="Liste">Liste</button><button data-mode="Grille">Grille</button></div><div class="search"><input id="setsearch" placeholder="Rechercher une extension" aria-label="Rechercher une extension"></div><div id="groups">${ready ? "" : loading()}</div><p class="note">Catalogue TCGdex · Scans Pokécardex vérifiés pour les visuels complétés, images TCGdex en complément. Certaines images peuvent être indisponibles.</p>`;
  $("#globalsearch").onsubmit = (e) => {
    e.preventDefault();
    openCatalog($("#cardsearch").value);
  };
  document
    .querySelectorAll("[data-tile]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          ["Mes cartes", "Statistiques"].includes(b.dataset.tile)
            ? go(b.dataset.tile)
            : modal(
                `<h2>${b.dataset.tile}</h2><p class="note">Cet espace n’est pas encore connecté.</p>`,
              )),
    );
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === mode);
    b.onclick = () => {
      mode = b.dataset.mode;
      document
        .querySelectorAll("[data-mode]")
        .forEach((x) => x.classList.toggle("active", x.dataset.mode === mode));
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
          norm(
            s.name + " " + s.id + " " + name + " " + (s.serie?.name || ""),
          ).includes(q),
        );
        if (!found.length) return "";
        return `<details class="group" ${q ? "open" : ""}><summary>${esc(name)}</summary><div class="series">${found
          .map((s) => {
            const n = count(s.id),
              total = s.available;
            return `<button class="set" data-set="${esc(s.id)}"><div class="row">${setLogo(s)}<span class="code">${esc(setLogos[s.id]?.code || imageMap[s.id] || s.id.toUpperCase())}</span><span class="setname">${esc(s.name)}</span><span class="count"><b>${n}</b>/${total} │ <b>${total ? Math.floor((n / total) * 100) : 0}%</b></span></div><div class="bar"><i style="width:${total ? Math.min(100, (n / total) * 100) : 0}%"></i></div></button>`;
          })
          .join("")}</div></details>`;
      })
      .join("") || '<div class="empty">Aucune extension trouvée.</div>';
  document
    .querySelectorAll("[data-set]")
    .forEach((b) => (b.onclick = () => openSet(b.dataset.set)));
}
