/** Una línea JSON por llamada a herramienta. Sin cuerpos ni datos personales. */
export function logToolCall(entry: { client: string; tool: string; path: string; status: number | string; ms: number }): void {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }));
}
