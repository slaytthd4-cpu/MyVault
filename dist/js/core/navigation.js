const nav = [
  ["Accueil", "⌂"],
  ["Classeurs", "▱"],
  ["Scan", "◎"],
  ["Souhaits", "♡"],
];
function go(p) {
  if (p === "Scan") {
    modal(
      '<h2>Scanner une carte</h2><p class="note">La reconnaissance photo arrive plus tard. Toutes les cartes disponibles sont déjà accessibles dans le catalogue.</p><button class="primary" id="scansearch">Rechercher une carte</button>',
    );
    $("#scansearch").onclick = () => {
      closeModal();
      openCatalog();
    };
    return;
  }
  page = p;
  context = null;
  query = "";
  filter = "all";
  limit = 60;
  render();
  window.scrollTo(0, 0);
}
function openCatalog(q = "", ctx = null) {
  page = "Catalogue";
  currentSet = "";
  query = q;
  filter = "all";
  limit = 60;
  context = ctx;
  render();
  window.scrollTo(0, 0);
}
function openSet(id) {
  page = "Extension";
  currentSet = id;
  query = "";
  filter = "all";
  limit = 60;
  context = null;
  render();
  window.scrollTo(0, 0);
}
function render() {
  document.body.classList.toggle("bulk-select", isBulkSelection());
  document.body.classList.toggle("binder-view", page === "Classeur");
  for (const id of ["#desktopnav", "#bottomnav"]) {
    $(id).innerHTML = nav
      .map(
        ([n, g]) =>
          `<button class="navbtn ${n === page || (n === "Classeurs" && page === "Classeur") || (n === "Accueil" && ["Extension", "Catalogue", "Mes cartes", "Statistiques"].includes(page)) ? "active" : ""} ${n === "Scan" ? "scan" : ""}" data-page="${n}"><span class="glyph">${g}</span><span>${n === "Scan" ? "Scanner" : n}</span></button>`,
      )
      .join("");
    $(id)
      .querySelectorAll("button")
      .forEach((b) => (b.onclick = () => go(b.dataset.page)));
  }
  $("#title").textContent =
    page === "Extension" ? bySet.get(currentSet)?.name || "Extension" : page;
  if (page === "Accueil") home();
  else if (["Catalogue", "Extension", "Mes cartes"].includes(page))
    catalogView();
  else if (page === "Statistiques") stats();
  else if (page === "Classeur") renderBinder();
  else collections();
  bindImages();
}
