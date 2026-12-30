<script setup lang="ts">
/** Отображает клубы выбранного среза и передаёт выбор состава. */

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import FootballImage from '@/components/football/FootballImage.vue'

import { useCountryNames } from '@/composables/useCountryNames'

import { resolveClubCrest } from '@/football/integration/assets'

import type { ClubRow } from '@/components/football/display'
import type { ClubId, FootballDatabase } from '@/football'

const { t } = useI18n()

const props = defineProps<{
  db: FootballDatabase
  clubs: ClubRow[]
  selectedId?: ClubId
}>()
defineEmits<{ select: [id: ClubId] }>()

const countries = useCountryNames(props.db)
const seasons = new Map(props.db.data.seasons.map(s => [s.id, s.displayName]))
const rows = computed(() =>
  props.clubs.map(({ club, name, squad, snapshot }) => ({
    id: club.id,
    name,
    country: countries.value.get(club.countryId),
    crest: resolveClubCrest(club, snapshot),
    competitions: snapshot.competitionIds
      .map(id => props.db.getCompetitionById(id)?.name)
      .join(', '),
    season: seasons.get(snapshot.seasonId),
    size: squad.length,
  })),
)
</script>
<template>
  <div v-if="rows.length" class="grid-scroll tw:my-3 tw:overflow-auto">
    <table
      class="tw:w-full tw:text-left tw:text-control"
      :aria-label="t('controls.clubsOnSelectedDate')"
    >
      <thead>
        <tr>
          <th>{{ t('football.club') }}</th>
          <th>{{ t('football.country') }}</th>
          <th>{{ t('football.competition') }}</th>
          <th>{{ t('football.squadSeason') }}</th>
          <th>{{ t('football.playersInDatabase') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.id"
          class="selectable"
          :class="{ selected: row.id === selectedId }"
          @click="$emit('select', row.id)"
        >
          <td>
            <button class="record" :aria-pressed="selectedId === row.id">
              <FootballImage :asset="row.crest" crest />{{ row.name }}
            </button>
          </td>
          <td>{{ row.country }}</td>
          <td>{{ row.competitions || '—' }}</td>
          <td>{{ row.season }}</td>
          <td>{{ row.size }}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <p v-else>{{ t('football.noClubDataForThisDate') }}</p>
</template>
