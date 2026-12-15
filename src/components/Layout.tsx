import { useEffect, useState, type ReactNode } from 'react'
import { IcfLogo } from './IcfLogo'
import { ThemeToggle } from './ThemeToggle'

/** href: em vez de abrir uma aba do painel, o botão abre esse site numa nova guia. */
export interface AbaItem { k: string; rotulo: string; badge?: number; href?: string }

// Ícones de traço (desenho do Feather, licença MIT) para cada área do painel.
const ICONES: Record<string, ReactNode> = {
  geral: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></>,
  vendas: <><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
  comercial: <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18" /><polyline points="17 6 23 6 23 12" /></>,
  funil04: <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />,
  mapa: <><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></>,
  usinas: <><circle cx="12" cy="12" r="4" /><line x1="12" y1="2" x2="12" y2="4" /><line x1="12" y1="20" x2="12" y2="22" /><line x1="4.93" y1="4.93" x2="6.34" y2="6.34" /><line x1="17.66" y1="17.66" x2="19.07" y2="19.07" /><line x1="2" y1="12" x2="4" y2="12" /><line x1="20" y1="12" x2="22" y2="12" /><line x1="4.93" y1="19.07" x2="6.34" y2="17.66" /><line x1="17.66" y1="6.34" x2="19.07" y2="4.93" /></>,
  engenharia: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />,
  propostas: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></>,
  pieta: <><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><rect x="8" y="2" width="8" height="4" rx="1" ry="1" /><polyline points="9 14 11 16 15 12" /></>,
  custos: <><rect x="1" y="4" width="22" height="16" rx="2" ry="2" /><line x1="1" y1="10" x2="23" y2="10" /></>,
}
function Icone({ k, className = 'h-5 w-5' }: { k: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      {ICONES[k] ?? <circle cx="12" cy="12" r="4" />}
    </svg>
  )
}

const CHAVE_RECOLHIDO = 'painel-menu-recolhido'
const lerRecolhido = () => { try { return window.localStorage.getItem(CHAVE_RECOLHIDO) === '1' } catch { return false } }

/**
 * Moldura do painel, no modelo do Power BI: menu lateral azul-marinho com as áreas (ícone + nome).
 * No computador o menu recolhe para só os ícones (botão « / »; a escolha fica guardada no navegador).
 * No celular, uma faixa no topo com o botão ☰ abre o menu por cima da página.
 */
export function Layout({
  abas,
  aba,
  onAba,
  theme,
  onToggleTheme,
  children,
}: {
  abas: AbaItem[]
  aba: string
  onAba: (k: string) => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  children: ReactNode
}) {
  const [recolhido, setRecolhido] = useState(lerRecolhido)
  const [gaveta, setGaveta] = useState(false) // menu aberto no celular

  useEffect(() => { try { window.localStorage.setItem(CHAVE_RECOLHIDO, recolhido ? '1' : '0') } catch { /* sem armazenamento */ } }, [recolhido])
  useEffect(() => {
    if (!gaveta) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setGaveta(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [gaveta])

  const escolher = (k: string) => { onAba(k); setGaveta(false) }
  // No celular o menu sempre aparece completo (com os nomes).
  const soIcones = recolhido && !gaveta
  const itemBase = 'group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors'

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
      {/* Celular: faixa do topo com o botão do menu. Dentro da faixa e do menu o texto é sempre claro. */}
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-[var(--header-bg)] px-4 py-2.5 shadow-md md:hidden [--text-primary:#ffffff] [--text-secondary:#c9d6e2] [--border:rgba(255,255,255,0.18)] [--surface-hover:rgba(255,255,255,0.1)]">
        <button type="button" onClick={() => setGaveta(true)} aria-label="Abrir o menu" aria-expanded={gaveta} aria-controls="menu-lateral"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-white hover:bg-white/10">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
        </button>
        <IcfLogo height={30} />
        <span className="min-w-0 truncate text-sm font-semibold text-white/85">{abas.find((a) => a.k === aba)?.rotulo}</span>
        <div className="ml-auto"><ThemeToggle theme={theme} onToggle={onToggleTheme} /></div>
      </header>

      {gaveta && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setGaveta(false)} aria-hidden="true" />}

      <aside
        id="menu-lateral"
        aria-label="Menu do painel"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[var(--header-bg)] text-white shadow-xl transition-[width,transform] duration-200 md:translate-x-0 ${gaveta ? 'translate-x-0' : '-translate-x-full'} ${recolhido ? 'md:w-[68px]' : 'md:w-60'} [--text-primary:#ffffff] [--text-secondary:#c9d6e2] [--border:rgba(255,255,255,0.18)] [--surface-hover:rgba(255,255,255,0.1)]`}
      >
        <div className={`flex items-center gap-2 border-b border-white/10 py-3 ${soIcones ? 'flex-col px-2' : 'px-4'}`}>
          {soIcones ? <img src="/icf-icone.svg" alt="ICF Energy" className="h-9 w-9" /> : <IcfLogo height={34} />}
          <h1 className="sr-only">ICF Energy</h1>
          {/* Computador: recolhe/expande. Celular: fecha a gaveta. */}
          <button type="button" onClick={() => setRecolhido((r) => !r)} aria-label={recolhido ? 'Expandir o menu' : 'Recolher o menu'} title={recolhido ? 'Expandir o menu' : 'Recolher o menu'}
            className={`hidden h-8 w-8 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white md:flex ${soIcones ? '' : 'ml-auto'}`}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {recolhido ? <><polyline points="13 17 18 12 13 7" /><polyline points="6 17 11 12 6 7" /></> : <><polyline points="11 17 6 12 11 7" /><polyline points="18 17 13 12 18 7" /></>}
            </svg>
          </button>
          <button type="button" onClick={() => setGaveta(false)} aria-label="Fechar o menu"
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white md:hidden">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
          </button>
        </div>

        <nav aria-label="Áreas do painel" className="flex flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden p-2 [scrollbar-width:thin]">
          {abas.map((a) => {
            const ativa = a.k === aba
            const dica = soIcones ? (a.href ? `${a.rotulo} (abre em nova guia)` : a.rotulo) : undefined
            const conteudo = (
              <>
                <Icone k={a.k} />
                <span className={soIcones ? 'sr-only' : 'min-w-0 flex-1 truncate text-left'}>{a.rotulo}</span>
                {a.href && !soIcones && <span aria-hidden="true" className="text-white/60">↗</span>}
                {a.href && <span className="sr-only">(abre em nova guia)</span>}
                {!!a.badge && (
                  <span className={`rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white ${soIcones ? 'absolute right-1 top-1' : ''}`} title={`${a.badge} atrasadas`}>◆ {a.badge}</span>
                )}
              </>
            )
            const classe = `${itemBase} ${soIcones ? 'justify-center px-0' : ''} ${ativa ? 'bg-icf-green text-[#0b2233]' : 'text-white/75 hover:bg-white/10 hover:text-white'}`
            return a.href ? (
              <a key={a.k} href={a.href} target="_blank" rel="noopener noreferrer" title={dica ?? 'Abre o site numa nova guia'} className={classe}>{conteudo}</a>
            ) : (
              <button key={a.k} type="button" aria-current={ativa ? 'page' : undefined} onClick={() => escolher(a.k)} title={dica} className={classe}>{conteudo}</button>
            )
          })}
        </nav>

        <div className={`hidden border-t border-white/10 p-3 md:flex ${soIcones ? 'justify-center' : 'items-center gap-2'}`}>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          {!soIcones && <span className="text-xs text-white/60">{theme === 'light' ? 'Tema claro' : 'Tema escuro'}</span>}
        </div>
      </aside>

      <main className={`px-4 pb-10 pt-5 transition-[padding] duration-200 md:pr-8 ${recolhido ? 'md:pl-[100px]' : 'md:pl-[272px]'}`}>
        <div className="mx-auto max-w-[1600px]">{children}</div>
      </main>
    </div>
  )
}
