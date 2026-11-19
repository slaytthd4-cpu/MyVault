const imageMap = {
  me01: "MEG",
  me02: "PFL",
  "me02.5": "ASC",
  me03: "POR",
  me04: "CRI",
  me05: "PBL",
  me06: "DLR",
  "sv03.5": "MEW",
  sv04: "PAR",
  "sv04.5": "PAF",
  sv05: "TEF",
  sv06: "TWM",
  "sv06.5": "SFA",
  sv07: "SCR",
  sv08: "SSP",
  "sv08.5": "PRE",
  sv09: "JTG",
  sv10: "DRI",
  "sv10.5w": "WHT",
  "sv10.5b": "BLK",
};
function imageSources(c, high = false) {
  const list = [];
  if (c.imageUnavailable) return list;
  if (c.scanUrl) list.push(c.scanUrl);
  const code = imageMap[c.setId];
  if (!c.scanUrl && code && /^\d+$/.test(c.localId))
    list.push(
      `https://pokecardex-scans.b-cdn.net/sets/${code}/FR/${Number(c.localId)}.jpg?class=hd`,
    );
  if (c.image) list.push(c.image + (high ? "/high.webp" : "/low.webp"));
  return list;
}
function art(c, high = false) {
  const sources = imageSources(c, high);
  return `<div class="cardart">${sources.length ? `<img src="${esc(sources[0])}" data-fallback="${esc(sources[1] || "")}" loading="${high ? "eager" : "lazy"}" decoding="async" alt="${esc(c.name)} — ${esc(c.localId)}" referrerpolicy="no-referrer">` : ""}<span class="missing-art" ${sources.length ? "hidden" : ""}>◈<small>Visuel indisponible</small></span></div>`;
}

document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (
      !(img instanceof HTMLImageElement) ||
      !img.matches(".cardart img[data-fallback]")
    )
      return;
    if (img.dataset.fallback) {
      const fallback = img.dataset.fallback;
      img.dataset.fallback = "";
      img.src = fallback;
    } else {
      img.hidden = true;
      const placeholder = img.nextElementSibling;
      if (placeholder) placeholder.hidden = false;
    }
  },
  true,
);
