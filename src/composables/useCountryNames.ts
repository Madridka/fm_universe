import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { FootballDatabase } from '@/football'

/** Индексирует названия стран из справочника при смене языка обеих таблиц базы. */
export const useCountryNames = (db: FootballDatabase) => {
  const { locale } = useI18n()
  return computed(
    () =>
      new Map(
        db.data.countries.map(country => [
          country.id,
          country.localizedNames?.[locale.value] ?? country.name,
        ]),
      ),
  )
}
