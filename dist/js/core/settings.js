function downloadText(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const legacyExportNames = {
  json: "myvault-sauvegarde-historique.json",
  text: "myvault-sauvegarde-historique-illisible.txt",
};
/** Fenêtre de consultation de la sauvegarde historique `myvault-v1`. */
function legacyBackupDialog(info) {
  const intro =
    '<h2>Ancienne sauvegarde de ce navigateur</h2><p class="note">Cette sauvegarde date du prototype, avant les comptes. Elle n’est rattachée à aucun compte : toute personne utilisant ce navigateur peut la voir. Elle existe uniquement dans ce navigateur, ce profil et ce site ; elle n’a jamais été envoyée au serveur.</p>';
  const keep =
    '<p class="note">Le téléchargement ne modifie ni ta collection en ligne ni cette sauvegarde, qui reste conservée dans le navigateur.</p>';
  if (info.status === "corrupt")
    return `${intro}<p class="note" role="alert">Son contenu est illisible ou n’a pas le format attendu. Aucun récapitulatif n’est possible, mais le texte enregistré peut être téléchargé tel quel.</p><button class="primary" id="legacy-download">Télécharger le contenu brut</button>${keep}`;
  const s = info.summary;
  const rows = [
    [s.copies, "exemplaire(s)", s.records + " ligne(s) de collection"],
    [s.binders, "classeur(s)"],
    [s.wishLists, "liste(s) de souhaits", s.wishEntries + " souhait(s)"],
    ...(s.lists ? [[s.lists, "autre(s) liste(s)"]] : []),
  ];
  return `${intro}<ul class="legacy-summary">${rows
    .map(
      ([n, label, detail]) =>
        `<li><b>${esc(n)}</b> ${esc(label)}${detail ? ` <small>· ${esc(detail)}</small>` : ""}</li>`,
    )
    .join(
      "",
    )}</ul>${info.status === "empty" ? '<p class="note">Cette sauvegarde ne contient aucune carte, aucun classeur et aucun souhait.</p>' : ""}<button class="primary" id="legacy-download">Télécharger l’export JSON</button>${keep}<p class="note">L’import de cette sauvegarde dans un compte n’est pas proposé pour le moment.</p>`;
}
function openLegacyBackup() {
  const info = CollectionStorage.inspectLegacy();
  if (!["valid", "empty", "corrupt"].includes(info.status)) {
    toast("Aucune ancienne sauvegarde n’est disponible dans ce navigateur.");
    return;
  }
  modal(legacyBackupDialog(info));
  $("#legacy-download").onclick = () =>
    info.status === "corrupt"
      ? downloadText(info.raw, legacyExportNames.text, "text/plain")
      : downloadText(info.raw, legacyExportNames.json, "application/json");
}
$("#settings").onclick = () => {
  if (!state) return;
  const local = CollectionStorage.load();
  const hasLocal = ["cards", "binders", "wishes", "lists"].some(
    (key) => local[key].length,
  );
  const legacy = ["valid", "empty", "corrupt"].includes(
    CollectionStorage.inspectLegacy().status,
  );
  modal(
    `<h2>MyVault</h2><p class="note">Ta collection est sauvegardée sur ton compte et se synchronise entre tes appareils.</p><button class="primary" id="export">Exporter ma collection</button>${hasLocal ? '<p class="note">Une ancienne collection est conservée dans ce navigateur.</p><button class="secondary" id="export-local">Exporter l’ancienne sauvegarde</button>' : ""}${hasLocal && CollectionSync.revision === 0 && ready ? '<button class="secondary" id="preview-local">Importer l’ancienne collection</button>' : ""}${legacy ? '<p class="note">Une sauvegarde du prototype, antérieure aux comptes, existe dans ce navigateur.</p><button class="secondary" id="legacy-open">Consulter l’ancienne sauvegarde du navigateur</button>' : ""}<p class="note">${catalog.cards.length.toLocaleString("fr-FR")} cartes et ${catalog.sets.length} extensions. Scans Pokécardex et TCGdex. Les illustrations et cartes restent la propriété de leurs ayants droit.</p>`,
  );
  function download(collection, name) {
    downloadText(JSON.stringify(collection, null, 2), name, "application/json");
  }
  if ($("#legacy-open")) $("#legacy-open").onclick = openLegacyBackup;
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
