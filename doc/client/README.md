# Browser client

Paths beginning with `src/` are relative to [the client](../../client/). Run commands from the repository root.

## Entry points and state

- `index.html` loads `src/main.tsx`. `src/App.tsx` coordinates sessions, routing and reconnection. `src/services/socket.ts` uses the page origin and defers connection. Keep connection ownership there so LAN clients use the Vite proxy or the combined production server.
- Follow `AuthScreen` → `AccountHome` → `Lobby` → `Game` for online play. See [turns and reconnects](turns.md) for the event sequence. Keep room decisions in `roomFlow.ts` and turn prompts and available actions in `turnFlow.ts`. Coordinate `AbilityChoice`, `TurnFeedback` and `WinterResults` with server pending actions and results.
- Keep `Practice` local. `ForestLessons` uses the game engine and lesson definitions from `server/src/game/`. Preserve the ability to enter these flows without a multiplayer room.
- `guide.html` loads `src/guide/main.tsx` independently. `src/guide/entries.ts` joins species, artwork and bilingual notes. Check deep links after changing names or navigation.

## UI and interaction

- Use typed function components and hooks. Keep component styles nearby, shared painted surfaces in `src/components/Woodland.css` and global defaults in `src/index.css`. Reuse the existing hand-painted visual language.
- Keep English and Simplified Chinese prompts, button labels, accessible names and errors aligned in `src/i18n.tsx`. Check `src/data/cardTranslations.zh-CN.ts` for card text. Preserve canonical keys in data and URLs.
- Resolve a species through `src/data/species.ts`. Use `speciesLabel` for display and `matchesSpecies` for the gallery, guide and both forest overviews. Search recognizes keys, aliases and names in either language. Keep expansion identifiers distinct even when common names coincide.
- Keep the hand and clearing independently collapsible and usable together. Preserve legal placement previews, clear payment and cancellation choices, and the acting player's next step on narrow screens.
- With a card focused, use Left/Right or Home/End within a row, Up/Down between visible rows and I to inspect. Long press opens details on touch screens. Escape closes details and returns focus. For placed residents, crop the artwork inside the visible hit area and expose only the played half to assistive technology.
- Both entries load `src/interaction.ts` and its CSS. Preserve drag suppression across portals, text editing and room-code copying. Distinguish a drag from a click without breaking touch scrolling, keyboard activation or focus.
- Keep the 3D scene lazy and preserve the Vite engine, WebGL and loader chunks. Keep card view usable if WebGL 2 or a model fails. See [3D rendering](forest/README.md) for scene and guide changes.
- Use `src/assets/` for bundled imports and `public/` for stable runtime URLs. Follow [asset management](../assets/README.md) for models and [reference material](../help/README.md) for card sprites and rules.

## Browser checks

Run `npm run test:forest` for model, view and turn-flow checks. Also exercise affected flows in a browser with `npm run dev`.

- Compare desktop and portrait phone layouts in both languages. Check keyboard and touch, reduced motion, long labels and dialogs.
- Use `/?practice=1`, `/?practice=1&view=cards` and `/guide.html#RedFox` for local views.
- For online changes use two accounts to check create, join, reconnect and resume. Test both draw sources, placement, payment and relevant follow-up choices. Confirm waiting players cannot act on someone else's turn.

## Guided match

Open **Lessons & free play** from either entry screen. The six-page introduction can be skipped or reopened. The five-act match uses a short fixed deck. The learner advances the rival one public action at a time and can return from the rival’s forest. The three short lessons and the sandbox remain separate.

The tutorial controller stores the introductory page and confirmed choice indices under a versioned guest or account key. Reloading reconstructs the last valid prefix with the game engine. Menu undo returns to the previous learner decision. Replaying an act replaces the continuation. Unconfirmed drafts are local to the table.

The cue selector combines the scenario with the live draft. Follow the real hand, clearing, payment and projected placement controls in both views. Never submit a move on animation completion. Keep the arrow non-interactive and supply the same instruction in text. Run the tutorial browser specs for both complete routes and Chinese 3D placement.
