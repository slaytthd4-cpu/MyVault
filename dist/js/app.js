VaultInstall.init();
Offline.init();
Account.init()
  .then((user) => {
    if (user) return loadCatalog();
  })
  .then(() => {
    try {
      if (Account.user) {
        Friends.readInvite();
        Friends.watch();
        DuelInvites.watch();
        // Laisse l'animation d'ouverture se terminer avant de proposer.
        window.setTimeout(() => askForHandle().catch(() => {}), 2500);
      }
    } catch {
      /* Lien d'invitation illisible : on reste sur l'accueil. */
    }
  })
  .catch(() => {
    $("#main").innerHTML =
      '<p role="alert">Impossible de charger votre collection en ligne.</p><button class="primary" id="account-retry">Réessayer</button>';
    $("#account-retry").onclick = () => window.location.reload();
  });
