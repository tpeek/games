import { after } from 'node:test'
import { readdirSync } from 'node:fs'
import { basename } from 'node:path'
import instrument from 'istanbul-lib-instrument'
import coverage from 'istanbul-lib-coverage'
import report from 'istanbul-lib-report'
import reports from 'istanbul-reports'
import { pages, counters } from '../tests/pages.mjs'

const minimum = 95
if (!pages.size) throw new Error('No production scripts found')
for (const [file, source] of pages) {
  const collector = instrument.createInstrumenter()
  pages.set(file, collector.instrumentSync(source, file))
  // Include unvisited pages in the denominator.
  counters[file] = collector.lastFileCoverage()
}

after(() => {
  const coverageMap = coverage.createCoverageMap(counters)
  const context = report.createContext({ dir: 'reports/coverage', coverageMap })
  for (const type of ['text', 'json-summary', 'html']) reports.create(type).execute(context)
  for (const file of pages.keys()) {
    const summary = coverageMap.fileCoverageFor(file).toSummary()
    for (const metric of ['lines', 'branches', 'functions', 'statements']) {
      const { total, covered } = summary[metric]
      if (covered * 100 < total * minimum) {
        console.error(basename(file), metric, 'below', minimum + '%')
        process.exitCode = 1
      }
    }
  }
})

for (const file of readdirSync('tests').filter(name => name.endsWith('.test.mjs'))) {
  await import('../tests/' + file)
}
