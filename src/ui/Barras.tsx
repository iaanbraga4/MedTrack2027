/** Barras horizontais simples: rótulo, barra proporcional e valor em texto (nunca só cor). */
export interface LinhaBarra {
  chave: string
  rotulo: string
  /** 0 a 1 */
  fracao: number
  valor: string
  detalhe?: string
  cor?: string
}

export function Barras({ linhas, vazio }: { linhas: LinhaBarra[]; vazio?: string }) {
  if (!linhas.length) return <p className="text-sm text-slate-500">{vazio ?? 'Sem dados ainda.'}</p>
  return (
    <ul className="space-y-3">
      {linhas.map((l) => (
        <li key={l.chave}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="flex items-center gap-2 font-medium">
              {l.cor && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: l.cor }} />}
              {l.rotulo}
            </span>
            <span className="whitespace-nowrap tabular-nums"><strong>{l.valor}</strong>{l.detalhe && <span className="text-slate-500"> · {l.detalhe}</span>}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800" role="presentation">
            <div className="h-2.5 rounded-full bg-teal-600 dark:bg-teal-400" style={{ width: `${Math.max(2, Math.round(l.fracao * 100))}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function pct(x: number) {
  return `${Math.round(x * 100)}%`
}

export function horas(ms: number) {
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} h ${m} min` : `${h} h`
}
