import type { OrigemQuestao } from '../db/types'
import { Entrada, Rotulo } from './componentes'

export function OrigemCampos({ valor, onChange }: { valor: OrigemQuestao; onChange: (o: OrigemQuestao) => void }) {
  const o = valor
  const set = (p: Partial<OrigemQuestao>) => onChange({ ...o, ...p })
  return (
    <fieldset className="mb-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
      <legend className="px-1 text-sm font-semibold">Origem da questão (obrigatória)</legend>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {(['oficial', 'autoral'] as const).map((t) => (
          <button key={t} type="button" onClick={() => set({ tipo: t })}
            className={`min-h-11 rounded-xl border font-semibold ${o.tipo === t ? (t === 'autoral' ? 'border-amber-500 bg-amber-400 text-black' : 'border-teal-600 bg-teal-600 text-white') : 'border-slate-300 dark:border-slate-700'}`}>
            {t === 'oficial' ? 'Prova oficial' : 'AUTORAL'}
          </button>
        ))}
      </div>
      {o.tipo === 'autoral' && <p className="mb-2 text-xs text-amber-600 dark:text-amber-400">Questão criada por você, professor ou IA. Fica marcada como AUTORAL e nunca é tratada como oficial.</p>}
      <div className="grid grid-cols-2 gap-x-3">
        <Rotulo texto="Banca"><Entrada value={o.banca} onChange={(e) => set({ banca: e.target.value })} placeholder="FUVEST, VUNESP…" /></Rotulo>
        <Rotulo texto="Instituição"><Entrada value={o.instituicao} onChange={(e) => set({ instituicao: e.target.value })} placeholder="USP, UNESP…" /></Rotulo>
        <Rotulo texto="Ano"><Entrada inputMode="numeric" value={o.ano} onChange={(e) => set({ ano: e.target.value })} placeholder="2025" /></Rotulo>
        <Rotulo texto="Referência"><Entrada value={o.referencia} onChange={(e) => set({ referencia: e.target.value })} placeholder="1ª fase, Q37" /></Rotulo>
      </div>
    </fieldset>
  )
}
