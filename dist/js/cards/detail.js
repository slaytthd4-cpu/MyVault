async function cardDetail(id) {
  const c = byCard.get(id);
  if (!c) return;
  modal(
    `${art(c, true)}<span class="tag">${esc(c.setName)} · ${esc(c.localId)}/${c.official || "—"}</span><h2>${esc(c.name)}</h2>${c.editionLabel ? `<p class="note">${esc(c.editionLabel)}</p>` : ""}${c.imageUnavailable ? '<p class="note">Le scan de cette version reste à vérifier.</p>' : ""}<div id="cardmeta"><p class="note">Chargement des détails…</p></div><p id="owncount">${owned(id)} exemplaire(s) dans votre collection</p><label for="variant">Version</label><select id="variant"><option value="non précisée">Non précisée</option></select><label for="binder">Classeur</label><select id="binder"><option value="">Sans classeur</option>${state.binders.map((b) => `<option value="${b.id}" ${context?.key === "binders" && context.id === b.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select><button class="primary" id="own">＋ Ajouter à ma collection</button><button class="secondary" id="wish">♡ Ajouter aux souhaits</button><div id="copies"></div><p class="note">Images : ${imageSources(c).some((s) => s.includes("pokecardex")) ? "Pokécardex, avec TCGdex en secours" : "TCGdex"}. Les illustrations appartiennent à leurs ayants droit.</p>`,
  );
  activeCard = id;
  $("#own").onclick = async () => {
    if (
      !(await addOwned(c, $("#variant").value, $("#binder").value)) ||
      activeCard !== id
    )
      return;
    $("#owncount").textContent =
      owned(id) + " exemplaire(s) dans votre collection";
    drawCopies(c);
  };
  $("#wish").onclick = async () => {
    if (
      (await putWish(c, context?.key === "wishes" ? context.id : null)) &&
      $("#cardgrid")
    )
      drawCards();
  };
  drawCopies(c);
  try {
    const d = await fetchCardDetails(c, 18000);
    if (
      activeCard !== id ||
      !$("#modal").open ||
      !$("#cardmeta") ||
      !$("#variant")
    )
      return;
    $("#cardmeta").innerHTML =
      `<p class="note">${esc(d.rarity || "Rareté non renseignée")}${d.illustrator ? " · Illustration : " + esc(d.illustrator) : ""}</p>`;
    const select = $("#variant");
    for (const label of cardVariantLabels(d))
      select.add(new Option(label, label));
  } catch {
    if (activeCard === id && $("#cardmeta"))
      $("#cardmeta").innerHTML =
        '<p class="note">Détails supplémentaires temporairement indisponibles. Vous pouvez ajouter la carte.</p>';
  }
}
