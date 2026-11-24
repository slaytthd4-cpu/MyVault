const { createHash } = require("node:crypto");

function canPlayDuel(user) {
  return Boolean(user && createHash("sha256").update(user.id).digest("hex") ===
    "5470a68e7079f4e6b067ec6ebc6b0ddd6fd9612aa7f79a4ee6f5b2fa5378afd3");
}

module.exports = { canPlayDuel };
