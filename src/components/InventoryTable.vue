<script setup lang="ts">
import type { CategoryStats } from '../game/diagnostics/Inventory'

defineProps<{ rows: CategoryStats[] }>()
const number = new Intl.NumberFormat('ru-RU')
const size = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
function mib(bytes: number) {
  return bytes > 0 && bytes < 0.01 * 1048576 ? '<0,01' : size.format(bytes / 1048576)
}
</script>

<template>
  <div class="scroll" tabindex="0" role="region" aria-label="Ресурсы по категориям">
    <table aria-label="Геометрия и оценка объёма ресурсов">
      <thead>
        <tr>
          <th scope="col">Категория</th>
          <th scope="col">Mesh</th>
          <th scope="col">Объекты</th>
          <th scope="col">Геометрии</th>
          <th scope="col">Вершины</th>
          <th scope="col">Треугольники</th>
          <th scope="col">Материалы</th>
          <th scope="col">Текстуры</th>
          <th scope="col">Буферы ≈ МиБ</th>
          <th scope="col">Текстуры ≈ МиБ</th>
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
