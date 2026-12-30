import { loadFootballData } from '../src/data/football'
import { validateDatabase } from '../src/football/database/validation'

const issues = validateDatabase(await loadFootballData())
for (const { severity, entity, id, field, message } of issues) {
  console.log(`[${severity}] ${entity} ${id} · ${field} — ${message}`)
}
const errors = issues.filter((item) => item.severity === 'ERROR').length
const warnings = issues.filter((item) => item.severity === 'WARNING').length
console.log(
  `Ошибок — ${errors}, предупреждений — ${warnings}, сообщений — ${issues.length - errors - warnings}.`,
)
if (errors > 0) process.exitCode = 1
