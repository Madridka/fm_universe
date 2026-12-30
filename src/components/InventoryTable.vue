<script setup lang="ts">
/** Показывает количество объектов и оценку памяти по категориям сцены. */

import { useI18n } from 'vue-i18n'

import type { CategoryStats } from '@/game/diagnostics/Inventory'

const { t, locale } = useI18n()

defineProps<{ rows: CategoryStats[] }>()
const number = new Intl.NumberFormat(locale.value)
const size = new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 })
/** Переводит байты в мебибайты. */
const mib = (bytes: number) => {
  return bytes > 0 && bytes < 0.01 * 1048576 ? '<0,01' : size.format(bytes / 1048576)
}
</script>

<template>
  <div class="scroll" tabindex="0" role="region" :aria-label="t('laboratory.resourcesByCategory')">
    <table :aria-label="t('laboratory.geometryAndEstimatedResourceUsage')">
      <thead>
        <tr>
          <th scope="col">{{ t('laboratory.category') }}</th>
          <th scope="col">Mesh</th>
          <th scope="col">{{ t('laboratory.objects') }}</th>
          <th scope="col">{{ t('laboratory.geometries') }}</th>
          <th scope="col">{{ t('laboratory.vertices') }}</th>
          <th scope="col">{{ t('laboratory.triangles') }}</th>
          <th scope="col">{{ t('laboratory.materials') }}</th>
          <th scope="col">{{ t('laboratory.textures') }}</th>
          <th scope="col">{{ t('laboratory.buffersMib') }}</th>
          <th scope="col">{{ t('laboratory.texturesMib') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.name">
          <td>{{ row.name }}</td>
          <td>{{ number.format(row.meshes) }}</td>
          <td>{{ number.format(row.objects) }}</td>
          <td>{{ number.format(row.geometries) }}</td>
          <td>{{ number.format(row.vertices) }}</td>
          <td>{{ number.format(row.triangles) }}</td>
          <td>{{ number.format(row.materials) }}</td>
          <td>{{ number.format(row.textures) }}</td>
          <td>{{ mib(row.geometryBytes) }}</td>
          <td>{{ mib(row.textureBytes) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
