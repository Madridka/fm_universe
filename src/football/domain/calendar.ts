import { FootballError } from '@/football/domain/errors'

// Сравнивать строки можно только после проверки строгого формата YYYY-MM-DD.
/** Проверяет формат YYYY-MM-DD и существование дня с учётом високосных лет. */
export const isCalendarDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year > 0 && day > 0 && day <= days[month - 1]
}

/** Отклоняет несуществующие календарные даты. */
export const checkDate = (value: string) => {
  if (!isCalendarDate(value))
    throw new FootballError('invalidDate', `Некорректная календарная дата «${value}».`, { value })
}

/** Считает полные годы на игровую дату. Для 29 февраля в обычный год граница приходится на 1 марта. */
export const ageAtDate = (birthDate: string, date: string) => {
  checkDate(birthDate)
  checkDate(date)
  if (date < birthDate)
    throw new FootballError('beforeBirth', 'Дата расчёта возраста раньше рождения.', {})
  // Для родившихся 29 февраля в невисокосный год возраст меняется 1 марта.
  const beforeBirthday = date.slice(5) < birthDate.slice(5)
  return Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4)) - Number(beforeBirthday)
}

/** Проверяет принадлежность интервалу без правой границы. */
export const containsDate = (date: string, from: string, to: string) => {
  return from <= date && date < to
}
