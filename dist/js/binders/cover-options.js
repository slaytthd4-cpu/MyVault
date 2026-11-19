// Choix communs au formulaire et à la validation des classeurs synchronisés.
const coverColors = {
  classic: "Classique",
  slate: "Ardoise",
  pearl: "Perle",
  midnight: "Minuit",
  ocean: "Océan",
  glacier: "Glacier",
  lagoon: "Lagon",
  emerald: "Émeraude",
  forest: "Forêt",
  lime: "Citron vert",
  honey: "Miel",
  copper: "Cuivre",
  ember: "Braise",
  coral: "Corail",
  ruby: "Rubis",
  rose: "Rose",
  sakura: "Sakura",
  orchid: "Orchidée",
  violet: "Violet nuit",
  indigo: "Indigo",
};
const coverPatterns = {
  plain: "Uni",
  stars: "Étoiles",
  holo: "Holographique",
  aurora: "Aurore boréale",
  prism: "Prisme",
  scales: "Écailles",
  gold: "Poussière d’or",
  orbits: "Orbites",
};
if (typeof module !== "undefined")
  module.exports = { coverColors, coverPatterns };
