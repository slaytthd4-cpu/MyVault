// Le patch BPS1 est produit à partir de la cartouche US vérifiée et de la version duel.
function applySoulSilverPatch(source, patch, target) {
  const end = patch.length - 12;
  let cursor = 4;
  let written = 0;
  let sourceOffset = 0;
  let targetOffset = 0;
  function invalid() { throw new Error("Le correctif du duel est invalide."); }
  function number() {
    let value = 0;
    let weight = 1;
    while (cursor < end && weight <= 2 ** 35) {
      const byte = patch[cursor++];
      value += (byte & 127) * weight;
      if (byte & 128) return value;
      weight *= 128;
      value += weight;
    }
    invalid();
  }
  function displacement() {
    const n = number();
    return (n % 2 ? -1 : 1) * Math.floor(n / 2);
  }
  if (patch.length < 19 || String.fromCharCode(...patch.subarray(0, 4)) !== "BPS1") invalid();
  if (number() !== source.length || number() !== target.length) invalid();
  const metadataLength = number();
  cursor += metadataLength;
  while (written < target.length && cursor < end) {
    const instruction = number();
    const length = Math.floor(instruction / 4) + 1;
    if (written + length > target.length) invalid();
    switch (instruction % 4) {
      case 0:
        if (written + length > source.length) invalid();
        target.set(source.subarray(written, written + length), written);
        break;
      case 1:
        if (cursor + length > end) invalid();
        target.set(patch.subarray(cursor, cursor + length), written);
        cursor += length;
        break;
      case 2:
        sourceOffset += displacement();
        if (sourceOffset < 0 || sourceOffset + length > source.length) invalid();
        target.set(source.subarray(sourceOffset, sourceOffset + length), written);
        sourceOffset += length;
        break;
      case 3:
        targetOffset += displacement();
        if (targetOffset < 0 || targetOffset >= written) invalid();
        // Une copie BPS peut relire les octets qu’elle vient d’écrire.
        for (let i = 0; i < length; i++) target[written + i] = target[targetOffset++];
        break;
    }
    written += length;
  }
  if (written !== target.length || cursor !== end) invalid();
}
if (typeof module !== "undefined" && module.exports) module.exports = { applySoulSilverPatch };
