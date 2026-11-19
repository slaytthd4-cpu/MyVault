/**
 * Valeur de la collection : cotes Cardmarket (via le serveur, /api/prices) et
 * valeurs saisies à la main dans les exemplaires, qui restent prioritaires.
 */
const marketPrices = new Map(); // cardId → cote ou null (pas de cote)

async function loadMarketPrices(ids, onProgress = () => {}) {
  const missing = [...new Set(ids)].filter((id) => !marketPrices.has(id));
  let done = ids.length - missing.length;
  onProgress(done, ids.length);
  for (let i = 0; i < missing.length; i += 100) {
    const chunk = missing.slice(i, i + 100);
    let prices = null;
    try {
      const response = await fetch(
        "/api/prices?ids=" + chunk.map(encodeURIComponent).join(","),
        { credentials: "same-origin", signal: AbortSignal.timeout(60000) },
      );
      if (response.ok) prices = (await response.json()).prices;
    } catch {}
    const unanswered = [];
    for (const id of chunk) {
      if (prices && id in prices) marketPrices.set(id, prices[id]);
      else unanswered.push(id);
    }
    done += chunk.length - unanswered.length;
    onProgress(done, ids.length);
    // Secours : si le serveur n'a pas pu joindre TCGdex, le navigateur le fait.
    const queue = [...unanswered];
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        while (queue.length) {
          const id = queue.shift(),
            card = byCard.get(id);
          try {
            if (card)
              marketPrices.set(
                id,
                cardmarketPrice(await fetchCardDetails(card, 10000)),
              );
          } catch {}
          onProgress(++done, ids.length);
        }
      }),
    );
  }
}

// Même lecture que le serveur (server/http/prices.cjs), pour le secours.
function cardmarketPrice(details) {
  const m = details?.pricing?.cardmarket;
  if (!m || m.unit !== "EUR") return null;
  const n = (value) =>
    Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
  return {
    trend: n(m.trend),
    low: n(m.low),
    avg1: n(m.avg1),
    avg7: n(m.avg7),
    avg30: n(m.avg30),
    trendHolo: n(m["trend-holo"]),
    avg7Holo: n(m["avg7-holo"]),
    avg30Holo: n(m["avg30-holo"]),
    updated: typeof m.updated === "string" ? m.updated : null,
  };
}

// Cote unitaire de l'exemplaire selon sa version (la cote « holo » de Cardmarket
// correspond aux reverses).
function unitMarketValue(record) {
  const price = marketPrices.get(record.cardId);
  if (!price) return null;
  if (/reverse/i.test(record.variant || "") && price.trendHolo)
    return price.trendHolo;
  return price.trend ?? price.avg30 ?? price.avg7 ?? null;
}

function collectionValuation(records = state.cards) {
  const result = {
    value: 0,
    valued: 0,
    unvalued: 0,
    spent: 0,
    spentValue: 0,
    withPurchase: 0,
    cards: new Map(),
    sets: new Map(),
  };
  for (const record of records) {
    const qty = Number(record.qty || 1),
      details = record.details || {};
    const manual = Number.isInteger(details.estimatedValueCents)
      ? details.estimatedValueCents / 100
      : null;
    const unit = manual ?? (record.cardId ? unitMarketValue(record) : null);
    if (unit === null) {
      result.unvalued += qty;
      continue;
    }
    const total = unit * qty;
    result.value += total;
    result.valued += qty;
    if (Number.isInteger(details.purchasePriceCents)) {
      result.spent += (details.purchasePriceCents / 100) * qty;
      result.spentValue += total;
      result.withPurchase += qty;
    }
    const key = record.cardId || "record:" + record.id;
    const entry = result.cards.get(key) || {
      key,
      cardId: record.cardId,
      name: record.name,
      qty: 0,
      value: 0,
      unit: 0,
    };
    entry.qty += qty;
    entry.value += total;
    entry.unit = Math.max(entry.unit, unit);
    result.cards.set(key, entry);
    const card = byCard.get(record.cardId);
    const setId = card ? catalogSetId(card.setId) : "";
    if (setId) result.sets.set(setId, (result.sets.get(setId) || 0) + total);
  }
  return result;
}

const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
});

function renderCollectionValue(section) {
  const ids = state.cards.filter((r) => r.cardId).map((r) => r.cardId);
  const draw = () => {
    if (!section.isConnected) return;
    const v = collectionValuation();
    const gain = v.spentValue - v.spent;
    const top = [...v.cards.values()]
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
    const sets = [...v.sets].sort((a, b) => b[1] - a[1]).slice(0, 12);
    const maxSet = sets[0]?.[1] || 1;
    section.innerHTML = `<div class="value-hero">
      <small>Valeur estimée de ma collection</small>
      <strong>${euros.format(v.value)}</strong>
      <span>${v.valued} exemplaire${v.valued > 1 ? "s" : ""} évalué${v.valued > 1 ? "s" : ""}${v.unvalued ? ` · ${v.unvalued} sans cote` : ""}</span>
    </div>
    ${
      v.withPurchase
        ? `<div class="value-pair">
      <div><small>Total dépensé</small><b>${euros.format(v.spent)}</b><span>${v.withPurchase} exemplaire${v.withPurchase > 1 ? "s" : ""} avec un prix d’achat</span></div>
      <div class="${gain >= 0 ? "up" : "down"}"><small>${gain >= 0 ? "Plus-value" : "Moins-value"}</small><b>${gain >= 0 ? "▲ +" : "▼ −"}${euros.format(Math.abs(gain))}</b><span>${v.spent ? `${gain >= 0 ? "+" : "−"}${Math.abs(Math.round((gain / v.spent) * 100))} % sur ces exemplaires` : "valeur actuelle de ces exemplaires"}</span></div>
    </div>`
        : '<p class="note">Ajoute un prix d’achat à tes exemplaires (fiche d’une carte → exemplaire) pour suivre ce que tu as dépensé et ta plus-value.</p>'
    }
    ${
      top.length
        ? `<h3>Mes cartes les plus chères</h3><ol class="value-top">${top
            .map((entry, i) => {
              const card = byCard.get(entry.cardId);
              return `<li><button type="button" class="value-row" ${card ? `data-value-card="${esc(card.id)}"` : "disabled"}><span class="value-rank">${i + 1}</span>${card ? art(card) : '<span class="cardart"></span>'}<span class="value-name"><b>${esc(card?.name || entry.name || "Carte")}</b><small>${card ? `${esc(card.setName)} · ${cardNumber(card)}` : "Fiche manuelle"}${entry.qty > 1 ? ` · ×${entry.qty}` : ""}</small></span><span class="value-amount">${euros.format(entry.value)}${entry.qty > 1 ? `<small>${euros.format(entry.unit)} l’unité</small>` : ""}</span></button></li>`;
            })
            .join("")}</ol>`
        : ""
    }
    ${
      sets.length
        ? `<h3>Valeur par extension</h3><div class="value-sets">${sets
            .map(([id, total]) => {
              const set = bySet.get(id);
              return `<button type="button" class="value-set" data-set="${esc(id)}"><span>${esc(set?.name || id)}</span><b>${euros.format(total)}</b><i style="width:${Math.max(2, (total / maxSet) * 100)}%"></i></button>`;
            })
            .join("")}</div>`
        : ""
    }
    <p class="note">Cote Cardmarket du jour (via TCGdex) selon la version de chaque exemplaire. Les valeurs que tu saisis toi-même sont prioritaires. Estimation indicative : l’état réel d’une carte change son prix.</p>`;
    section
      .querySelectorAll("[data-value-card]")
      .forEach(
        (b) =>
          (b.onclick = () =>
            cardDetail(b.dataset.valueCard, undefined, "Collection")),
      );
    section
      .querySelectorAll("[data-set]")
      .forEach((b) => (b.onclick = () => openSet(b.dataset.set)));
  };
  if (ids.every((id) => marketPrices.has(id))) return draw();
  section.innerHTML = `<div class="value-hero loading"><small>Valeur estimée de ma collection</small><strong>…</strong><span id="value-progress">Récupération des cotes…</span><span class="value-progress"><i></i></span></div>`;
  loadMarketPrices(ids, (done, total) => {
    const label = section.querySelector("#value-progress");
    const bar = section.querySelector(".value-progress i");
    if (label)
      label.textContent = `Récupération des cotes… ${done} / ${total} cartes`;
    if (bar) bar.style.width = (total ? (done / total) * 100 : 100) + "%";
  }).then(draw, draw);
}
