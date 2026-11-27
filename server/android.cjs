// Lien de confiance entre l'appli Android et dexvault.fr (docs/APPLI-ANDROID.md).
//
// Android ouvre l'appli en plein écran, sans barre d'adresse, seulement si
// https://dexvault.fr/.well-known/assetlinks.json nomme l'appli et l'empreinte
// de son certificat de signature. Ces informations sont publiques : rien de
// secret ici.
const ANDROID_PACKAGE = "fr.dexvault.app";

// Empreintes SHA-256 des certificats qui signent l'appli : la clé d'envoi, puis
// la clé de Google Play (Play Console → Test et publication → Intégrité de
// l'appli → Signature de l'appli). Format « AB:CD:… » (32 paires).
// Vide tant que l'appli n'existe pas : l'adresse répond alors 404.
const ANDROID_FINGERPRINTS = [];

const FINGERPRINT = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;

function assetLinks({
  packageName = ANDROID_PACKAGE,
  fingerprints = ANDROID_FINGERPRINTS,
} = {}) {
  if (!/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(packageName))
    throw Error("Nom d'appli Android invalide.");
  const list = fingerprints.map((f) => String(f).trim().toUpperCase());
  const wrong = list.find((f) => !FINGERPRINT.test(f));
  if (wrong !== undefined) throw Error("Empreinte Android invalide : " + wrong);
  if (!list.length) return null;
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: packageName,
        sha256_cert_fingerprints: [...new Set(list)],
      },
    },
  ];
}

module.exports = { assetLinks, ANDROID_PACKAGE };
