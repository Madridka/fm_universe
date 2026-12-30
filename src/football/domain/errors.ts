/** Ошибка ядра с кодом для интерфейса и диагностикой для автономных клиентов. */
export class FootballError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly params: Record<string, string>,
  ) {
    super(message)
    this.name = 'FootballError'
  }
}
