# Games

[![Accessibility](https://github.com/tpeek/games/actions/workflows/accessibility.yml/badge.svg)](https://github.com/tpeek/games/actions/workflows/accessibility.yml)
[![Security](https://github.com/tpeek/games/actions/workflows/security.yml/badge.svg)](https://github.com/tpeek/games/actions/workflows/security.yml)
[![Unit tests](https://github.com/tpeek/games/actions/workflows/unit-tests.yml/badge.svg)](https://github.com/tpeek/games/actions/workflows/unit-tests.yml)

[Roadmap and game ideas](ROADMAP.md)

Six small browser games built with HTML, CSS, and vanilla JavaScript. Each game lives in a single file and runs without downloads, dependencies, or a build step.

| Game | How to play |
| --- | --- |
| [Static Cling](static-cling.html) | 3D tag in a giant laundry yard, bathroom or cardboard city. The tagger is a gorilla soaked in red blood that rips knitted monkeys in half. They bleed cartoon purple, and have longer arms than gorillas. Hold either mouse button to grab whatever you aim at, then let go to fling yourself. WASD runs and Space jumps. On a phone, use the stick and the Grab and Jump buttons. Rounds and buttons found on the map pay for outfits. Up to eight people can play online with a room code. |
| [Model Citizen](model-citizen.html) | Live on one main street. Walk with the arrow keys or tap, get a job, study, make friends and pay rent every seven days. Press P to pause. Crimes show their odds first and can end in a chase, court, fines or jail. |
| [Taking Shape](taking-shape.html) | Identify 50 birds as their shapes appear. Guess early for up to 100 points per bird. |
| [Blinkthrough](blinkthrough.html) | Hold Space or touch the field to phase through walls. Release to recharge. Press P to pause and R to retry after a crash. |
| [Black Box](black-box.html) | Click to erase 10,000 pixels. Spend points on upgrades, then respawn the box to keep your upgrades. The auto-remover pauses when you leave the page. |
| [Pixel Garden](harvest.html) | Plant seeds, harvest mature crops, and spend coins on plots and upgrades. Crops keep growing while the page is closed. |

## Play locally

Open [index.html](index.html) in a browser. For consistent browser storage during development, run this command from the repository root with Python 3 installed.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Visit [localhost:8000](http://localhost:8000). Press Ctrl+C in the terminal to stop the server.

## Unfinished games

On localhost, the homepage switches between **Finished** and **Unfinished**. The published site shows only finished games. This public repository includes the unfinished ones, but [_config.yml](_config.yml) tells GitHub Pages to leave them out.

| Game | How to play |
| --- | --- |
| [Model Citizen 3D](model-citizen-3d.html) | The same life in a 3D town you can walk, cycle or drive around. Move with the arrow keys, the on-screen stick or a tap, and drag to look around. Police chase what they can see, so break their line of sight to escape. |

To add an unfinished game, put its card in [unfinished.html](unfinished.html), link its Games button to `index.html?view=unfinished`, and list the game and its preview in `_config.yml`. To finish one, move the card to `index.html`, link its Games button to `index.html`, remove it from `_config.yml` and add its URL to `sitemap.xml`. The tests check that these lists agree.

Each game saves progress separately in browser local storage. Use the same browser profile and address to continue a game. Switching between a local file and a server can give you a separate save. Click **Reset** twice within three seconds to clear the current game's progress.

## Add a game

1. Add a self-contained HTML file with a unique name and storage key.
2. Copy a game link in the navigation section of `index.html`. Update its destination, preview, title, and description. The grid expands automatically.
3. Include a **← Games** link to `index.html` and add the game to the table above.

## Quick checks

- Open each game from the homepage and return with **← Games**.
- Check the score and controls on a narrow screen and a wide screen.
- Earn points or coins and reload to confirm progress persists.
- Switch tabs with the auto-remover running, then return and check that it skipped the time away.
- Leave a carrot growing for five seconds in a fresh garden. Return and check that it can be harvested.

## Unit tests

With Node 22, run `npm ci --ignore-scripts` once, then `npm test`. No browser or server is needed. To run one game, use `node --test tests/black-box.test.mjs` or `node --test tests/harvest.test.mjs`.

The [test harness](tests/game.mjs) loads each game's inline JavaScript into a fresh Node VM context. It controls time, random rolls and storage so tests can simulate an offline crop or a paused tab instantly. The browser suite covers the real DOM, focus and layout.

Both Model Citizen games build their own HTML, so their tests use a [small DOM](tests/dom.mjs) made from the real page. One test plays random lives and fails if the game crashes, runs out of options or stops the clock. The 3D tests also travel to every place on foot, by bike and by car, and replace WebGL with a stand-in that accepts every call. The browser suite compiles the real shaders.

The Static Cling tests use the same stand-in. They check that bots can reach and leave every spot on the route map, and play whole rounds on all three maps to confirm nobody leaves them. The online tests join several copies of the game through a stand-in broker and stand-in connections, so they never use the internet.

[Game rules and coverage](.github/workflows/unit-tests.yml) runs separately from the browser and security checks. Run `npm ci --ignore-scripts` and `npm run coverage` to reproduce the CI check. Open `reports/coverage/index.html` for line-by-line results or download the unit-coverage artifact within 30 days.

Each HTML page must reach at least **95%** independently for statements, branches, functions and lines. Istanbul instruments all inline JavaScript in root HTML pages, including the theme script and homepage previews. Unvisited pages count as uncovered. Test helpers, build scripts, markup and CSS are outside this metric. High coverage measures execution, not visual correctness or screen-reader behavior.

## Automated checks

GitHub Actions runs on pull requests to main, pushes to main, Monday mornings (UTC), and manual dispatch. The games still run without installing packages. To run the checks locally with Node 22 from the repository root, use the following commands.

```sh
npm ci --ignore-scripts
npx playwright install --only-shell chromium
npm run a11y
npm audit --audit-level=high --include=dev
```

[Accessibility](.github/workflows/accessibility.yml) runs keyboard and layout checks at desktop and narrow viewport sizes, then runs axe in Chromium across every game and its main states in each theme. The light and dark scans run side by side on two machines, and the required **axe accessibility checks** job passes only when both do. Run `node scripts/accessibility.mjs dark` to scan one theme locally. Any detected violation fails its scan. Find the summaries in the workflow run and download the accessibility-light and accessibility-dark artifacts for JSON results and screenshots of violations. Reports expire after 30 days. The viewport checks approximate zoom. They do not test speech output or browser zoom controls.

[Security](.github/workflows/security.yml) runs CodeQL on JavaScript and Actions workflows. Review findings in GitHub's Security tab. The separate npm audit job fails on high or critical advisories, including development dependencies.

## Search and sharing

The public homepage is [Games](https://games.tylerpeek.com/). Keep the local `index.html` links for offline use. The canonical URL and [sitemap](sitemap.xml) use the directory URL.

For each new game, add a unique title, description, visible heading, short instructions and canonical URL. Include it in the sitemap and add a 1200 × 630 PNG in `previews/` for Open Graph and social cards. Run `npm test` to check the metadata and image dimensions.

### Google Search Console

Use the `https://games.tylerpeek.com/` property in [Search Console](https://search.google.com/search-console/).
Keep the `google-site-verification` tag in `index.html` when editing the homepage.
In **Sitemaps**, check that Google processed the [live sitemap](https://games.tylerpeek.com/sitemap.xml)
and compare discovered pages with the deployed URLs. Inspect the homepage and each game separately to confirm indexing.
If the report says **Couldn't fetch**, check the last read date and run **Test live URL**
on the sitemap in URL Inspection. A successful live fetch confirms access only.
Check the Sitemaps report again for processing status.

## Browser compatibility

After `npm ci --ignore-scripts`, run these checks from the repository root. Replace `webkit` with `chromium` or `firefox` for the other bundled engines.

```sh
npx playwright install webkit
node scripts/keyboard.mjs webkit
node scripts/gameplay.mjs webkit
```

For installed Google Chrome, Microsoft Edge or Brave on macOS, pass `chrome`, `msedge` or `brave` to the two scripts. [Browser compatibility](.github/workflows/browser.yml) covers Chromium, Firefox, WebKit, Chrome and Edge on Linux. Brave uses the standard macOS install path locally.

The keyboard tests run the local files at desktop and narrow sizes. Gameplay tests serve the checkout on an intercepted HTTPS origin in disposable browser contexts. They exercise both themes, previews, scoring, purchases, resets, persistence, completion, respawn, all crops and upgrades, the full garden and blocked storage. They seed funds and near-completion states, advance the browser clock, and simulate page hide/show, touch and rotation. WebKit is an engine-level check. Keep testing Safari, real tab switching and physical mobile devices separately.

## Manual accessibility checks

Use a fresh browser profile to keep test progress separate from saved games. Record the browser, operating system, zoom level, expected result and actual behavior for any failure.

1. In Safari, enable keyboard navigation and VoiceOver. Start on the homepage. Check that the theme button describes the current setting and the action, then follow each game link.
2. In Black Box, locate the remaining pixel count and point total. Earn 10 points, buy the first upgrade and check that focus returns to the box. On completion, verify that the clear message is spoken and that focus reaches Respawn about a second later, then respawn and press Space to play again.
3. In Pixel Garden, confirm the selected crop is announced. Activate Plant all. Leave focus on the growing plot and listen for readiness without a stream of countdown announcements. Plant again and activate the growing plot to request its remaining time. Harvest all and check that focus moves to Plant all.
4. Use Shift+Tab to reach Games and return home. Check that every focused control has a visible outline in both themes. Arm Reset once and let it expire without losing progress.
5. In a desktop browser at 200% and 400% zoom, reach every control by scrolling vertically. Check long scores, the full garden and the cleared box for overlapping text or clipped controls.

## Maintenance checks

Use the Node version in `.nvmrc`, run `npm ci --ignore-scripts`, then
`npx playwright install --only-shell chromium` and `npm run check`.
This runs linting, coverage, dependency audit, page budgets, keyboard tests,
axe in both themes at 320 and 1280 pixels, and Chromium gameplay.
Each offline page must load in one request. The limit is 32 KiB including inline scripts and CSS, with 64 KiB for Taking Shape to accommodate its embedded bird illustrations and 160 KiB for Model Citizen, which draws a whole street and holds all of its rules and writing.
Model Citizen 3D has 208 KiB because it adds a renderer, a town and driving with no
libraries. Without WebGL 2 it plays on a map instead.
Static Cling has 192 KiB for its renderer, three maps, physics, bots, wardrobe and online rooms. It needs WebGL 2 and says so when it is missing.
CI also exercises Firefox, WebKit, Chrome and Edge. Pages publishes the root
of main. Keep the existing game URLs stable for bookmarks and saved progress.

## Online play

Static Cling goes online only after someone makes or joins a room. There is no game server.

- **Finding each other:** three free public MQTT brokers (EMQX, HiveMQ and Mosquitto) pass on the first hello. It is encrypted with a key made from the room code. Any one of them is enough, but they are shared test services with no uptime promise.
- **Playing:** browsers then connect directly to the host with WebRTC, using Cloudflare and Google STUN servers to find a route. The host's browser runs the round, so the room closes when the host leaves.
- **Limits:** there is no relay server, so some school, work and mobile networks can't connect. Online play needs HTTPS or localhost.
- **Privacy:** people in a room could find out each other's internet address. There is no public room list and no chat. Names are limited to 12 letters, numbers and simple marks.

To try it on one computer, start the local server above and open the game in two windows.

## Traffic

Only top-level visits on the published GitHub Pages site send a low-priority image request to [GoatCounter](https://tpeek-games.goatcounter.com/). The counter uses a fixed page or catalog path and a random cache buster. It omits query strings and referrers and skips local previews, embedded pages, Do Not Track and Global Privacy Control.
