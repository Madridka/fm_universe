// WebGL2 не гарантирует поддержку таймеров. Запрашиваем только уже готовые
// результаты, а при заполнении очереди пропускаем замер, не задерживая кадр.
type TimerExtension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

export class GpuTimer {
  private readonly queries: WebGLQuery[] = []
  private head = 0
  private pending = 0
  private querying = false
  latest: number | null = null
  samples = 0
  totalMs = 0

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly ext: TimerExtension,
  ) {}

  /** Подготавливает ресурсы экземпляра. */
  static create(context: WebGLRenderingContext | WebGL2RenderingContext) {
    if (!('createQuery' in context)) return null
    const ext = context.getExtension('EXT_disjoint_timer_query_webgl2')
    return ext ? new GpuTimer(context, ext) : null
  }

  /** Читает доступный результат без ожидания завершения GPU. */
  private poll() {
    const { gl, ext } = this
    while (this.pending) {
      const query = this.queries[this.head]
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        this.reset()
        return
      }
      const ns = gl.getQueryParameter(query, gl.QUERY_RESULT)
      if (Number.isFinite(ns) && ns > 0) {
        this.latest = ns / 1e6
        this.samples++
        this.totalMs += this.latest
      }
      this.head = (this.head + 1) % this.queries.length
      this.pending--
    }
  }

  /** Открывает очередной интервал измерения. */
  begin() {
    this.poll()
    if (!this.queries.length) {
      for (let i = 0; i < 4; i++) {
        const query = this.gl.createQuery()
        if (!query) break
        this.queries.push(query)
      }
    }
    if (this.pending === this.queries.length) return
    const index = (this.head + this.pending) % this.queries.length
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.queries[index])
    this.querying = true
  }

  /** Завершает интервал измерения. */
  end() {
    if (!this.querying) return
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)
    this.pending++
    this.querying = false
  }

  // Незавершённые запросы старого сценария не должны попасть в следующий.
  /** Возвращает исходные параметры режима. */
  reset() {
    this.end()
    for (const query of this.queries) this.gl.deleteQuery(query)
    this.queries.length = 0
    this.pending = this.head = this.samples = this.totalMs = 0
    this.latest = null
  }
}
