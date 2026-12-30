// Сравнивать строки можно только после проверки строгого формата YYYY-MM-DD.
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year > 0 && day > 0 && day <= days[month - 1]
}

export function checkDate(value: string) {
  if (!isCalendarDate(value)) throw new Error(`Некорректная календарная дата «${value}».`)
}

export function ageAtDate(birthDate: string, date: string) {
  checkDate(birthDate)
  checkDate(date)
  if (date < birthDate) throw new Error('Дата расчёта возраста раньше рождения.')
  // Для родившихся 29 февраля в невисокосный год возраст меняется 1 марта.
  const beforeBirthday = date.slice(5) < birthDate.slice(5)
  return Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4)) - Number(beforeBirthday)
}

export function containsDate(date: string, from: string, to: string) {
  return from <= date && date < to
}
