import { useEffect, useRef, useState } from 'react'

/**
 * Mostra uma página estática do painel dentro de um iframe: /indicadores (Visão Geral, Vendas e Engenharia) e /pieta (aba Pieta).
 * A página avisa a própria altura por postMessage, então só a página do painel rola.
 * Modo foco: a página pede { tipo: 'foco', ativo: true } quando um quadro é expandido; o iframe passa a ocupar a tela
 * visível (fixo, por cima do topo) até ela mandar ativo: false. A rolagem do painel volta ao mesmo ponto.
 */
export type GrupoFrame = 'geral' | 'vendas' | 'comercial' | 'funil04' | 'mapa' | 'engenharia' | 'propostas' | 'pieta'

const PAGINAS: Record<GrupoFrame, { titulo: string; url: string; hash: string }> = {
  geral: { titulo: 'Indicadores: visão geral', url: '/indicadores/index.html?embed=1&grupo=geral', hash: '#dash' },
  vendas: { titulo: 'Indicadores de vendas', url: '/indicadores/index.html?embed=1&grupo=vendas', hash: '#sales' },
  // Funil de Vendas Solar (04), no layout da página "Funil de Vendas" do Power BI.
  // Operação Comercial: cadência Prospecção → Qualificação → Proposta → Fechamento → Expansão.
  comercial: { titulo: 'Operação Comercial', url: '/comercial/index.html?embed=1', hash: '' },
  funil04: { titulo: 'Funil de Vendas Solar', url: '/funil04/index.html?embed=1', hash: '' },
  // Mapa Regional: planilha "mapa REGIONAL" (experts e licenciados), sem dados pessoais.
  mapa: { titulo: 'Mapa Regional', url: '/mapa/index.html?embed=1', hash: '' },
  engenharia: { titulo: 'Engenharia: gestão diária', url: '/indicadores/index.html?embed=1&grupo=engenharia', hash: '#gestao' },
  // Controle de propostas por engenheiro e por dia (relatório de propostas do Groner).
  propostas: { titulo: 'Engenharia: propostas', url: '/propostas/index.html?embed=1', hash: '' },
  // Espelho do ICF Custo (custo das licenças de TI e IA).
  pieta: { titulo: 'Pieta: SLA de atendimento', url: '/pieta/index.html?embed=1', hash: '' },
}

export function IndicadoresFrame({ grupo, theme }: { grupo: GrupoFrame; theme: 'light' | 'dark' }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [altura, setAltura] = useState<number | null>(null)
  const [foco, setFoco] = useState(false)
  const rolagem = useRef(0)
  // O tema inicial vai na URL; mudanças depois vão por postMessage, sem recarregar.
  const temaInicial = useRef(theme)
  const pagina = PAGINAS[grupo]

  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== ref.current?.contentWindow) return
      if (e.data?.tipo === 'indicadores-altura' && typeof e.data.altura === 'number') setAltura(e.data.altura)
      if (e.data?.tipo === 'foco') {
        if (e.data.ativo) { rolagem.current = window.scrollY; setFoco(true) }
        else setFoco(false)
      }
    }
    window.addEventListener('message', ouvir)
    return () => window.removeEventListener('message', ouvir)
  }, [])

  useEffect(() => {
    ref.current?.contentWindow?.postMessage({ tipo: 'tema', tema: theme }, window.location.origin)
  }, [theme])

  // Ao sair do modo foco, volta para o ponto em que o painel estava (depois de o iframe voltar ao lugar).
  const primeiraVez = useRef(true)
  useEffect(() => {
    if (primeiraVez.current) { primeiraVez.current = false; return }
    if (foco) return
    // O navegador pode ajustar a rolagem enquanto o iframe volta ao tamanho normal: reforça por alguns instantes.
    const alvo = rolagem.current
    const voltar = () => { if (Math.abs(window.scrollY - alvo) > 2) window.scrollTo(0, alvo) }
    const ids = [0, 60, 160, 320, 600].map((ms) => window.setTimeout(voltar, ms))
    return () => ids.forEach((t) => window.clearTimeout(t))
  }, [foco])

  const alturaNormal = altura ?? 'calc(100vh - 8rem)'
  return (
    // No modo foco o iframe sai do fluxo; o espaço dele fica guardado para a página não pular.
    <div style={foco ? { height: alturaNormal, minHeight: 'calc(100vh - 8rem)' } : undefined}>
      <iframe
        ref={ref}
        title={pagina.titulo}
        src={`${pagina.url}&tema=${temaInicial.current}${pagina.hash}`}
        scrolling="no"
        onLoad={() => ref.current?.contentWindow?.postMessage({ tipo: 'tema', tema: theme }, window.location.origin)}
        className="block w-full border-0"
        style={foco
          ? { position: 'fixed', inset: 0, width: '100vw', height: '100dvh', zIndex: 60 }
          : { height: alturaNormal, minHeight: 'calc(100vh - 8rem)' }}
      />
    </div>
  )
}
