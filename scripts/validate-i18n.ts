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

/** Обходит до двух уровней JSON и исключает повторные ключи до их слияния парсером. */
const readMessages = (
  node: ts.Expression,
  path: string,
  entries: Map<string, string>,
  nested = false,
) => {
  if (!ts.isObjectLiteralExpression(node) || !node.properties.length) throw new Error(path)
  const keys = new Set<string>()
  for (const field of node.properties) {
    if (!ts.isPropertyAssignment(field) || !ts.isStringLiteral(field.name)) throw new Error(path)
    const key = field.name.text
    const id = path + '.' + key
    const valid = nested ? /^[A-Za-z][A-Za-z0-9_]*$/ : /^[a-z][A-Za-z0-9]*$/
    if (!valid.test(key) || keys.has(key)) throw new Error(id)
    keys.add(key)
    const value = field.initializer
    if (!nested && ts.isObjectLiteralExpression(value)) readMessages(value, id, entries, true)
    else {
      if (!ts.isStringLiteral(value) || value.text.split('|').some(part => !part.trim()))
        throw new Error(id)
      entries.set(id, parameters(value.text))
    }
  }
}

/** Сопоставляет пространства имён файлов с путями vue-i18n. */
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
    JSON.parse(raw)
    const json = ts.parseJsonText(file, raw)
    const statement = json.statements[0]
    if (!ts.isExpressionStatement(statement)) throw new Error(file)
    readMessages(statement.expression, namespace, entries)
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
