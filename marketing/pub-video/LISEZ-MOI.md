# Pub vidéo DexVault

`../pub-dexvault.mp4` : pub de 25 s au format vertical 1080 × 1920 (TikTok, Reels, Shorts).

- `pub.html` : l'animation (textes, timing, couleurs). Elle utilise les captures de `dist/img/presentation/` et le logo `dist/assets/myvault.svg`.
- `render.cjs` : fabrique les 750 images de la vidéo avec Playwright.

Pour la refaire après une modification :

```sh
mkdir -p marketing/pub-video/frames
node marketing/pub-video/render.cjs full
ffmpeg -framerate 30 -i marketing/pub-video/frames/f%04d.jpg -i dist/assets/duel/musique/combat.mp3 \
  -filter_complex "[1:a]atrim=0:25,asetpts=N/SR/TB,loudnorm=I=-14:TP=-1.5,afade=t=in:d=0.3,afade=t=out:st=23.3:d=1.7,aformat=channel_layouts=stereo[a]" \
  -map 0:v -map "[a]" -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -t 25 marketing/pub-dexvault.mp4
rm -r marketing/pub-video/frames
```

Musique : « Rin's Theme », licence libre CC0 (voir `dist/assets/duel/LICENCES.md`). La vidéo montre des cartes Pokémon : attention aux droits avant une pub payante.
