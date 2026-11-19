$("#settings").onclick = () => {
  if (!state) return;
  modal(
    `<h2>MyVault</h2><p class="note">Ta collection est sauvegardée sur ton compte et se synchronise entre tes appareils.</p><p class="note">${catalog.cards.length.toLocaleString("fr-FR")} cartes et ${catalog.sets.length} extensions. Scans Pokécardex et TCGdex. Les illustrations et cartes restent la propriété de leurs ayants droit.</p>`,
  );
};
