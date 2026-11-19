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
function toast(s) {
  clearTimeout(toastTimer);
  $("#toast").textContent = s;
  $("#toast").style.display = "block";
  toastTimer = setTimeout(() => ($("#toast").style.display = "none"), 3200);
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
