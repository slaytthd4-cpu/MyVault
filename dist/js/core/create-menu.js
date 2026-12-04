/**
 * Bouton rouge ➕ au-dessus de la barre du bas (téléphone) : le menu « Créer ».
 * Seulement avec la nouvelle navigation (newNavigation, core/navigation.js).
 * Caché sur le Scanner, dans un classeur, dans une conversation, pendant une sélection de cartes et
 * quand le clavier recouvre la barre. Les actions encore en construction
 * (docs/COMMUNAUTE.md) sont montrées grisées avec « Bientôt ».
 */
const CreateMenu = {
  sync() {
    const button = $("#create");
    if (!button) return;
    button.hidden =
      !Account.user ||
      !newNavigation() ||
      bottomNav.hidden ||
      ["Scan", "Classeur", "Conversation"].includes(page) ||
      isBulkSelection();
  },
  open() {
    const soon = [
      ["✍️", "Publier un post"],
      ["🔄", "Proposer un échange"],
      ["🔍", "Demander « Vrai ou faux ? »"],
      ["🏷️", "Vendre une carte"],
    ];
    modal(`<h2>Créer</h2>
      <div class="create-menu">
        <button type="button" data-create="scan"><span aria-hidden="true">📷</span>Scanner une carte</button>
        <button type="button" data-create="search"><span aria-hidden="true">🃏</span>Chercher une carte à ajouter</button>
        <button type="button" data-create="wave"><span aria-hidden="true">👋</span>Faire coucou à un ami</button>
        ${soon.map(([icon, label]) => `<button type="button" disabled><span aria-hidden="true">${icon}</span>${label}<small>Bientôt</small></button>`).join("")}
      </div>`);
    const actions = {
      scan: () => visitSection("Scan"),
      search: () => openCatalog("", null, "Cartes"),
      wave: () => openCommunity("fil"),
    };
    $("#modalbody")
      .querySelectorAll("[data-create]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            closeModal();
            actions[b.dataset.create]();
          }),
      );
  },
};
$("#create").onclick = () => CreateMenu.open();
