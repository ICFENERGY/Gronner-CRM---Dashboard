import { useEffect, useId, useRef, useState } from 'react'

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Filtro em caixa de seleção (o mesmo modelo do Funil de Vendas Solar): marca uma ou mais opções.
 * Nada marcado = todos. Com mais de 8 opções aparece a busca.
 */
export function CaixaSelecao({ rotulo, valores, onMudar, itens }: {
  rotulo: string
  valores: string[]
  onMudar: (v: string[]) => void
  itens: string[]
}) {
  const [aberta, setAberta] = useState(false)
  const [busca, setBusca] = useState('')
  const raiz = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!aberta) return
    const fora = (e: MouseEvent) => { if (raiz.current && !raiz.current.contains(e.target as Node)) setAberta(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberta(false) }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc) }
  }, [aberta])

  const marcados = new Set(valores)
  const texto = !valores.length ? `${rotulo}: Todos` : valores.length === 1 ? `${rotulo}: ${valores[0]}` : `${rotulo}: ${valores.length} selecionados`
  const visiveis = busca ? itens.filter((i) => sem(i).includes(sem(busca))) : itens
  const alternar = (v: string) => onMudar(marcados.has(v) ? valores.filter((x) => x !== v) : [...valores, v])

  return (
    <div ref={raiz} className="relative min-w-0">
      <button type="button" aria-haspopup="true" aria-expanded={aberta} aria-controls={id} onClick={() => { setAberta((a) => !a); setBusca('') }}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-[9px] border bg-[var(--input-bg)] px-2.5 text-left text-sm text-[var(--text-primary)] focus:border-icf-green focus:outline-none ${valores.length ? 'border-icf-green' : 'border-[var(--border-strong)]'}`}>
        <span className="truncate">{texto}</span>
        <span aria-hidden="true" className="text-[var(--text-muted)]">▾</span>
      </button>
      {aberta && (
        <div id={id} role="group" aria-label={rotulo}
          className="absolute left-0 top-[calc(100%+4px)] z-30 w-max min-w-full max-w-[22rem] rounded-lg border border-[var(--border-strong)] bg-[var(--surface-solid)] p-2 shadow-lg">
          {itens.length > 8 && (
            <input autoFocus value={busca} onChange={(e) => setBusca(e.target.value)} type="search" placeholder="Procurar…" aria-label={`Procurar em ${rotulo}`}
              className="mb-1.5 h-8 w-full rounded-md border border-[var(--border-strong)] bg-[var(--input-bg)] px-2 text-[13px] text-[var(--text-primary)] focus:border-icf-green focus:outline-none" />
          )}
          <div className="flex max-h-72 flex-col overflow-auto">
            {!busca && (
              <label className="mb-1 flex cursor-pointer items-center gap-2 border-b border-[var(--border)] px-1.5 pb-1.5 pt-1 text-[13px] font-bold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]">
                <input type="checkbox" checked={!valores.length} onChange={() => onMudar([])} className="h-[15px] w-[15px] accent-icf-green" /> Todos
              </label>
            )}
            {visiveis.map((i) => (
              <label key={i} className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded px-1.5 py-1 text-[13px] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]">
                <input type="checkbox" checked={marcados.has(i)} onChange={() => alternar(i)} className="h-[15px] w-[15px] accent-icf-green" /> {i}
              </label>
            ))}
            {!visiveis.length && <p className="px-1.5 py-1 text-xs text-[var(--text-muted)]">Nada encontrado.</p>}
          </div>
        </div>
      )}
    </div>
  )
}
