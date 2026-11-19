const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  norm = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
let toastTimer;
// Les messages qui signalent un refus ou un problème ; les autres confirment une action.
const toastWarnings =
  /^(Impossible|Aucune|Ce |Cet |Cette |Ces |Il reste|Le catalogue a changé|Ta collection a)/;
function toast(
  message,
  kind = toastWarnings.test(message) ? "warning" : "success",
) {
  const el = $("#toast");
  clearTimeout(toastTimer);
  el.dataset.kind = kind;
  el.innerHTML = `<span class="toast-icon" aria-hidden="true">${kind === "warning" ? "!" : "✓"}</span><span class="toast-text"></span>`;
  el.querySelector(".toast-text").textContent = message;
  el.classList.remove("show");
  void el.offsetWidth; // relance l'animation si un message en remplace un autre
  el.classList.add("show");
  toastTimer = setTimeout(
    () => el.classList.remove("show"),
    kind === "warning" ? 4000 : 2600,
  );
}
let modalParent = null;
function modal(html, onBack = null) {
  modalParent = onBack;
  activeCard = null;
  $("#modal").onkeydown = null;
  $("#modalbody").innerHTML = html;
  $("#modal").classList.toggle("gallery-dialog", !!$(".card-stage"));
  const heading = $("#modalbody h2");
  if (heading) {
    if (!heading.id) heading.id = "modal-title";
    $("#modal").setAttribute("aria-labelledby", heading.id);
  } else $("#modal").removeAttribute("aria-labelledby");
  $("#modal").classList.toggle(
    "card-view",
    !!$("#modalbody>.cardart, #modalbody>.card-stage"),
  );
  if (!$("#modal").open) $("#modal").showModal();
  $("#modal").scrollTop = 0;
}
function closeModal() {
  activeCard = null;
  $("#modal").close();
}
$(".close").onclick = closeModal;
$("#modal").addEventListener("close", () => (activeCard = null));
