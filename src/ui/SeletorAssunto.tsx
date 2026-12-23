import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { Rotulo, Selecao } from './componentes'
import { useCatalogo } from './catalogo'

interface Props {
  disciplinaId: string | null
  assuntoId: string | null
  onChange: (v: { disciplinaId: string | null; assuntoId: string | null }) => void
  permitirTodas?: boolean
}

export function SeletorAssunto({ disciplinaId, assuntoId, onChange, permitirTodas }: Props) {
  const { disciplinas, arvore } = useCatalogo()
  const opcoes = disciplinaId ? arvore(disciplinaId) : []
  return (
    <div className="grid gap-x-3 sm:grid-cols-2">
      <Rotulo texto="Disciplina">
        <Selecao value={disciplinaId ?? ''} onChange={(e) => onChange({ disciplinaId: e.target.value || null, assuntoId: null })}>
          <option value="">{permitirTodas ? 'Todas' : 'Escolha…'}</option>
          {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </Selecao>
      </Rotulo>
      <Rotulo texto="Assunto">
        <Selecao value={assuntoId ?? ''} disabled={!disciplinaId} onChange={(e) => onChange({ disciplinaId, assuntoId: e.target.value || null })}>
          <option value="">{permitirTodas ? 'Todos' : 'Sem assunto'}</option>
          {opcoes.map(({ assunto, nivel }) => (
            <option key={assunto.id} value={assunto.id}>{nivel ? '\u00a0\u00a0\u00a0↳ ' : ''}{assunto.nome}</option>
          ))}
        </Selecao>
      </Rotulo>
    </div>
  )
}

export function SeletorVestibulares({ valor, onChange }: { valor: string[]; onChange: (v: string[]) => void }) {
  const vestibulares = useLiveQuery(() => db.vestibulares.toArray(), []) ?? []
  const lista = vestibulares.filter((v) => v.excluidoEm == null)
  return (
    <div className="mb-3">
      <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">Vestibulares</span>
      <div className="flex flex-wrap gap-2">
        {lista.map((v) => {
          const on = valor.includes(v.id)
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onChange(on ? valor.filter((x) => x !== v.id) : [...valor, v.id])}
              className={`min-h-10 rounded-full border px-3 text-sm font-semibold ${on ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {v.nome}
            </button>
          )
        })}
      </div>
    </div>
  )
}
