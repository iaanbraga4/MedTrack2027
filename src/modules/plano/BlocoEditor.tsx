import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import { novaBase } from '../../db/base'
import { ATIVIDADES, type Atividade, type BlocoCronograma } from '../../db/types'
import { DIAS_SEMANA, sobrepostos, validarBloco } from '../../domain/plano'
import { Botao, Entrada, Pagina, Rotulo, Selecao } from '../../ui/componentes'
import { SeletorAssunto } from '../../ui/SeletorAssunto'

export function BlocoEditor() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const existente = useLiveQuery(() => (id ? db.blocos.get(id) : undefined), [id])
  const todos = useLiveQuery(() => db.blocos.toArray(), []) ?? []
  const [dias, setDias] = useState<number[]>([Number(sp.get('dia') ?? 0)])
  const [inicio, setInicio] = useState('08:00')
  const [fim, setFim] = useState('09:00')
  const [alvo, setAlvo] = useState<{ disciplinaId: string | null; assuntoId: string | null }>({ disciplinaId: null, assuntoId: null })
  const [atividade, setAtividade] = useState<Atividade>('teoria')
  const [nota, setNota] = useState('')
  const [problema, setProblema] = useState('')

  useEffect(() => {
    if (existente) {
      setDias([existente.diaSemana]); setInicio(existente.inicio); setFim(existente.fim)
      setAlvo({ disciplinaId: existente.disciplinaId, assuntoId: existente.assuntoId })
      setAtividade(existente.atividade); setNota(existente.nota)
    }
  }, [existente?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const dados = { inicio, fim, ...alvo, atividade, nota: nota.trim() }
  const conflitos = dias.flatMap((d) => sobrepostos({ id: id ?? '', diaSemana: d, inicio, fim }, todos))

  async function salvar() {
    const p = validarBloco(dados) ?? (dias.length === 0 ? 'Escolha pelo menos um dia.' : null)
    setProblema(p ?? '')
    if (p) return
    if (id) await db.blocos.update(id, { ...dados, diaSemana: dias[0], atualizadoEm: Date.now() })
    else await db.blocos.bulkAdd(dias.map((diaSemana): BlocoCronograma => ({ ...novaBase(), ...dados, diaSemana })))
    nav(`/plano?dia=${dias[0]}`)
  }

  if (id && existente === undefined) return <Pagina titulo="Bloco">Carregando…</Pagina>
  if (id && (!existente || existente.excluidoEm)) return <Pagina titulo="Bloco">Bloco não encontrado. <Link to="/plano" className="text-teal-600">Voltar</Link></Pagina>

  return (
    <Pagina titulo={id ? 'Editar bloco' : 'Novo bloco'}>
      <div className="mb-3">
        <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">{id ? 'Dia' : 'Dias (pode marcar vários)'}</span>
        <div className="grid grid-cols-7 gap-1">
          {DIAS_SEMANA.map((nome, d) => {
            const on = dias.includes(d)
            return (
              <button key={d} type="button" aria-pressed={on} aria-label={nome}
                onClick={() => setDias(id ? [d] : on ? dias.filter((x) => x !== d) : [...dias, d].sort())}
                className={`min-h-11 rounded-lg text-sm font-semibold ${on ? 'bg-teal-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>
                {nome.slice(0, 3)}
              </button>
            )
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-3">
        <Rotulo texto="Início"><Entrada type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Rotulo>
        <Rotulo texto="Fim"><Entrada type="time" value={fim} onChange={(e) => setFim(e.target.value)} /></Rotulo>
      </div>
      <SeletorAssunto disciplinaId={alvo.disciplinaId} assuntoId={alvo.assuntoId} onChange={setAlvo} />
      <Rotulo texto="Atividade">
        <Selecao value={atividade} onChange={(e) => setAtividade(e.target.value as Atividade)}>
          {ATIVIDADES.map((a) => <option key={a} value={a}>{a}</option>)}
        </Selecao>
      </Rotulo>
      <Rotulo texto="Anotação"><Entrada value={nota} onChange={(e) => setNota(e.target.value)} placeholder="ex.: aula 3 do Assaad, lista 2" /></Rotulo>
      {conflitos.length > 0 && <p className="mb-3 text-sm text-amber-600 dark:text-amber-400">Esse horário encosta em outro bloco do mesmo dia ({conflitos.map((c) => `${DIAS_SEMANA[c.diaSemana].slice(0, 3)} ${c.inicio}–${c.fim}`).join(', ')}). Dá para salvar assim mesmo.</p>}
      {problema && <p className="mb-3 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{problema}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Botao onClick={salvar}>Salvar</Botao>
        {id && (
          <Botao variante="perigo" onClick={async () => { if (window.confirm('Excluir este bloco do cronograma?')) { await db.blocos.update(id, { excluidoEm: Date.now(), atualizadoEm: Date.now() }); nav('/plano') } }}>
            Excluir
          </Botao>
        )}
      </div>
    </Pagina>
  )
}
