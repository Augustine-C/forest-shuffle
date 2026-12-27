# Rules, artwork and conversion tools

Source paths are relative to [help/](../../help/) unless prefixed with a repository directory.

Keep the original PDFs in `game-rules/` and preserve provenance for `cards/card.js`, `lang/`, `reference/` and `assets/`. Implement rule changes in [the game engine](../server/game.md) and cite the relevant rule or card text. The reference JavaScript and CSS are supporting material.

## Files used by the client

- `RulesPage.tsx` imports `game-rules/rules.md` and `game-rules/rules.zh-CN.md` as raw text. Keep headings and examples compatible with the reader in both languages.
- `client/src/components/cardArtwork.ts` maps numeric card IDs onto `assets/hCards.jpg`, `vCards.jpg`, `trees.jpg`, `mountain.jpg` and `woodlands.jpg`. Preserve sheet dimensions and offsets or update the mapping and check split cards and expansions.
- `client/src/guide/entries.ts` imports `assets/back-main_games.jpg`. Check the standalone guide after artwork changes.

## Regeneration

Run conversions from the repository root only when updating the relevant source. Review existing edits first and use a scratch copy when comparing output. These scripts can overwrite curated files.

- `node help/convertToJson.js` evaluates the reference JavaScript. Use trusted input only. It overwrites `server/src/game/data/cardsData.json` and `speciesData.json`.
- `python3 help/convert_cards.py` prints simplified TypeScript and currently assumes an absolute checkout path. Check the path before use.
- `python3 help/convert_rules_to_markdown.py` requires `pdfplumber`. It extracts appendix text and writes English `rules.md` and `appendix.md`. Review extracted examples and update Chinese text separately.

Review generated diffs for numeric IDs, punctuation, species keys, deck membership and orientation. The appendix also covers cards outside the supported `basic`, `alpine` and `edge` decks. Document any intentional divergence from generated data. Run `npm --prefix server run verify:data` and `npm run test:forest`, then check affected cards, rules and guide entries in the browser.
