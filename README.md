# Games

[Roadmap and game ideas](ROADMAP.md)
Two small browser games built with HTML, CSS, and vanilla JavaScript. Each game lives in a single file and runs without downloads, dependencies, or a build step.

| Game | How to play |
| --- | --- |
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

## Quick checks

- Open each game from the homepage and return with **← Games**.
- Check the score and controls on a narrow screen and a wide screen.
- Earn points or coins and reload to confirm progress persists.
- Switch tabs with the auto-remover running, then return and check that it skipped the time away.
- Leave a carrot growing for five seconds in a fresh garden. Return and check that it can be harvested.

## Automated checks

GitHub Actions runs on pull requests to main, pushes to main, Monday mornings (UTC), and manual dispatch. The games still run without installing packages. To run the checks locally with Node 22 from the repository root, use the following commands.

```sh
npm ci --ignore-scripts
npx playwright install --only-shell chromium
npm run a11y
npm audit --audit-level=high --include=dev
```

[Accessibility](.github/workflows/accessibility.yml) runs axe in Chromium across seven states in each theme. Any detected violation fails the job. Find the summary in the workflow run and download the accessibility artifact for JSON results and screenshots of violations. Reports expire after 30 days. Keyboard, screen reader and zoom testing still need manual review.

[Security](.github/workflows/security.yml) runs CodeQL on JavaScript and Actions workflows. Review findings in GitHub's Security tab. The separate npm audit job fails on high or critical advisories, including development dependencies.
