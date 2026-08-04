/**
 * PONTO DE PARTIDA DO PROCESSO
 *
 * O Next chama `register()` uma vez, quando o servidor sobe, antes de atender a
 * primeira requisição. É o único lugar do framework onde cabe "ligar algo que
 * roda sozinho" — qualquer outro (um módulo importado por uma página, um Route
 * Handler) só executaria depois de alguém abrir o navegador, o que é exatamente o
 * que o laço de execução existe para não depender.
 *
 * O `if` de runtime não é cerimônia: este arquivo também é avaliado no runtime de
 * borda, onde não existe `setInterval` de processo longo nem acesso ao sistema de
 * arquivos onde vive o estado de trading.
 */

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  /**
   * Import dinâmico, e não estático no topo.
   *
   * `scheduler.ts` é `server-only` e arrasta o motor de execução inteiro. Importar
   * no topo faria esse grafo ser avaliado no runtime de borda também, onde ele
   * quebra — e a quebra apareceria como erro de build, não como aviso.
   */
  const { startScheduler } = await import('@/lib/server/scheduler')

  startScheduler()
}
