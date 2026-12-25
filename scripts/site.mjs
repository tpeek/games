import { pages } from '../tests/pages.mjs'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import assert from 'node:assert/strict'
import stylelint from 'stylelint'
import { ESLint } from 'eslint'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: {
    languageOptions: { sourceType: 'script' },
    rules: { 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-redeclare': 'error' },
  },
})
const browser = await chromium.launch()
try {
  for (const [file, source] of pages) {
    const html = readFileSync(file, 'utf8')
    const css = Array.from(html.matchAll(/<style>([\s\S]*?)<\/style>/g), (m) => m[1]).join('\n')
    const result = await stylelint.lint({
      code: css,
      config: {
        rules: {
          'property-no-unknown': true,
          'color-no-invalid-hex': true,
          'declaration-block-no-duplicate-properties': [
            true,
            { ignore: ['consecutive-duplicates-with-different-values'] },
          ],
          'block-no-empty': true,
          'unit-no-unknown': true,
        },
      },
    })
    if (result.errored) {
      console.log(result.report)
      process.exitCode = 1
    }
    const [lint] = await eslint.lintText(source)
    assert.deepEqual(lint.messages, [], file)
    const page = await browser.newPage()
    const requests = []
    page.on('request', (r) => requests.push(r.url()))
    await page.goto(pathToFileURL(file).href)
    await page.evaluate(() => document.fonts.ready.then(() => true))
    const bytes = Buffer.byteLength(html)
    console.log(basename(file), bytes, 'bytes', requests.length, 'requests')
    assert.equal(requests.length, 1)
    const limit =
      {
        'taking-shape.html': 64,
        'model-citizen.html': 160,
        'model-citizen-3d.html': 208,
        'static-cling.html': 192,
      }[basename(file)] ?? 32
    assert.ok(bytes <= limit * 1024, basename(file) + ' exceeds ' + limit + ' KiB')
    await page.close()
  }
} finally {
  await browser.close()
}
