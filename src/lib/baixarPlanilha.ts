/**
 * Baixa um .xlsx montado pelo servidor (POST /api/indicadores/planilha, server/planilha.js) a partir da tabela
 * que a tela já tem. Mesmo formato usado pelas páginas estáticas (public/ui/planilha.js).
 */
export type TipoColuna = 'texto' | 'numero' | 'moeda' | 'data' | 'pct'
export interface AbaPlanilha {
  nome: string
  colunas: { titulo: string; tipo?: TipoColuna; largura?: number }[]
  linhas: (string | number | null)[][]
  rodape?: (string | number | null)[]
}

export async function baixarPlanilha(nome: string, abas: AbaPlanilha[]): Promise<void> {
  const r = await fetch('/api/indicadores/planilha', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome, abas }) })
  if (!r.ok) {
    const b = await r.json().catch(() => ({} as { error?: string }))
    throw new Error(b.error || `Erro ${r.status}`)
  }
  const arquivo = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '')?.[1] || `${nome}.xlsx`
  const url = URL.createObjectURL(await r.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = arquivo
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
