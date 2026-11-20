/**
 * Empreinte visuelle d'une carte, pour la reconnaître à la caméra.
 *
 * La carte (redressée dans le cadre) est réduite à 32 × 44 niveaux de gris,
 * puis on compare chaque case à sa voisine (à droite, et en dessous) sur une
 * grille de 16 × 16 : 512 bits qui décrivent les formes de l'illustration et
 * du texte, peu sensibles à la luminosité, aux reflets légers et au flou.
 * Les mêmes fonctions servent à fabriquer l'index du catalogue
 * (catalogue/build-card-hashes.cjs) et sur le téléphone : même calcul partout.
 */
const HASH_W = 32,
  HASH_H = 44,
  HASH_BITS = 512,
  HASH_BYTES = 64;

// Zone utile de la carte : on laisse de côté le bord, sensible au cadrage.
const HASH_MARGIN_X = 0.05,
  HASH_MARGIN_Y = 0.04;

// rgba (Uint8ClampedArray de HASH_W × HASH_H × 4) → niveaux de gris.
function grayOf(rgba) {
  const gray = new Float32Array(HASH_W * HASH_H);
  for (let i = 0; i < gray.length; i++)
    gray[i] =
      0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return gray;
}

// Moyenne d'une case de la grille 17 × 17 posée sur l'image réduite.
function cell(gray, cx, cy) {
  const x0 = Math.floor((cx * HASH_W) / 17),
    x1 = Math.max(x0 + 1, Math.floor(((cx + 1) * HASH_W) / 17));
  const y0 = Math.floor((cy * HASH_H) / 17),
    y1 = Math.max(y0 + 1, Math.floor(((cy + 1) * HASH_H) / 17));
  let sum = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) sum += gray[y * HASH_W + x];
  return sum / ((x1 - x0) * (y1 - y0));
}

function hashFromRgba(rgba) {
  const gray = grayOf(rgba);
  const grid = [];
  for (let y = 0; y < 17; y++)
    for (let x = 0; x < 17; x++) grid.push(cell(gray, x, y));
  const bytes = new Uint8Array(HASH_BYTES);
  let bit = 0;
  const push = (on) => {
    if (on) bytes[bit >> 3] |= 1 << (bit & 7);
    bit++;
  };
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) push(grid[y * 17 + x] < grid[y * 17 + x + 1]);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++)
      push(grid[y * 17 + x] < grid[(y + 1) * 17 + x]);
  return bytes;
}

// Dessine la zone utile d'une image (carte entière, déjà redressée) à la
// taille de l'empreinte. `source` : image, vidéo ou canevas ; `box` : la
// partie de la source qui contient la carte.
function hashFromSource(source, box, canvas) {
  canvas.width = HASH_W;
  canvas.height = HASH_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const sx = box.x + box.w * HASH_MARGIN_X,
    sy = box.y + box.h * HASH_MARGIN_Y,
    sw = box.w * (1 - 2 * HASH_MARGIN_X),
    sh = box.h * (1 - 2 * HASH_MARGIN_Y);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, HASH_W, HASH_H);
  return hashFromRgba(ctx.getImageData(0, 0, HASH_W, HASH_H).data);
}

// Nombre de bits différents (0 = identique, 512 = opposé).
const POPCOUNT = new Uint8Array(256).map((_, i) => {
  let n = 0;
  for (let v = i; v; v >>= 1) n += v & 1;
  return n;
});
function hashDistance(a, aOffset, b, bOffset = 0) {
  let d = 0;
  for (let i = 0; i < HASH_BYTES; i++)
    d += POPCOUNT[a[aOffset + i] ^ b[bOffset + i]];
  return d;
}

if (typeof module !== "undefined")
  module.exports = {
    HASH_W,
    HASH_H,
    HASH_BITS,
    HASH_BYTES,
    hashFromRgba,
    hashDistance,
  };
