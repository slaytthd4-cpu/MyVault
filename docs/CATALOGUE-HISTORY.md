> Archive documentaire antérieure à la réorganisation : les anciens chemins cités ci-dessous ont été déplacés. Consulter README.md pour les chemins actuels.

# MyVault

Static mobile-first Pokémon collection application. Production identity is in `.openai/hosting.json`.

## Catalogue

`python scripts/import-catalog.py` imports all set lists from the TCGdex French REST API into `dist/data/sets/` and builds `dist/data/catalog.json`. Existing set snapshots are reused; remove a snapshot to refresh that set. Pokémon Pocket is excluded from the displayed physical-card catalogue. Card names, local numbers, official totals and series membership are supplied by TCGdex. The current import contains 188 sets and 20,226 distinct card IDs. Catalogue coverage is not a guarantee that every printed promo or variant exists in the provider database.

## Images

`imageMap` in `dist/app.js` explicitly maps 20 recent extensions to Pokécardex codes from user-provided screenshots and verified public series pages, including MEG, ASC and MEW. Numeric local IDs are normalized to the Pokécardex scan path. Images are loaded on demand, with the corresponding TCGdex image as fallback and an explicit unavailable state if neither loads. No wrong-card substitution. The user supplied an email granting MyVault use of Pokécardex scans; underlying artwork rights remain with their owners. Sample MEG/1, MEW/199 and ASC/1 URLs returned images; this is not an exhaustive image audit. A supplemental audit on 2026-11-17 matched and verified 2,936 of the 2,941 cards without TCGdex image URLs across 74 sets. Explicit per-card overrides in `dist/data/scan-overrides.json` take priority, including promo/gallery numbering and the Raichu trainer-kit offset. Each added URL returned HTTP 200 with an image content type; sampled cards were visually checked. Images load from the Pokécardex CDN rather than being copied to this server. The final five records were resolved against user screenshots and Pokécardex references: Darkrai & Cresselia 99/102 and 100/102, Ouisticram 12/25, Taupiqueur d’Alola 33/40 and Passerouge 39/40. All 2,941 originally missing image references now have verified overrides. `card-corrections.json` persists corrected display names/numbers across import. Stable IDs are retained, including duplicate source records for Taupiqueur and Passerouge, to preserve holdings; their shared scan does not establish variant identity. See `scripts/scan-report.json`. Run `match-scans.py`, `verify-scans.py`, then `apply-scans.py` to rebuild the supplemental mappings. Catalogue reimports preserve overrides. Existing TCGdex URLs have not all been rechecked.

Card rarity, artist and available generic variants load on demand from TCGdex. Extra stamped, event and other detailed variants are not exhaustively modeled yet. Quick add uses `non précisée`; a detailed card sheet permits the provider's supported generic variants.

## Collection

Local storage key `myvault-v1` is preserved. Existing binders and wishes are preserved, as are earlier manual entries, which remain separate to avoid ambiguous automatic matches. New holdings use stable catalogue card IDs plus variant and binder. Export is available in the information dialog. No cloud account sync or prices yet. The scan button explains that photo recognition is not yet implemented. The Lists navigation item remains removed.

## Validation

`node --check dist/app.js`; catalogue unique IDs, referential integrity and zero import failures; browser QA of 151 search, card sheet, Pokécardex image, metadata, add to binder, wish and persistence after reload.

## Catalogue cleanup, 2026-11-17

Curated corrections normalize 499 labels from the previously matched Pokécardex references, including Niv.X and Zarbi forms. clean-catalog.py runs after imports and scan updates. Duplicate Passerouge 2018sm-fr-38 is aliased to 2018sm-fr-39; Ponchiot 38/40 is restored with a new stable ID so old Passerouge holdings never turn into Ponchiot. Two distinct Taupiqueur cards remain: Holographic / Spéléologue and Normal / Tête de Fer, confirmed by TCGdex detail records and Pokécardex's 2019 series forum (viewtopic.php?t=40572). The shared normal scan is suppressed on the holo entry pending a correct scan. Earlier zero-missing-image counts did not establish this edition distinction; one image remains unresolved.

Migration makes a localStorage backup before saving and preserves copy IDs, quantities, variants, binders and wishes; storage errors abort migration. Raw import snapshots remain intact. Checks: node scripts/test-catalog-cleanup.cjs; node --check dist/app.js. Existing image URLs and all variant metadata have not been exhaustively audited.

## Paged binders

Binders now support 9 or 12 pockets per page, added pages, rename/resize, tap-to-move and occupied-pocket swaps across pages. A slot can reference an existing holding or reserve a missing card without incrementing owned quantities. Existing unassigned holdings can be split one copy at a time into a slot; removing a slot unassigns its holding without deleting it. Existing binders migrate lazily with a local backup. Older multi-quantity records stay grouped and show their quantity. Generic variants are user-selected; metadata can add specific labels but does not exhaustively validate every finish. New actions roll back in-memory mutations if persistence fails.

Tests: node scripts/test-binders.cjs and node scripts/test-catalog-cleanup.cjs. Browser QA covered creating a 12-card binder, reserving a card, moving it, persistence after reload, converting to owned, switching to 9 pockets and moving across pages. No cloud account synchronization is introduced.
