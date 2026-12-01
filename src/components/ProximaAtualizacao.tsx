import { useEffect, useRef, useState } from 'react'
import {
  decidirRecarga, formatarContagem, horaBrasilia, horaOuDataBrasilia, proximaAtualizacao, ultimaSincronizacao,
  type StatusSync,
} from '../lib/proximaAtualizacao'

/** A atualização da base leva cerca de 1 minuto depois do horário: até lá a faixa mostra "Atualizando a base…". */
const ATUALIZANDO_POR_MS = 150_000
/** De quanto em quanto tempo pergunta ao servidor a hora da última atualização (consulta leve). */
const CONSULTA_MS = 60_000

function digitando(): boolean {
  const ativo = (d: Document | null | undefined) => {
    const el = d?.activeElement as HTMLElement | null | undefined
    return !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)
  }
  if (ativo(document)) return true
  // As telas de Indicadores ficam em iframe do mesmo endereço: dá para ver se tem alguém escrevendo lá dentro.
  return Array.from(document.querySelectorAll('iframe')).some((f) => {
    try { return ativo(f.contentDocument) } catch { return false }
  })
}

async function lerUltimaSincronizacao(): Promise<number | null> {
  try {
    const res = await fetch('/api/sync/groner/status', { cache: 'no-store' })
    if (!res.ok) return null
    return ultimaSincronizacao((await res.json()) as StatusSync)
  } catch {
    return null
  }
}

/**
 * Faixa da atualização da base: hora REAL da última atualização (lida do servidor) e quanto falta para a próxima
 * automática. Quando a atualização de um horário agendado termina, a página recarrega sozinha (espera se alguém estiver
 * preenchendo um campo). Dados novos fora desses horários (atualização manual) aparecem como botão para recarregar.
 */
export function ProximaAtualizacao() {
  const [agora, setAgora] = useState(() => Date.now())
  const abertaEm = useRef(Date.now())
  const [base, setBase] = useState<number | null>(null)
  const [real, setReal] = useState<number | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    let vivo = true
    const consultar = async () => {
      const t = await lerUltimaSincronizacao()
      if (!vivo || t === null) return
      setReal(t)
      setBase((b) => b ?? t)
    }
    consultar()
    const id = window.setInterval(consultar, CONSULTA_MS)
    const aoVoltar = () => { if (document.visibilityState === 'visible') consultar() }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => { vivo = false; window.clearInterval(id); document.removeEventListener('visibilitychange', aoVoltar) }
  }, [])

  const { proxima, anterior } = proximaAtualizacao(agora)
  const decisao = decidirRecarga({ agora, abertaEm: abertaEm.current, base, real, anterior, esperaMs: ATUALIZANDO_POR_MS })
  const atualizando = agora - anterior < ATUALIZANDO_POR_MS && (real === null || real < anterior)
  const ultima = real ?? anterior

  useEffect(() => {
    if (decisao === 'recarregar' && !digitando()) window.location.reload()
  }, [decisao, agora])

  return (
    <div
      className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-1 text-xs text-[var(--text-secondary)]"
      title={`Última atualização da base: ${horaOuDataBrasilia(ultima, agora)}. Automáticas às 06:00, 09:00, 12:00, 15:00 e 19:00 (Brasília); a tela recarrega sozinha. Próxima: ${horaBrasilia(proxima)}.`}
    >
      <span aria-hidden="true">⏱</span>
      {atualizando ? (
        <span className="font-semibold text-[var(--text-primary)]" role="status">Atualizando a base…</span>
      ) : (
        <span>
          <span className="hidden sm:inline">Atualizado às <b className="text-[var(--text-primary)]">{horaOuDataBrasilia(ultima, agora)}</b> · próxima às {horaBrasilia(proxima)} em </span>
          <span className="sm:hidden">✓ {horaOuDataBrasilia(ultima, agora)} · próx. {horaBrasilia(proxima)} · </span>
          <b className="tabular-nums text-[var(--text-primary)]">{formatarContagem(proxima - agora)}</b>
        </span>
      )}
      {decisao === 'avisar' && (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="ml-1 rounded-md bg-icf-green px-2 py-0.5 font-semibold text-[#0b2233] hover:brightness-110"
          role="status"
        >
          Dados novos · recarregar
        </button>
      )}
    </div>
  )
}
