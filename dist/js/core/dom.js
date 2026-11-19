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
function modal(html) {
  activeCard = null;
  $("#modalbody").innerHTML = html;
  $("#modal").classList.toggle("card-view", !!$("#modalbody>.cardart"));
  if (!$("#modal").open) $("#modal").showModal();
  $("#modal").scrollTop = 0;
  bindImages();
}
function closeModal() {
  activeCard = null;
  $("#modal").close();
}
$(".close").onclick = closeModal;
$("#modal").addEventListener("close", () => (activeCard = null));
