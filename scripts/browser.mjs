import { chromium, firefox, webkit } from 'playwright'

export const engine = process.argv[2] ?? 'chromium'
export async function launch() {
  const browser = engine === 'brave'
    ? await chromium.launch({ executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' })
    : ['chrome', 'msedge'].includes(engine)
      ? await chromium.launch({ channel: engine })
      : await ({ chromium, firefox, webkit })[engine].launch()
  console.log(engine, browser.version())
  return browser
}
