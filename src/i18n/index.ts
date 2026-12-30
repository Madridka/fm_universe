import { createI18n } from 'vue-i18n'

type Dictionary = Record<string, string | Record<string, string>>
const messages: Record<'ru' | 'en', Record<string, Dictionary>> = { ru: {}, en: {} }
const labels = new Map<string, string>()
const dictionaries = import.meta.glob<Dictionary>('../locales/*/*.json', {
  eager: true,
  import: 'default',
})

for (const [path, dictionary] of Object.entries(dictionaries)) {
  const [, language, namespace] = /\/locales\/(ru|en)\/(\w+)\.json$/.exec(path) ?? []
  if (language !== 'ru' && language !== 'en') throw new Error(path)
  messages[language][namespace] = dictionary
  if (language === 'ru') {
    for (const [key, value] of Object.entries(dictionary)) {
      if (typeof value === 'string') labels.set(value, namespace + '.' + key)
    }
  }
}

/** Выбирает форму для одного, двух–четырёх и остальных с учётом исключения 11–14. */
const russianPlural = (count: number, choices: number) => {
  const n = Math.abs(count)
  if (choices === 2) return n === 1 ? 0 : 1
  const last = n % 10
  if (n % 100 >= 11 && n % 100 <= 14) return 2
  return last === 1 ? 0 : last >= 2 && last <= 4 ? 1 : 2
}

export const i18n = createI18n({
  pluralRules: { ru: russianPlural },
  legacy: false,
  locale: 'ru',
  fallbackLocale: 'ru',
  messages,
})

/** Сохраняет контракт реестра команд и подписей движка для потребителей без Vue. */
export const translateLabel = (label: string): string => {
  if (i18n.global.locale.value === 'ru') return label
  const key = labels.get(label)
  if (key) return i18n.global.t(key)
  return label
    .split(' · ')
    .map(part => {
      const item = labels.get(part)
      return item ? i18n.global.t(item) : part.replace(/^(\d+(?:\.\d+)?) м\/с$/, '$1 m/s')
    })
    .join(' · ')
}
