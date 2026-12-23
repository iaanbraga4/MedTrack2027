import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'

type Variante = 'primario' | 'secundario' | 'perigo' | 'fantasma'
const estilos: Record<Variante, string> = {
  primario: 'bg-teal-600 text-white hover:bg-teal-500 active:bg-teal-700',
  secundario: 'bg-slate-200 text-slate-900 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
  perigo: 'bg-red-600 text-white hover:bg-red-500',
  fantasma: 'bg-transparent text-teal-700 hover:bg-slate-200 dark:text-teal-300 dark:hover:bg-slate-800',
}
const baseBotao = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition disabled:opacity-40'

export function Botao({ variante = 'primario', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return <button type="button" className={`${baseBotao} ${estilos[variante]} ${className}`} {...p} />
}

export function BotaoLink({ to, variante = 'primario', className = '', children }: { to: string; variante?: Variante; className?: string; children: ReactNode }) {
  return <Link to={to} className={`${baseBotao} ${estilos[variante]} ${className}`}>{children}</Link>
}

export function Pagina({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <main className="pb-nav mx-auto max-w-2xl px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <header className="mb-4 flex min-h-12 items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{titulo}</h1>
        {acao}
      </header>
      {children}
    </main>
  )
}

export function Cartao({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</section>
}

const campoBase = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base dark:border-slate-700 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-teal-500'

export function Rotulo({ texto, children, dica }: { texto: string; children: ReactNode; dica?: string }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">{texto}</span>
      {children}
      {dica && <span className="mt-1 block text-xs text-slate-500">{dica}</span>}
    </label>
  )
}

export function Entrada(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${campoBase} ${p.className ?? ''}`} />
}
export function AreaTexto(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={4} {...p} className={`${campoBase} font-mono text-[0.95rem] ${p.className ?? ''}`} />
}
export function Selecao(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${campoBase} ${p.className ?? ''}`} />
}

export function Etiqueta({ children, cor, forte }: { children: ReactNode; cor?: string; forte?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${forte ? 'bg-amber-400 text-black' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
    >
      {cor && <span className="h-2 w-2 rounded-full" style={{ background: cor }} />}
      {children}
    </span>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-500 dark:border-slate-700">{children}</p>
}
