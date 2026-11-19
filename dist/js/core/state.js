let state;
let catalog = { sets: [], cards: [] },
  byCard = new Map(),
  bySet = new Map(),
  loadError = false,
  ready = false,
  page = "Accueil",
  mode = "Liste",
  currentSet = "",
  query = "",
  filter = "all",
  limit = 60,
  context = null,
  activeCard = null;
