<script setup lang="ts">
import { computed } from 'vue'
import type { FootballDatabase, ClubId } from '../../football'
import { resolveClubCrest } from '../../football/integration/assets'
import type { ClubRow } from './display'
import FootballImage from './FootballImage.vue'

const props = defineProps<{
  db: FootballDatabase
  clubs: ClubRow[]
  selectedId?: ClubId
}>()
defineEmits<{ select: [id: ClubId] }>()

const countries = new Map(
  props.db.data.countries.map((c) => [c.id, c.localizedNames?.ru ?? c.name]),
)
const seasons = new Map(props.db.data.seasons.map((s) => [s.id, s.displayName]))
const rows = computed(() =>
  props.clubs.map(({ club, name, squad, snapshot }) => ({
    id: club.id,
    name,
    country: countries.get(club.countryId),
    crest: resolveClubCrest(club, snapshot),
    competitions: snapshot.competitionIds
      .map((id) => props.db.getCompetitionById(id)?.name)
      .join(', '),
    season: seasons.get(snapshot.seasonId),
    size: squad.length,
  })),
)
</script>
<template>
  <div v-if="rows.length" class="grid-scroll">
    <table aria-label="Клубы на выбранную дату">
      <thead>
        <tr>
          <th>Клуб</th>
          <th>Страна</th>
          <th>Соревнование</th>
          <th>Сезон состава</th>
          <th>Игроков в базе</th>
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
  <p v-else>На эту дату нет данных о клубах.</p>
</template>
