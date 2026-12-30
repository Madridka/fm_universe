/** Хеш FNV-1a по кодовым единицам UTF-16. Возвращает стабильный беззнаковый 32-битный seed. */
export const hashSeed = (input: string) => {
  let seed = 0x811c9dc5
  for (let i = 0; i < input.length; i++) seed = Math.imul(seed ^ input.charCodeAt(i), 0x01000193)
  return seed >>> 0
}

/** Создаёт отдельный поток Mulberry32 в диапазоне [0, 1) из 32-битного начального значения. */
export const seededRandom = (seed: number) => {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('seed')
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000
  }
}
