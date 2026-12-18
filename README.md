# Games

[![Accessibility](https://github.com/tpeek/games/actions/workflows/accessibility.yml/badge.svg)](https://github.com/tpeek/games/actions/workflows/accessibility.yml)
[![Security](https://github.com/tpeek/games/actions/workflows/security.yml/badge.svg)](https://github.com/tpeek/games/actions/workflows/security.yml)
[![Unit tests](https://github.com/tpeek/games/actions/workflows/unit-tests.yml/badge.svg)](https://github.com/tpeek/games/actions/workflows/unit-tests.yml)

[Roadmap and game ideas](ROADMAP.md)

Five small browser games built with HTML, CSS, and vanilla JavaScript. Each game lives in a single file and runs without downloads, dependencies, or a build step.

| Game | How to play |
| --- | --- |
| [Taking Shape: Dinosaurs](taking-shape-dinosaurs.html) | Identify 50 dinosaurs as their shapes appear. Guess early for up to 100 points per dinosaur. |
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

Each game saves progress separately in browser local storage. Use the same browser profile and address to continue a game. Switching between a local file and a server can give you a separate save. Click **Reset** twice within three seconds to clear the current game's progress.

## Add a game

1. Add a self-contained HTML file with a unique name and storage key.
2. Copy a game link in the navigation section of `index.html`. Update its destination, preview, title, and description. The grid expands automatically.
3. Include a **← Games** link to `index.html` and add the game to the table above.

## Edit the dinosaurs

The drawings for Taking Shape: Dinosaurs are short text instructions in [art/dinosaurs.txt](art/dinosaurs.txt). A [script](scripts/dinosaurs.mjs) turns them into finished SVGs and packs them into the page. The top of the script explains each instruction. After changing a drawing, run this command with Node 22 and commit both files. It needs no installed packages.

```sh
npm run dinosaurs
```

The script only runs when you change the art. Browsers get finished SVGs, and publishing still has no build step. `npm test` fails if the page and the drawings differ. The Triceratops on the homepage and the sharing image in `previews/` are separate copies, so update them too if those dinosaurs change.

## Quick checks

- Open each game from the homepage and return with **← Games**.
- Check the score and controls on a narrow screen and a wide screen.
- Earn points or coins and reload to confirm progress persists.
- Switch tabs with the auto-remover running, then return and check that it skipped the time away.
- Leave a carrot growing for five seconds in a fresh garden. Return and check that it can be harvested.

## Unit tests

With Node 22, run `npm ci --ignore-scripts` once, then `npm test`. No browser or server is needed. To run one game, use `node --test tests/black-box.test.mjs` or `node --test tests/harvest.test.mjs`.

The [test harness](tests/game.mjs) loads each game's inline JavaScript into a fresh Node VM context. It controls time, random rolls and storage so tests can simulate an offline crop or a paused tab instantly. The browser suite covers the real DOM, focus and layout.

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

[Accessibility](.github/workflows/accessibility.yml) runs keyboard and layout checks at desktop and narrow viewport sizes, then runs axe in Chromium across seven states in each theme. Any detected violation fails the job. Find the summary in the workflow run and download the accessibility artifact for JSON results and screenshots of violations. Reports expire after 30 days. The viewport checks approximate zoom. They do not test speech output or browser zoom controls.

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
2. In Black Box, locate the remaining pixel count and point total. Earn 10 points, buy the first upgrade and check that focus returns to the box. On completion, verify that the clear message is spoken, then respawn and press Space to play again.
3. In Pixel Garden, confirm the selected crop is announced. Activate Plant all. Leave focus on the growing plot and listen for readiness without a stream of countdown announcements. Plant again and activate the growing plot to request its remaining time. Harvest all and check that focus moves to Plant all.
4. Use Shift+Tab to reach Games and return home. Check that every focused control has a visible outline in both themes. Arm Reset once and let it expire without losing progress.
5. In a desktop browser at 200% and 400% zoom, reach every control by scrolling vertically. Check long scores, the full garden and the cleared box for overlapping text or clipped controls.

## Maintenance checks

Use the Node version in `.nvmrc`, run `npm ci --ignore-scripts`, then
`npx playwright install --only-shell chromium` and `npm run check`.
This runs linting, coverage, dependency audit, page budgets, keyboard tests,
axe in both themes at 320 and 1280 pixels, and Chromium gameplay.
Each offline page must load in one request. The limit is 32 KiB including inline scripts and CSS, with 64 KiB for each Taking Shape page to accommodate its embedded illustrations.
CI also exercises Firefox, WebKit, Chrome and Edge. Pages publishes the root
of main. Keep the existing game URLs stable for bookmarks and saved progress.

## Traffic

Only top-level visits on the published GitHub Pages site send a low-priority image request to [GoatCounter](https://tpeek-games.goatcounter.com/). The counter uses a fixed page or catalog path and a random cache buster. It omits query strings and referrers and skips local previews, embedded pages, Do Not Track and Global Privacy Control.
