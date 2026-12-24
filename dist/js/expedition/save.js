/**
 * Lecture des badges dans une sauvegarde de Pokémon Platine (512 Ko).
 * Le jeu garde deux copies de la partie ; on prend la plus récente dont la
 * somme de contrôle est juste, pour ne jamais lire une écriture en cours.
 */
const ExpeditionSave = {
  SIZE: 0xcf2c,
  FOOTER: 0x14,
  COPIES: [0, 0x40000],
  BADGES: 0x82,
  crc(bytes) {
    let crc = 0xffff;
    for (const byte of bytes) {
      crc ^= byte << 8;
      for (let i = 0; i < 8; i++)
        crc =
          crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc;
  },
  // Rend le nombre des badges (un bit par badge), ou null si rien de lisible.
  badges(bytes) {
    if (!bytes || bytes.length < 0x80000) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    let best = null;
    for (const start of this.COPIES) {
      const foot = start + this.SIZE - this.FOOTER;
      if (view.getUint32(foot + 8, true) !== this.SIZE) continue;
      const sum = view.getUint16(foot + 0x12, true);
      if (this.crc(bytes.subarray(start, foot)) !== sum) continue;
      const count = view.getUint32(foot + 4, true);
      if (!best || count > best.count)
        best = { count, badges: bytes[start + this.BADGES] };
    }
    return best && best.badges;
  },
};
if (typeof module !== "undefined") module.exports = ExpeditionSave;
