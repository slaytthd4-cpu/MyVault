const { createHash } = require("node:crypto");

const accounts = [
  "5470a68e7079f4e6b067ec6ebc6b0ddd6fd9612aa7f79a4ee6f5b2fa5378afd3",
  "69e911689b0213bb7ac465061f1b5a37e7a35b344612fe629330bb21c4973e86",
];

function duelSeat(user) {
  if (!user) return -1;
  return accounts.indexOf(createHash("sha256").update(user.id).digest("hex"));
}

module.exports = { duelSeat, canPlayDuel: (user) => duelSeat(user) !== -1 };
