VaultInstall.init();
Offline.init();
Account.init()
  .then((user) => {
    if (user) return loadCatalog();
  })
  .catch(() => {
    $("#main").innerHTML =
      '<p role="alert">Impossible de charger votre collection en ligne.</p><button class="primary" id="account-retry">Réessayer</button>';
    $("#account-retry").onclick = () => window.location.reload();
  });
