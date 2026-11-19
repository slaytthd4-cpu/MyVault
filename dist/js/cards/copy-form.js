function openCopyForm(card, onSaved) {
  const dialog = $("#copy-dialog");
  if (dialog.open) return;
  dialog.innerHTML = `<form id="copy-form">
    <div class="copy-header">
      <h2 id="copy-title" tabindex="-1" autofocus>Ajouter à ma collection</h2>
      <p id="copy-card">${esc(card.name)} · ${esc(card.setName)} · ${cardNumber(card)}</p>
    </div>
    <div class="copy-fields">
      <label>Quantité<input name="quantity" type="number" inputmode="numeric" min="1" max="100000" step="1" value="1" required></label>
      <label>État<select name="condition">
        <option value="">Non renseigné</option><option>Mint</option><option>Near Mint</option><option>Excellent</option><option>Good</option><option>Light Played</option><option>Played</option><option>Poor</option>
      </select></label>
      <label>Version / finition<select name="variant"><option value="non précisée">Non précisée</option></select></label>
      <label>Classeur<select name="binder"><option value="">Sans classeur</option>${state.binders.map((b) => `<option value="${esc(b.id)}" ${context?.key === "binders" && context.id === b.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>
      <label class="copy-wide">Gradation<input name="grade" type="text" maxlength="80" placeholder="PSA 10, CGC 9…"></label>
      <label>Prix d’achat unitaire (€)<input name="purchasePrice" type="text" inputmode="decimal" maxlength="13" pattern="[0-9]+([,.][0-9]{1,2})?" placeholder="Ex. 12,50"></label>
      <label>Valeur estimée unitaire (€)<input name="estimatedValue" type="text" inputmode="decimal" maxlength="13" pattern="[0-9]+([,.][0-9]{1,2})?" placeholder="Ex. 15,00"></label>
      <label>Date d’achat<input name="purchaseDate" type="date" max="9999-12-31"></label>
      <label>Provenance<input name="source" type="text" maxlength="160" placeholder="Boutique, échange…"></label>
      <label class="copy-wide">Notes<textarea name="notes" maxlength="2000" rows="3"></textarea></label>
    </div>
    <div class="copy-actions">
      <p id="copy-error" role="alert" hidden></p>
      <button type="button" class="copy-cancel">Annuler</button>
      <button class="primary" type="submit">Confirmer l’ajout</button>
    </div>
  </form>`;
  const form = dialog.querySelector("form");
  const submit = form.querySelector('[type="submit"]');
  const cancel = form.querySelector(".copy-cancel");
  const error = form.querySelector('[role="alert"]');
  fetchCardDetails(card, 10000)
    .then((details) => {
      if (!form.isConnected) return;
      for (const label of cardVariantLabels(details))
        form.elements.variant.add(new Option(label, label));
    })
    .catch(() => {});
  cancel.onclick = () => dialog.close();
  dialog.oncancel = (event) => {
    if (submit.disabled) event.preventDefault();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const values = new FormData(form);
    const details = {};
    for (const key of [
      "condition",
      "grade",
      "purchaseDate",
      "source",
      "notes",
    ]) {
      const value = values.get(key).trim();
      if (value) details[key] = value;
    }
    for (const key of ["purchasePrice", "estimatedValue"]) {
      const value = values.get(key);
      if (value) {
        const [euros, cents = ""] = value.replace(",", ".").split(".");
        details[key + "Cents"] =
          Number(euros) * 100 + Number(cents.padEnd(2, "0"));
      }
    }
    submit.disabled = cancel.disabled = true;
    error.hidden = true;
    try {
      const saved = await addOwned(
        card,
        values.get("variant"),
        values.get("binder"),
        Number(values.get("quantity")),
        Object.keys(details).length ? details : undefined,
      );
      if (saved) {
        dialog.close();
        onSaved?.();
      } else {
        error.textContent =
          $("#toast .toast-text")?.textContent ||
          "L’ajout n’a pas pu être confirmé.";
        error.hidden = false;
      }
    } finally {
      submit.disabled = cancel.disabled = false;
    }
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}
