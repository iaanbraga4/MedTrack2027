import type { Confianca } from '../../db/types'
import { ROTULO_CONFIANCA } from '../../domain/questoes'

export function BotoesConfianca({ valor, onChange, desativado }: { valor: Confianca | null; onChange: (c: Confianca) => void; desativado?: boolean }) {
  return (
    <div className="my-3">
      <p className="mb-1 text-sm font-semibold text-slate-600 dark:text-slate-300">Quanta certeza você tem?</p>
      <div className="grid grid-cols-3 gap-2">
        {([1, 2, 3] as Confianca[]).map((c) => (
          <button
            key={c}
            type="button"
            disabled={desativado}
            onClick={() => onChange(c)}
            className={`min-h-12 rounded-xl border text-sm font-semibold ${valor === c ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-700'}`}
          >
            {ROTULO_CONFIANCA[c]}
          </button>
        ))}
      </div>
    </div>
  )
}
