$("#settings").onclick = () => {
  if (!state) return;
  // Transferts masqués dans l’interface depuis le passage aux comptes en ligne.
  // Conserver le code d’import/export ci-dessous comme recours de secours.
  const showCollectionTransfers = false;
  if (!showCollectionTransfers) {
    modal(
      `<h2>MyVault</h2><p class="note">Ta collection est sauvegardée sur ton compte et se synchronise entre tes appareils.</p><p class="note">${catalog.cards.length.toLocaleString("fr-FR")} cartes et ${catalog.sets.length} extensions. Scans Pokécardex et TCGdex. Les illustrations et cartes restent la propriété de leurs ayants droit.</p>`,
    );
    return;
  }
  const local = CollectionStorage.load();
  const hasLocal = ["cards", "binders", "wishes", "lists"].some(
    (key) => local[key].length,
  );
  modal(
    `<h2>MyVault</h2><p class="note">Ta collection est sauvegardée sur ton compte et se synchronise entre tes appareils.</p><button class="primary" id="export">Exporter ma collection</button>${hasLocal ? '<p class="note">Une ancienne collection est conservée dans ce navigateur.</p><button class="secondary" id="export-local">Exporter l’ancienne sauvegarde</button>' : ""}${hasLocal && CollectionSync.revision === 0 && ready ? '<button class="secondary" id="preview-local">Importer l’ancienne collection</button>' : ""}<p class="note">${catalog.cards.length.toLocaleString("fr-FR")} cartes et ${catalog.sets.length} extensions. Scans Pokécardex et TCGdex. Les illustrations et cartes restent la propriété de leurs ayants droit.</p>`,
  );
  function download(collection, name) {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(collection, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $("#export").onclick = () => download(state, "myvault-collection.json");
  if ($("#export-local"))
    $("#export-local").onclick = () =>
      download(local, "myvault-ancienne-collection.json");
  if ($("#preview-local"))
    $("#preview-local").onclick = () => {
      const imported = migrateCatalogueCollection(local, catalog);
      for (const card of imported.cards) {
        card.qty = Number(card.qty || 1);
        if (!imported.binders.some((b) => b.id === card.binder))
          card.binder = "";
      }
      for (const binder of imported.binders)
        BinderModel.ensure(imported, binder);
      for (const list of [...imported.wishes, ...imported.lists])
        list.entries ||= [];
      const copies = imported.cards.reduce((sum, card) => sum + card.qty, 0);
      modal(
        `<h2>Importer depuis cet appareil</h2><p class="note">${esc(copies)} exemplaire(s), ${imported.binders.length} classeur(s) et ${imported.wishes.length} liste(s) de souhaits seront ajoutés à ton compte vide.</p><button class="primary" id="import-local">Importer dans mon compte</button><button class="secondary" id="cancel-import">Annuler</button>`,
      );
      $("#cancel-import").onclick = closeModal;
      $("#import-local").onclick = async () => {
        if (CollectionSync.revision !== 0) return;
        if (await CollectionSync.change(() => Object.assign(state, imported))) {
          closeModal();
          render();
          toast("Collection importée et synchronisée");
        }
      };
    };
};
