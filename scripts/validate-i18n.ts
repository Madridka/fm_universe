import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import ts from 'typescript'

/** Обходит файлы каталога, не затрагивая сборку и зависимости. */
const listFiles = (root: string): string[] =>
  readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const file = join(root, entry.name)
    return entry.isDirectory() ? listFiles(file) : [file]
  })

/** Сравнивает имена параметров, разрешая переводчику менять их порядок. */
const parameters = (message: string) => {
  const pattern = /\{([a-zA-Z_]\w*|\d+)\}/g
  if (/[{}]/.test(message.replace(pattern, ''))) throw new Error('Invalid interpolation ' + message)
  return [...new Set([...message.matchAll(pattern)].map(match => match[1]))].sort().join(',')
}

/** Читает плоские пространства имён и выявляет повторные ключи до их слияния JSON.parse. */
const readLocale = (language: string) => {
  const entries = new Map<string, string>()
  const namespaces = new Set<string>()
  const root = join('src', 'locales', language)
  for (const name of readdirSync(root)) {
    if (!/^[a-z][A-Za-z0-9]*\.json$/.test(name)) throw new Error(name)
    const namespace = name.slice(0, -5)
    if (namespaces.has(namespace.toLowerCase())) throw new Error(name)
    namespaces.add(namespace.toLowerCase())
    const file = join(root, name)
    const raw = readFileSync(file, 'utf8')
    const data: unknown = JSON.parse(raw)
    if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length)
      throw new Error(file)
    const json = ts.parseJsonText(file, raw)
    const statement = json.statements[0]
    if (
      !ts.isExpressionStatement(statement) ||
      !ts.isObjectLiteralExpression(statement.expression) ||
      statement.expression.properties.length !== Object.keys(data).length
    )
      throw new Error('Duplicate key ' + file)
    for (const [key, value] of Object.entries(data)) {
      const id = namespace + '.' + key
      if (
        !/^[a-z][A-Za-z0-9]*$/.test(key) ||
        typeof value !== 'string' ||
        value.split('|').some(part => !part.trim())
      )
        throw new Error(file + ' ' + id)
      entries.set(id, parameters(value))
    }
  }
  if (!entries.size) throw new Error(root)
  return entries
}

const ru = readLocale('ru')
const en = readLocale('en')
for (const id of new Set([...ru.keys(), ...en.keys()])) {
  if (ru.get(id) !== en.get(id)) throw new Error('Locale mismatch ' + id)
}
for (const file of listFiles('src').filter(path => /\.(ts|vue)$/.test(path))) {
  const code = readFileSync(file, 'utf8')
  for (const [, id] of code.matchAll(/(?:^|[^\w$])\$?t\(\s*['"]([\w.]+)['"]\s*[,)]/g)) {
    if (!ru.has(id)) throw new Error(file + ' ' + id)
  }
}
console.log('ru / en', ru.size)
