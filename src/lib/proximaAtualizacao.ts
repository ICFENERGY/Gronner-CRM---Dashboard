/**
 * Horários da atualização automática da base (workflow sync-base), em horário de Brasília (UTC-3, sem horário de
 * verão): 06:00, 09:00, 12:00, 15:00 e 19:00. Se mudar o cron do sync-base, mude aqui também.
 */
export const HORAS_ATUALIZACAO = [6, 9, 12, 15, 19]

const BRT_MS = 3 * 3600_000
const DIA_MS = 24 * 3600_000

/** Próxima atualização depois de `agora` (ms) e o início da anterior (para mostrar "Atualizando…"). */
export function proximaAtualizacao(agora: number): { proxima: number; anterior: number } {
  // Meia-noite de Brasília do dia de `agora`, em ms UTC.
  const meiaNoite = Math.floor((agora - BRT_MS) / DIA_MS) * DIA_MS + BRT_MS
  const horarios: number[] = []
  for (const d of [-1, 0, 1]) for (const h of HORAS_ATUALIZACAO) horarios.push(meiaNoite + d * DIA_MS + h * 3600_000)
  const proxima = horarios.find((t) => t > agora) as number
  const anterior = [...horarios].reverse().find((t) => t <= agora) as number
  return { proxima, anterior }
}

export function formatarContagem(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}

export function horaBrasilia(t: number): string {
  return new Date(t - BRT_MS).toISOString().slice(11, 16)
}

/** Resposta de GET /api/sync/groner/status (só o que a faixa usa). */
export interface StatusSync {
  entities?: Record<string, { lastSuccessfulRunAt?: string | null; finishedAt?: string | null } | null | undefined>
}

/**
 * Hora real (ms) da última atualização bem-sucedida da base: a mais recente entre as entidades
 * (o tick de projetos grava lastSuccessfulRunAt; as cargas completas, finishedAt). null se não houver nenhuma.
 */
export function ultimaSincronizacao(status: StatusSync | null | undefined): number | null {
  let maior: number | null = null
  for (const e of Object.values(status?.entities ?? {})) {
    for (const campo of [e?.lastSuccessfulRunAt, e?.finishedAt]) {
      const t = campo ? Date.parse(campo) : NaN
      if (Number.isFinite(t) && (maior === null || t > maior)) maior = t
    }
  }
  return maior
}

/** "08:31" se for no mesmo dia (Brasília) de `agora`; senão "29/11 18:33". */
export function horaOuDataBrasilia(t: number, agora: number): string {
  const dia = (ms: number) => new Date(ms - BRT_MS).toISOString().slice(0, 10)
  if (dia(t) === dia(agora)) return horaBrasilia(t)
  const d = dia(t)
  return `${d.slice(8, 10)}/${d.slice(5, 7)} ${horaBrasilia(t)}`
}

/**
 * O que a faixa faz com o que sabe:
 * - base: hora da última atualização quando a página carregou os dados; real: a de agora no servidor.
 * - 'recarregar': passou um horário agendado (até 30 min) e a base dele já terminou → recarrega sozinha.
 *   Sem status do servidor (real null), recarrega pelo relógio, 150 s depois do horário, como antes.
 * - 'avisar': chegaram dados novos fora da janela de um horário agendado (atualização manual ou tick): mostra o botão.
 */
export function decidirRecarga({ agora, abertaEm, base, real, anterior, esperaMs = 150_000 }: {
  agora: number; abertaEm: number; base: number | null; real: number | null; anterior: number; esperaMs?: number
}): 'recarregar' | 'avisar' | 'nada' {
  const naJanela = agora - anterior < 30 * 60_000
  if (real === null || base === null) {
    return abertaEm < anterior + esperaMs - 5_000 && agora >= anterior + esperaMs && naJanela ? 'recarregar' : 'nada'
  }
  if (real <= base) return 'nada'
  return naJanela && real >= anterior ? 'recarregar' : 'avisar'
}
