# mewgenics-companion
Mewgenics Colony Management and Optimization Companion

## Colony tools preview

Run `python3 -m http.server 8000 --bind 127.0.0.1` from this directory. The site uses relative assets and needs no build. Deploy the repository root, including vendor, on GitHub Pages.

Select a save in Import. SQL.js reads a browser-local copy. The app never writes to the save. The existing `mewgenics.classes.v1:` filename keys and cat identity checks remain in place. Adventure entries persist under a separate journal key based on the same filename. Files with identical names share a journal. Clearing site storage deletes these records. Public catalog requests and artwork URLs use MewCodex and its GitHub repository. Artwork requests can reveal which furniture images were viewed.

- **Colony** shows experimental base stats, level and injury modifiers, class, age, sex, abilities, disorders, equipment and mutation IDs when recognized. Automatic uses a recognized class or falls back to Collarless. Manual overrides take precedence. Open Guide for online descriptions and reopen the profile.
- **Breeding** explores three generations at a time. Select an ancestor to continue. Scan historical records in Adventures to resolve more names. Coefficients come from the pedigree record. Comparisons exclude known relatives from suggestions and rank by mutation match and parental base stat. Missing links can hide relationships. Neither breeding eligibility nor inheritance probabilities are established.
- **Adventures** suggests class diversity then level. The journal records outcomes, locations, rewards, injuries and deaths manually. The historical scan checks death flags. It cannot reconstruct past parties or runs.
- **House** maximizes one base effect under a piece limit and optional occupied-cell budget. It uses each copy at most once. The budget counts catalog cells marked 1 or 2, excluding unknown footprints. Move picks to Designer to rehearse transfers. This leaves other pieces in place. Check support, collisions, unlocks, special effects and fit in game. Rare flag 2 and modded plus suffixes are provisional. Bonuses for variants are excluded.
- **Guide** searches loaded records. Combine missing furniture with a stat to rank potential additions. Missing catalogs, unmatched IDs and upgrades can leave effects unavailable.

### Validation and sources

Run `python3 tests/smoke.py` with Python 3.11+, Playwright for Python and Chromium (set CHROMIUM to override /usr/bin/chromium). The test creates a synthetic SQLite database in memory and intercepts public requests. CATALOG_DIR can point to local copies of furniture_db.json, abilities_combined.json, passives_combined.json, mutations_combined.json and items_db.json for additional schema checks. Never put personal saves or private exports in the checkout.

Before release compare a real save locally with in-game values for multiple cats, relationships, equipment and furniture variants. Test touch behavior on iPad Safari. Synthetic fixtures exercise the implementation and cannot confirm the game's format. This preview is not v1.0.

- [SQL.js](https://github.com/sql-js/sql.js) 1.13.0 from npm, MIT. Local JS and WASM under vendor.
- [Savegame editor](https://github.com/michael-trinity/mewgenics-savegame-editor/tree/1217fc539314de3414ad09ef4e8d45ecd5f986c1) MIT. vendor/parser.js bundles findBirthdayInfo, buildAbilitySlots, parseEquipmentSlots and readCurrentDay from app/utils/parse with esbuild 0.25.12, global name Parser.
- [MewTree](https://github.com/TotSamiyMorzh/mewgenics-mewtree/blob/HEAD/src/mewsave.py) MIT. Adapted cat layout, status flags and pedigree format. License notices in vendor.
- [House planner](https://github.com/notalim/mewgenics-house-planner) informed rarity and footprint interpretation. [MewCodex](https://mewcodex.github.io/) supplies online references. No game databases or sprite packs are redistributed.
