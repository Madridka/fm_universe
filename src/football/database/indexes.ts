/** Группирует записи по вычисляемому ключу. */
export const groupBy = <T, K>(items: readonly T[], key: (item: T) => K) => {
  const index = new Map<K, T[]>()
  for (const item of items) {
    const id = key(item)
    const group = index.get(id)
    if (group) group.push(item)
    else index.set(id, [item])
  }
  return index
}

/** Отклоняет неоднозначный результат поиска. */
export const unique = <T>(items: readonly T[] | undefined, key: string): T | undefined => {
  if (items && items.length > 1) throw new Error(`Неоднозначные данные для «${key}».`)
  return items?.[0]
}

/** Приводит значение к форме для сравнения. */
const normalize = (text: string) => {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

/** Индексирует варианты имён для поиска. */
export const nameIndex = <T>(items: readonly T[], names: (item: T) => (string | undefined)[]) => {
  const index = items.map(item => ({ item, name: normalize(names(item).join(' ')) }))
  return (query: string) => {
    const needle = normalize(query)
    return index.filter(({ name }) => name.includes(needle)).map(({ item }) => item)
  }
}

/** Рекурсивно защищает исходные данные от изменений. */
export const freezeData = <T>(value: T): T => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeData(child)
    Object.freeze(value)
  }
  return value
}
