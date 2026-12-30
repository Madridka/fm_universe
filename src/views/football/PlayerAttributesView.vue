<script setup lang="ts">
/** Объединяет выбор исторической записи, редактируемую копию и позиционные оценки без сцены. */

import { storeToRefs } from 'pinia'
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import AttributeFields from '@/components/football/attributes/AttributeFields.vue'
import GenerationPanel from '@/components/football/attributes/GenerationPanel.vue'
import PlayerPicker from '@/components/football/attributes/PlayerPicker.vue'
import PositionRatings from '@/components/football/attributes/PositionRatings.vue'
import ProfileActions from '@/components/football/attributes/ProfileActions.vue'
import PageLayout from '@/components/layout/PageLayout.vue'

import { useDatabaseStore } from '@/stores/football/database'
import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'
import { useSettingsStore } from '@/stores/settings'

import { calculateAllPositionRatings, normalizePosition } from '@/football/domain/ratings'
import { VISIBILITY_MODES } from '@/football/domain/scouting'

import '@/views/football/database.css'

defineEmits<{ help: [] }>()
const { t } = useI18n()
const database = useDatabaseStore()
const { db, point, failed: loadFailed, errors } = storeToRefs(database)
const editor = usePlayerAttributesStore()
const { session, busy, canEdit, developer, mode, message, failed, valid } = storeToRefs(editor)
const { interface: preferences } = storeToRefs(useSettingsStore())
const player = computed(() => {
  const snapshot = session.value?.snapshot
  if (!snapshot || !db.value) return
  const { playerId, effectiveFrom, primaryPosition, positions } = snapshot
  const club = db.value.getPlayerClubAtDate(playerId, effectiveFrom)
  return {
    name: db.value.getPlayerById(playerId)?.displayName,
    club: club && (db.value.getClubSnapshot(club.id, effectiveFrom)?.displayName ?? club.name),
    primary: normalizePosition(primaryPosition ?? positions[0]),
  }
})
const ratings = computed(() => {
  if (session.value) return calculateAllPositionRatings(session.value.draft.profile)
})

onMounted(() => {
  void database.load()
})
</script>

<template>
  <PageLayout :title="t('attributeEditor.title')" class="football-db attribute-editor">
    <div class="toolbar tw:mb-2 tw:flex tw:flex-wrap tw:items-center tw:gap-3">
      <RouterLink class="jump tw:mr-auto" :to="{ name: 'football-database' }">
        {{ t('attributeEditor.back') }}
      </RouterLink>
      <label>
        {{ t('attributeEditor.visibility') }}
        <select v-model="mode">
          <option v-for="id in VISIBILITY_MODES" :key="id" :value="id">
            {{ t('attributes.modes.' + id) }}
          </option>
        </select>
      </label>
      <label>
        <input v-model="developer" type="checkbox" />
        {{ t('attributeEditor.developer') }}
      </label>
      <select v-model="preferences.language" :aria-label="t('settings.language')">
        <option value="ru">{{ t('settings.russian') }}</option>
        <option value="en">{{ t('settings.english') }}</option>
      </select>
    </div>
    <div v-if="loadFailed" role="alert">
      {{ t('football.couldNotLoadTheFootballDatabase') }}
      <button @click="database.load()">{{ t('menu.retry') }}</button>
    </div>
    <p v-else-if="!db" role="status">{{ t('football.loadingFootballDatabase') }}</p>
    <p v-else-if="errors" role="alert">{{ t('football.theDatabaseContainsErrorsSeeData') }}</p>
    <p v-else-if="!point">{{ t('football.noHistoricalSnapshotsAvailable') }}</p>
    <fieldset v-else :disabled="busy" :aria-busy="busy">
      <div class="editor-grid">
        <aside class="attribute-panel filters tw:flex tw:min-h-0 tw:flex-col tw:overflow-y-auto">
          <PlayerPicker :db="db" />
          <GenerationPanel
            v-if="canEdit && session && player && ratings"
            :key="session.snapshot.id"
            :profile="session.draft.profile"
            :primary="player.primary"
            :rating="ratings[player.primary]"
          />
        </aside>
        <template v-if="session && player && ratings">
          <section class="attribute-panel tw:flex tw:min-h-0 tw:min-w-0 tw:flex-col">
            <div class="tw:mb-3 tw:flex tw:items-center tw:justify-between tw:gap-2">
              <div>
                <h2>{{ player.name }}</h2>
                <div class="tw:text-muted">
                  <span v-if="player.club">{{ player.club }} · </span>
                  <span v-if="session.age !== undefined">
                    {{ t('attributeEditor.age', { age: session.age }) }} ·
                  </span>
                  {{ player.primary }} · {{ t('attributes.positions.' + player.primary) }}
                </div>
              </div>
              <strong class="tw:text-xl tw:whitespace-nowrap tw:text-accent">
                {{ t('attributeEditor.ovr', { value: Math.round(ratings[player.primary]) }) }}
              </strong>
            </div>
            <AttributeFields :key="session.snapshot.id" />
          </section>
          <PositionRatings
            :profile="session.draft.profile"
            :ratings="ratings"
            :primary="player.primary"
          />
        </template>
        <p v-else-if="busy" role="status">{{ t('attributeEditor.loading') }}</p>
        <p v-else>{{ t('attributeEditor.choose') }}</p>
      </div>
      <ProfileActions v-if="canEdit && session" />
      <p v-else-if="session">{{ t('attributeEditor.preview') }}</p>
      <p v-if="session && !valid" role="alert">{{ t('attributeEditor.invalidPotential') }}</p>
      <p v-if="message" :role="failed ? 'alert' : 'status'">
        {{ t('attributeEditor.' + message) }}
      </p>
    </fieldset>
  </PageLayout>
</template>

<style>
/* Общая сетка панелей служебного экрана учитывает zoom оболочки и высоту окна. */
.football-db.attribute-editor {
  .content {
    width: min(1740px, 100%);
    font-size: 13px;
  }
  header {
    padding-block: 10px;
  }
  h1 {
    font-size: 23px;
    margin-bottom: 5px;
  }
  h2 {
    font-size: 17px;
  }
  h3 {
    font-size: 14px;
    margin: 0;
  }
  fieldset {
    padding: 0;
    margin: 0;
    min-width: 0;
    border: 0;
  }
  input,
  select,
  button {
    min-width: 0;
    padding: 4px 7px;
  }
  input[type='checkbox'] {
    width: 15px;
    height: 15px;
    margin: 0;
    accent-color: var(--accent);
    cursor: pointer;
  }
  label {
    gap: 5px;
  }
  .filters label {
    display: grid;
    gap: 3px;
  }
  .filters input,
  .filters select {
    width: 100%;
  }
  .editor-grid {
    display: grid;
    grid-template-columns: minmax(224px, 20fr) minmax(460px, 48fr) minmax(320px, 32fr);
    gap: 12px;
    height: max(510px, calc(100dvh / var(--ui-scale) - 226px));
  }
  .attribute-panel {
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 12px;
    background: #101923;
  }
  .attribute-scroll {
    scrollbar-width: thin;
    scrollbar-gutter: stable;
  }
  button[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
    background: #c8f1350d;
  }
  .actions {
    margin-top: 10px;
  }
  .groups button {
    font-size: 12px;
  }
}
@media (width < 1150px) {
  .football-db.attribute-editor .editor-grid {
    grid-template-columns: minmax(225px, 1fr) minmax(450px, 2fr);
    height: auto;
    grid-auto-rows: 600px;
  }
  .attribute-editor .editor-grid > :last-child {
    grid-column: 1 / -1;
  }
}
</style>
