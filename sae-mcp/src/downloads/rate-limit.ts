export type RateDecision = { ok: true } | { ok: false; tooBig: true } | { ok: false; tooBig: false; retryAfterSeconds: number };

/** Ventana deslizante por cliente: cada cliente tiene su propio contador. */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    readonly limit: number,
    private readonly windowMs = 60_000,
    private readonly clock: () => number = Date.now,
  ) {}

  /**
   * Registra `n` llamadas. Si pasarían el límite no registra nada: devuelve
   * cuántos segundos faltan para que haya lugar para las `n` (o tooBig si un
   * solo lote ya supera el límite y nunca va a caber).
   */
  consume(key: string, n = 1): RateDecision {
    if (n <= 0) return { ok: true };
    if (n > this.limit) return { ok: false, tooBig: true };
    const now = this.clock();
    const recent = (this.hits.get(key) ?? []).filter((t) => t > now - this.windowMs);
    if (recent.length + n > this.limit) {
      this.hits.set(key, recent);
      // Hace falta que venzan (recent.length + n - limit) llamadas: la última de ellas libera el lugar.
      const idx = recent.length + n - this.limit - 1;
      const wait = Math.ceil(((recent[idx] ?? now) + this.windowMs - now) / 1000);
      return { ok: false, tooBig: false, retryAfterSeconds: Math.max(1, wait) };
    }
    for (let i = 0; i < n; i++) recent.push(now);
    this.hits.set(key, recent);
    return { ok: true };
  }
}
