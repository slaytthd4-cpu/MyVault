(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const input = byId("rom");
  const start = byId("start");
  const status = byId("status");
  const base = "/api/duel/ds/";
  const romSize = 128 * 1024 * 1024;
  const romHash = "51d0f94a16af7d77c067b4cb7d821ba890a13203a2e2c76049623332c0582e20";
  const patchHash = "1a0bb4efa1b38640549e9b4a1e53d84c34043e252674b9234b709e07043dde82";
  let cartridge;
  let player;
  let muted = false;

  async function digest(bytes) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
  }

  async function prepare(file) {
    if (file.size !== romSize) throw new Error("Choisis une cartouche SoulSilver USA complète (.nds, 128 Mio).");
    const source = new Uint8Array(await file.arrayBuffer());
    if (await digest(source) !== romHash) {
      throw new Error("Cette édition ne correspond pas au duel. Il faut SoulSilver USA d’origine, en anglais.");
    }
    const response = await fetch(base + "duel.bps");
    if (!response.ok) throw new Error("Le correctif est indisponible. Vérifie ta connexion à MyVault.");
    const patch = new Uint8Array(await response.arrayBuffer());
    if (await digest(patch) !== patchHash) throw new Error("Le correctif reçu est incomplet.");
    const target = new Uint8Array(romSize);
    applySoulSilverPatch(source, patch, target);
    return target;
  }

  // Le noyau est servi par MyVault. Le fichier du joueur reste dans la mémoire locale.
  class SoulSilver extends EmulatorJS {
    checkForUpdates() { /* Version et noyau fixés dans le dépôt. */ }
    async downloadGameCore() {
      if (!this.supportsWebgl2) {
        this.startGameError();
        return;
      }
      try {
        this.extensions = ["nds"];
        this.coreName = "DeSmuME";
        this.defaultCoreOpts = { supportsMouse: true };
        this.saveFileExt = "dsv";
        this.Module = await window.EJS_Runtime({
          canvas: this.canvas,
          parent: this.elements.parent,
          noInitialRun: true,
          callbacks: {},
          locateFile: () => base + "vendor/desmume.wasm",
          getSavExt: () => ".dsv",
        });
        this.downloadFiles();
      } catch {
        this.startGameError("Le moteur Nintendo DS n’a pas pu démarrer.");
      }
    }
    async downloadRom() {
      this.fileName = "MyVault-SoulSilver.nds";
      this.gameManager.FS.writeFile("/" + this.fileName, cartridge, { canOwn: true });
      cartridge = null;
    }
    startGameError() {
      cartridge = null;
      byId("game").hidden = true;
      status.textContent = this.supportsWebgl2
        ? "Le moteur Nintendo DS a rencontré une erreur. Recharge la page pour réessayer."
        : "Ce navigateur doit prendre en charge WebGL 2 pour afficher le combat.";
    }
  }

  function createPlayer() {
    return new SoulSilver("#screens", {
      system: "desmume", gameUrl: "MyVault-SoulSilver.nds", gameName: "MyVault-SoulSilver",
      dataPath: base + "vendor/", startOnLoad: true, disableDatabases: true,
      disableLocalStorage: true, threads: false, shaders: {}, hideSettings: true,
      defaultOptions: { "desmume_screens_layout": "top/bottom", "desmume_pointer_type": "touch", "virtual-gamepad": "disabled" },
    });
  }

  function dsButton(element, index) {
    let timer;
    let since = 0;
    const push = () => {
      clearTimeout(timer);
      since = performance.now();
      player?.gameManager?.simulateInput(0, index, 1);
    };
    const release = () => {
      clearTimeout(timer);
      timer = setTimeout(() => player?.gameManager?.simulateInput(0, index, 0),
        Math.max(0, 90 - (performance.now() - since)));
    };
    element.addEventListener("pointerdown", event => {
      element.setPointerCapture(event.pointerId);
      push();
    });
    element.addEventListener("pointerup", release);
    element.addEventListener("lostpointercapture", release);
    element.addEventListener("click", event => {
      if (event.detail !== 0) return;
      push();
      release();
    });
  }
  dsButton(byId("confirm"), 8);
  dsButton(byId("back"), 0);
  byId("restart").onclick = () => player?.gameManager?.restart();
  byId("sound").onclick = () => {
    muted = !muted;
    player?.setVolume?.(muted ? 0 : 1);
    byId("sound").setAttribute("aria-pressed", String(!muted));
  };
  input.onchange = () => { status.textContent = ""; start.disabled = !input.files.length; };
  start.onclick = async () => {
    const file = input.files[0];
    if (!file) return;
    start.disabled = input.disabled = true;
    status.textContent = "Préparation du combat sur cet appareil…";
    try {
      cartridge = await prepare(file);
      byId("setup").hidden = true;
      byId("game").hidden = false;
      player = createPlayer();
      player.on("start", () => {
        status.textContent = "";
        document.querySelectorAll(".controls button").forEach(button => { button.disabled = false; });
      });
    } catch (error) {
      cartridge = null;
      byId("setup").hidden = false;
      byId("game").hidden = true;
      status.textContent = error.message || "Le démarrage du duel a échoué.";
      start.disabled = input.disabled = false;
    }
  };
})();
