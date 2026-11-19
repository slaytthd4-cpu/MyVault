const { readFile, stat } = require("node:fs/promises");
const { gzip } = require("node:zlib");
const { promisify } = require("node:util");
const compress = promisify(gzip);

// Seul le catalogue public est partagé entre requêtes.
function catalogueRoute(file) {
  let cached;
  return async (req, res, next) => {
    res.vary("Accept-Encoding");
    if (
      req.headers.range ||
      req.acceptsEncodings("gzip", "identity") !== "gzip" ||
      !req.headers["accept-encoding"]
    )
      return next();
    const info = await stat(file);
    const tag = `W/"catalog-${info.size}-${info.mtimeMs}-gz"`;
    res
      .set("ETag", tag)
      .set("Cache-Control", "public, max-age=0, must-revalidate");
    if (req.fresh) return res.status(304).end();
    if (cached?.tag !== tag) {
      const bytes = readFile(file).then(compress);
      cached = { tag, bytes };
      bytes.catch(() => {
        if (cached?.bytes === bytes) cached = undefined;
      });
    }
    res
      .type("application/json")
      .set("Content-Encoding", "gzip")
      .send(await cached.bytes);
  };
}
module.exports = { catalogueRoute };
