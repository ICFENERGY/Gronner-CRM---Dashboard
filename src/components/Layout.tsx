import type { ReactNode } from 'react'
import { IcfLogo } from './IcfLogo'
import { ThemeToggle } from './ThemeToggle'

/** href: em vez de abrir uma aba do painel, o botão abre esse site numa nova guia. */
export interface AbaItem { k: string; rotulo: string; badge?: number; href?: string }

/**
 * Moldura do painel: faixa azul-marinho da marca (fixa no topo) com a logo,
 * as abas por área em pílula e o botão de tema.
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
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
      {/* Dentro da faixa o texto é sempre claro: a logo e os botões leem --text-primary. */}
      <header className="sticky top-0 z-30 bg-[var(--header-bg)] shadow-md [--text-primary:#ffffff] [--text-secondary:#c9d6e2] [--border:rgba(255,255,255,0.18)] [--surface-hover:rgba(255,255,255,0.1)]">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 md:px-8">
          <div className="flex items-center gap-3">
            <IcfLogo height={34} />
            <h1 className="sr-only">ICF Energy</h1>
          </div>

          <nav aria-label="Áreas do painel" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:order-none sm:w-auto sm:flex-1 [&::-webkit-scrollbar]:hidden">
            {abas.map((a) => {
              const ativa = a.k === aba
              if (a.href) {
                return (
                  <a
                    key={a.k}
                    href={a.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abre o site numa nova guia"
                    className="relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    {a.rotulo}
                    <span aria-hidden="true">↗</span>
                    <span className="sr-only">(abre em nova guia)</span>
                  </a>
                )
              }
              return (
                <button
                  key={a.k}
                  type="button"
                  aria-current={ativa ? 'page' : undefined}
                  onClick={() => onAba(a.k)}
                  className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${ativa ? 'bg-icf-green text-[#0b2233]' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
                >
                  {a.rotulo}
                  {!!a.badge && (
                    <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white" title={`${a.badge} atrasadas`}>◆ {a.badge}</span>
                  )}
                </button>
              )
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] px-4 pb-10 pt-5 md:px-8">{children}</main>
    </div>
  )
}
