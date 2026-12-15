# Games roadmap

Keep each game small enough to understand on the first screen. Give players a reason to come back without requiring an account or a tutorial.

[Play locally](README.md#play-locally) · [High scores](#high-scores) · [Quality and reliability](#quality-and-reliability) · [Game ideas](#game-ideas)

## Up next

- [ ] **Test with VoiceOver in Safari.** Follow the [manual accessibility checks](README.md#manual-accessibility-checks). Record the Safari and macOS versions and any lost focus or confusing announcements.
- [ ] **Protect existing saves.** Turn the [quick checks](README.md#quick-checks) into browser tests. Include a final pixel removed automatically and a crop that ripens while the page is closed.
- [ ] **Try one personal best.** Start with Black Box. Show the result on the existing completion screen and see whether it makes a second run more appealing.

## High scores

- [ ] **Black Box — fastest first clear.** Time a fresh box from the first click through the last pixel. Count only visible play time, preserve elapsed time across reloads and exclude respawns with inherited upgrades.
- [ ] **Pixel Garden — biggest harvest.** Track the most coins earned from a single harvest action, including Harvest all and lucky payouts. Show the crop count beside the record so players can tell how they earned it.
- [ ] **Save records locally.** Keep each game's best separate from spendable points or coins. Explain what Reset clears before confirmation. Test ties, reloads, unavailable storage and saves created before records existed.
- [ ] **Celebrate quietly.** Show a new best once, announce it to screen readers and avoid interrupting play. Keep the live score centered.

## Automated checks in place

- [x] **Search and sharing metadata.** Check page titles, descriptions, canonical URLs, sitemap entries and sharing preview files.

- [x] **Browser gameplay.** Run [keyboard and feature tests](README.md#browser-compatibility) across browser engines, including save restoration and simulated touch.

- [x] **Coverage.** Enforce 95% per page for lines, statements, functions and branches. Publish HTML and JSON reports on every unit test run in CI.

- [x] **Unit tests.** Exercise the game rules, timers, purchases and save recovery with [Node tests](README.md#unit-tests).

- [x] **Keyboard and reflow.** Enter each game from the homepage, play with Tab, Enter and Space, then return. Check focus after purchases, respawning and bulk garden actions in Chromium at 1280 × 720 and 320 × 256.

- [x] **Accessibility scans.** Check both themes on the homepage, in both games, during reset confirmation, after clearing the box and when crops are ready.
- [x] **Security scans.** Run CodeQL and npm audit on pull requests, main and a weekly schedule. See [automated checks](README.md#automated-checks).

## Quality and reliability

- [ ] **Accessibility.** Manually check applicable WCAG 2.2 A and AA criteria, including keyboard operation, visible focus, contrast, zoom and touch targets. Check that crop readiness is clear without announcing every timer tick.
- [ ] **Browser and device testing.** Check real tab switching and portrait and landscape play on physical iOS and Android devices. Capture screenshots and console errors for failures.
- [ ] **Security and privacy.** Test malformed saves, unexpected crop IDs and out-of-range upgrades. Validate stored values before rendering. Keep player data on the device. Before hosting, verify HTTPS and test a content security policy that supports the inline scripts and generated sprite images.
- [ ] **SEO and sharing.** After publication, verify the live sitemap and sharing previews. Submit the sitemap in Search Console and check indexing for all three canonical URLs.
- [ ] **Performance.** Measure initial load and input response with a full garden and maximum click speed. Check that background tabs avoid unnecessary rendering and storage writes.
- [ ] **Release checks.** Add link checks alongside the accessibility and browser scans. Keep screenshots for review and document any manual checks still needed.

## Growing the collection

- [ ] **Keep browsing simple.** Add a third game using the existing card grid. Check how a lone card wraps on wide and narrow screens before adding filters.
- [ ] **Make returning easy.** Try a small personal best or last-played marker on each card. Keep the homepage usable when storage is blocked.

## Game ideas

- **Field Notes.** Identify pixel birds from their silhouettes. Reveal one color per hint and score the longest correct streak.
- **Switchback.** Draw a cycling route across a small elevation map. Reach every checkpoint with the least climbing.
- **Night Shift.** Rotate mirrors to guide a beam through every star. Count the turns used to solve each board.
- **Rain Barrel.** Slide a barrel between three downspouts to catch a short rainstorm. Aim for the fewest missed drops.
- **Tiny Orchard.** Place trees on a grid so each gets sunlight as shadows move. Score the number of thriving trees after one season.

## Questions to explore

- Would a shared daily puzzle make scores fun to compare without a public leaderboard?
- Should a fresh start preserve personal bests? Decide before shipping records so the Reset wording matches the behavior.
- Which prototype is still fun with the score hidden? Use that playtest to choose the next game.
