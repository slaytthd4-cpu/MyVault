/**
 * Scanner : caméra en direct, reconnaissance continue de la carte placée dans
 * le cadre (empreinte de l'image, puis lecture du numéro si besoin), et fiche
 * de la carte reconnue par-dessus la caméra.
 *
 * Tout se passe sur l'appareil : aucune image n'est envoyée sur internet.
 */
const Scanner = {
  dialog: null,
  stream: null,
  matcher: null,
  ocr: null,
  ocrLoading: null,
  paused: false,
  timer: null,
  history: [], // derniers résultats, pour n'afficher qu'un résultat stable
  lastShown: { id: null, at: 0 },
  count: 0,
  since: 0, // début de la recherche sur la carte actuelle

  async open() {
    if (this.dialog?.open) return;
    this.count = 0;
    this.build();
    this.dialog.showModal();
    this.setHint("Ouverture de la caméra…");
    try {
      await this.startCamera();
    } catch (error) {
      this.cameraError(error);
      return;
    }
    this.setHint("Préparation de la reconnaissance…");
    try {
      await this.loadMatcher();
    } catch {
      this.setHint(
        "La reconnaissance n’a pas pu être chargée. Vérifie ta connexion puis réessaie.",
        true,
      );
      return;
    }
    this.resume();
  },

  build() {
    if (this.dialog) return;
    const dialog = document.createElement("dialog");
    dialog.id = "scanner";
    dialog.setAttribute("aria-label", "Scanner une carte");
    dialog.innerHTML = `
      <video id="scanner-video" playsinline muted autoplay></video>
      <div class="scanner-guide" aria-hidden="true"><i></i><i></i><i></i><i></i><span class="scanner-beam"></span></div>
      <div class="scanner-top">
        <button type="button" class="scanner-round" id="scanner-close" aria-label="Fermer le scanner">×</button>
        <span class="scanner-count" id="scanner-count" hidden></span>
        <button type="button" class="scanner-round" id="scanner-torch" aria-label="Lampe" aria-pressed="false" hidden>⚡︎</button>
      </div>
      <p class="scanner-hint" id="scanner-hint" role="status"></p>
      <button type="button" class="scanner-manual" id="scanner-manual">Rechercher à la main</button>
      <section class="scanner-sheet" id="scanner-sheet" hidden aria-live="polite"></section>
      <canvas id="scanner-canvas" hidden></canvas>
      <canvas id="scanner-ocr-canvas" hidden></canvas>`;
    document.body.append(dialog);
    this.dialog = dialog;
    dialog.addEventListener("close", () => this.stop());
    dialog.addEventListener("cancel", (event) => {
      // Échap ou retour : ferme d'abord la fiche affichée, puis le scanner.
      if (!$("#scanner-sheet").hidden) {
        event.preventDefault();
        this.hideSheet();
      }
    });
    $("#scanner-close").onclick = () => dialog.close();
    $("#scanner-manual").onclick = () => {
      dialog.close();
      openCatalog("", null, "Cartes");
    };
    $("#scanner-torch").onclick = () => this.toggleTorch();
  },

  async startCamera() {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Object.assign(Error(), { name: "NotSupportedError" });
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    });
    const video = $("#scanner-video");
    video.srcObject = this.stream;
    await video.play().catch(() => {});
    await new Promise((resolve) =>
      video.readyState >= 2
        ? resolve()
        : video.addEventListener("loadeddata", resolve, { once: true }),
    );
    const track = this.stream.getVideoTracks()[0];
    const caps = track.getCapabilities?.() || {};
    $("#scanner-torch").hidden = !caps.torch;
    if (caps.focusMode?.includes("continuous"))
      track
        .applyConstraints({ advanced: [{ focusMode: "continuous" }] })
        .catch(() => {});
  },

  cameraError(error) {
    const denied =
      error?.name === "NotAllowedError" || error?.name === "SecurityError";
    const missing =
      error?.name === "NotFoundError" || error?.name === "OverconstrainedError";
    const unsupported = error?.name === "NotSupportedError";
    const message = denied
      ? "MyVault n’a pas accès à l’appareil photo. Autorise-le dans les réglages du téléphone (sur iPhone : Réglages › Safari › Appareil photo), puis rouvre le scanner."
      : missing
        ? "Aucun appareil photo n’a été trouvé sur cet appareil."
        : unsupported
          ? "Ce navigateur ne permet pas d’utiliser l’appareil photo. Ouvre MyVault dans Safari ou Chrome à jour."
          : "L’appareil photo n’a pas pu démarrer. Ferme les autres applis qui l’utilisent, puis réessaie.";
    this.setHint(message, true);
  },

  async loadMatcher() {
    if (this.matcher) return;
    const response = await fetch("data/card-hashes.json", {
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw Error();
    this.matcher = createCardMatcher(catalog, await response.json());
  },

  // Lecture du numéro : chargée seulement quand l'image ne suffit pas.
  loadOcr() {
    this.ocrLoading ||= (async () => {
      await new Promise((resolve, reject) => {
        if (window.Tesseract) return resolve();
        const script = document.createElement("script");
        script.src = "vendor/tesseract/tesseract.min.js";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
      const base = new URL("vendor/tesseract/", location.href).href;
      const worker = await Tesseract.createWorker("eng", 1, {
        workerPath: base + "worker.min.js",
        corePath: base,
        langPath: base.replace(/\/$/, ""),
        gzip: true,
      });
      await worker.setParameters({
        tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT,
        tessedit_char_whitelist: "0123456789/ABCDEFGHIJKLMNOPQRSTUVWXYZ",
      });
      this.ocr = worker;
    })().catch(() => {
      this.ocrLoading = null; // nouvel essai plus tard
    });
    return this.ocrLoading;
  },

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.hideSheet(false);
  },

  setHint(text, error = false) {
    const hint = $("#scanner-hint");
    if (!hint) return;
    hint.textContent = text;
    hint.classList.toggle("error", error);
  },

  resume() {
    this.paused = false;
    this.history = [];
    this.since = performance.now();
    this.setHint("Place une carte dans le cadre");
    this.dialog.classList.add("scanning");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.tick(), 120);
  },

  // Zone du cadre, en pixels de la vidéo (la vidéo remplit l'écran, recadrée).
  guideBox() {
    const video = $("#scanner-video"),
      guide = this.dialog
        .querySelector(".scanner-guide")
        .getBoundingClientRect(),
      view = video.getBoundingClientRect();
    const scale = Math.max(
      view.width / video.videoWidth,
      view.height / video.videoHeight,
    );
    const offsetX = (view.width - video.videoWidth * scale) / 2,
      offsetY = (view.height - video.videoHeight * scale) / 2;
    return {
      x: (guide.left - view.left - offsetX) / scale,
      y: (guide.top - view.top - offsetY) / scale,
      w: guide.width / scale,
      h: guide.height / scale,
    };
  },

  async tick() {
    if (!this.dialog?.open || this.paused || !this.stream) return;
    const video = $("#scanner-video");
    let result = { status: "none" };
    if (video.videoWidth) {
      const box = this.guideBox();
      const hash = hashFromSource(video, box, $("#scanner-canvas"));
      result = this.matcher.identifyCard({ hash });
      // L'image hésite depuis un moment : on lit le numéro en bas de la carte.
      if (result.status !== "sure" && performance.now() - this.since > 1200) {
        if (!this.ocr) this.loadOcr();
        else {
          const text = await this.readNumber(video, box);
          const withText = this.matcher.identifyCard({ hash, text });
          if (withText.status !== "none") result = withText;
        }
      }
    }
    this.consider(result);
    if (!this.paused) this.timer = setTimeout(() => this.tick(), 180);
  },

  // Bas de la carte (numéro à gauche sur les cartes récentes, à droite sur les
  // anciennes), agrandi et contrasté pour la lecture.
  async readNumber(video, box) {
    const canvas = $("#scanner-ocr-canvas");
    const strip = {
      x: box.x,
      y: box.y + box.h * 0.88,
      w: box.w,
      h: box.h * 0.12,
    };
    const scale = Math.min(3, 1400 / strip.w);
    canvas.width = Math.round(strip.w * scale);
    canvas.height = Math.round(strip.h * scale);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.filter = "grayscale(1) contrast(1.6)";
    ctx.drawImage(
      video,
      strip.x,
      strip.y,
      strip.w,
      strip.h,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    try {
      const { data } = await this.ocr.recognize(canvas);
      return data.text;
    } catch {
      return "";
    }
  },

  // Un résultat n'est montré que s'il se répète : pas de fiche « au hasard ».
  consider(result) {
    const key =
      result.status === "sure"
        ? "sure:" + result.card.id
        : result.status === "choice"
          ? "choice:" + result.cards.map((c) => c.id).join(",")
          : "none";
    this.history.push(key);
    if (this.history.length > 4) this.history.shift();
    const repeated = this.history.filter((k) => k === key).length;
    if (key === "none") {
      if (performance.now() - this.since > 6000)
        this.setHint(
          "Rapproche la carte, bien à plat et sans reflet, ou recherche-la à la main.",
        );
      return;
    }
    // Même carte que celle qu'on vient d'ajouter : on attend qu'elle change.
    if (
      result.status === "sure" &&
      result.card.id === this.lastShown.id &&
      performance.now() - this.lastShown.at < 4000
    )
      return;
    if (repeated >= (result.status === "sure" ? 2 : 3)) this.show(result);
  },

  show(result) {
    this.paused = true;
    this.dialog.classList.remove("scanning");
    navigator.vibrate?.(35);
    this.dialog.classList.add("found");
    setTimeout(() => this.dialog?.classList.remove("found"), 500);
    if (result.status === "sure")
      this.showCard(result.card, result.alternatives);
    else this.showChoice(result.cards);
  },

  showChoice(cards) {
    const sheet = $("#scanner-sheet");
    sheet.hidden = false;
    sheet.innerHTML = `<h2>Laquelle est-ce ?</h2>
      <p class="note">Plusieurs cartes ont la même illustration. Choisis la tienne :</p>
      <div class="scanner-choices">${cards
        .map(
          (c) =>
            `<button type="button" class="scanner-choice" data-scan-pick="${esc(c.id)}">${art(c)}<b>${esc(c.name)}</b><small>${esc(c.setName)} · ${cardNumber(c)}</small></button>`,
        )
        .join("")}</div>
      <div class="scanner-sheet-actions"><button type="button" class="secondary" id="scan-again">Ce n’est aucune de celles-ci</button></div>`;
    sheet.querySelectorAll("[data-scan-pick]").forEach(
      (b) =>
        (b.onclick = () =>
          this.showCard(
            byCard.get(b.dataset.scanPick),
            cards.filter((c) => c.id !== b.dataset.scanPick),
          )),
    );
    $("#scan-again").onclick = () => this.hideSheet();
  },

  showCard(card, alternatives = []) {
    const sheet = $("#scanner-sheet");
    const rarity = cardRarities().get(card.id);
    const owned = state.cards
      .filter((r) => r.cardId === card.id)
      .reduce((n, r) => n + Number(r.qty || 1), 0);
    sheet.hidden = false;
    sheet.innerHTML = `<div class="scanner-card">
        <div class="scanner-card-art ${holoClass(card).trim()}">${art(card, true)}</div>
        <div class="scanner-card-info">
          <h2>${esc(card.name)}</h2>
          <p>${esc(card.setName)} · ${cardNumber(card)}</p>
          ${rarity && rarity !== "Sans Rareté" ? `<span class="rarity-mark ${rarityTone(rarity)}"><b aria-hidden="true">${raritySymbol(rarity, card.setId)}</b>${esc(rarityLabel(rarity))}</span>` : ""}
          <p class="scanner-price" id="scan-price"><span class="skeleton skeleton-text"></span></p>
          ${owned ? `<p class="scanner-owned">✓ Déjà ${owned} dans ta collection</p>` : ""}
        </div>
      </div>
      <div class="scanner-version" role="group" aria-label="Version">
        ${["Normale", "Reverse"]
          .map(
            (v, i) =>
              `<button type="button" data-scan-version="${v}" aria-pressed="${i === 0}">${v}</button>`,
          )
          .join("")}
      </div>
      <div class="scanner-sheet-actions">
        <button type="button" class="primary" id="scan-add">+ Ajouter à ma collection</button>
        <button type="button" class="secondary" id="scan-wish">♡ Souhait</button>
      </div>
      <div class="scanner-sheet-links">
        <button type="button" id="scan-wrong">Ce n’est pas la bonne carte</button>
        <button type="button" id="scan-skip">Passer</button>
      </div>`;
    let version = "Normale";
    sheet.querySelectorAll("[data-scan-version]").forEach(
      (b) =>
        (b.onclick = () => {
          version = b.dataset.scanVersion;
          sheet
            .querySelectorAll("[data-scan-version]")
            .forEach((x) => x.setAttribute("aria-pressed", x === b));
        }),
    );
    loadMarketPrices([card.id]).then(() => {
      const el = $("#scan-price");
      if (!el) return;
      const value = cardMarketValue(card.id, version === "Reverse");
      el.innerHTML = value
        ? `Cote Cardmarket <b>${euros.format(value)}</b>`
        : "Pas de cote Cardmarket";
    });
    $("#scan-add").onclick = async (event) => {
      event.currentTarget.disabled = true;
      const variant = version === "Reverse" ? "Reverse" : "non précisée";
      const ok = await CollectionSync.change(() =>
        addInventoryCopy(card, variant, 1),
      );
      if (!ok) {
        event.currentTarget.disabled = false;
        return;
      }
      this.count++;
      const counter = $("#scanner-count");
      counter.hidden = false;
      counter.textContent = `${this.count} carte${this.count > 1 ? "s" : ""} ajoutée${this.count > 1 ? "s" : ""}`;
      this.done(`✓ ${card.name} ajoutée à ta collection`, card.id);
    };
    $("#scan-wish").onclick = async () => {
      const list = defaultWishList();
      if (list?.entries.some((e) => e.cardId === card.id))
        return this.done("Déjà dans tes souhaits", card.id);
      const ok = await CollectionSync.change(() => appendWishes([card], list));
      if (ok) this.done(`♡ ${card.name} ajoutée aux souhaits`, card.id);
    };
    $("#scan-wrong").onclick = () =>
      alternatives.length ? this.showChoice(alternatives) : this.hideSheet();
    $("#scan-skip").onclick = () => this.done("", card.id);
  },

  // Fin d'une carte : petit message, puis la caméra reprend.
  done(message, cardId) {
    this.lastShown = { id: cardId, at: performance.now() };
    this.hideSheet(false);
    if (message) {
      this.setHint(message);
      $("#scanner-hint").classList.add("success");
      setTimeout(() => {
        if (!this.dialog?.open) return;
        $("#scanner-hint").classList.remove("success");
        this.resume();
      }, 1100);
    } else this.resume();
  },

  hideSheet(resume = true) {
    const sheet = $("#scanner-sheet");
    if (!sheet) return;
    sheet.hidden = true;
    sheet.innerHTML = "";
    if (resume && this.dialog?.open) this.resume();
  },

  async toggleTorch() {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return;
    const button = $("#scanner-torch");
    const on = button.getAttribute("aria-pressed") !== "true";
    try {
      await track.applyConstraints({ advanced: [{ torch: on }] });
      button.setAttribute("aria-pressed", on);
    } catch {
      button.hidden = true;
    }
  },
};
