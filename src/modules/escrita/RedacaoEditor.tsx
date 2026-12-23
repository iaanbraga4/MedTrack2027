import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import { novoId } from '../../db/base'
import type { BancaRedacao, CriterioRedacao, Redacao } from '../../db/types'
import { GRADES, gradeDaBanca, notaTotal, PROBLEMAS_REDACAO, salvarRedacao, validarRedacao, type DadosRedacao } from '../../domain/escrita'
import { chaveDia } from '../../domain/tempo'
import { AreaTexto, Botao, Cartao, Entrada, Pagina, Rotulo, Selecao } from '../../ui/componentes'
import { Chips } from './Chips'

const BANCAS: BancaRedacao[] = ['ENEM', 'FUVEST', 'VUNESP', 'UERJ', 'OUTRA']

function vazia(): DadosRedacao {
  return {
    tema: '', banca: 'ENEM', bancaNome: '', data: chaveDia(Date.now() + 4 * 3_600_000), criterios: GRADES.ENEM.criterios, notas: {},
    zerada: false, motivoZero: '', problemas: [], comentario: '', corrigidaPor: 'professor', texto: '',
  }
}

function valores(k: CriterioRedacao): number[] | null {
  const n = Math.round((k.max - k.min) / k.passo) + 1
  if (n > 11) return null
  return Array.from({ length: n }, (_, i) => +(k.min + i * k.passo).toFixed(2))
}

function CampoNota({ k, valor, onChange }: { k: CriterioRedacao; valor: number | undefined; onChange: (n: number | undefined) => void }) {
  const opcoes = valores(k)
  return (
    <div className="mb-3">
      <p className="text-sm font-semibold">{k.nome}{k.peso !== 1 ? ` (peso ${k.peso})` : ''}</p>
      {k.descricao && <p className="mb-1 text-xs text-slate-500">{k.descricao}</p>}
      {opcoes ? (
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={k.nome}>
          {opcoes.map((o) => (
            <button key={o} type="button" role="radio" aria-checked={valor === o} onClick={() => onChange(o)}
              className={`min-h-11 min-w-11 rounded-lg px-2 text-sm font-semibold tabular-nums ${valor === o ? 'bg-teal-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>
              {String(o).replace('.', ',')}
            </button>
          ))}
        </div>
      ) : (
        <Entrada type="number" inputMode="decimal" min={k.min} max={k.max} step={k.passo} aria-label={k.nome}
          value={valor ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} placeholder={`${k.min} a ${k.max}`} />
      )}
    </div>
  )
}

function EditorCriterios({ criterios, onChange }: { criterios: CriterioRedacao[]; onChange: (c: CriterioRedacao[]) => void }) {
  const set = (i: number, p: Partial<CriterioRedacao>) => onChange(criterios.map((c, j) => (j === i ? { ...c, ...p } : c)))
  return (
    <Cartao className="mb-3">
      <p className="mb-2 font-semibold">Critérios desta banca</p>
      {criterios.map((c, i) => (
        <div key={c.id} className="mb-3 rounded-xl border border-slate-200 p-2 dark:border-slate-800">
          <div className="mb-2 flex gap-2">
            <Entrada aria-label={`Nome do critério ${i + 1}`} value={c.nome} onChange={(e) => set(i, { nome: e.target.value })} placeholder="Nome do critério" />
            <button type="button" aria-label={`Tirar critério ${i + 1}`} className="h-11 w-11 shrink-0 text-xl text-slate-400" onClick={() => onChange(criterios.filter((_, j) => j !== i))}>×</button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <label>Mínimo<Entrada type="number" inputMode="decimal" value={c.min} onChange={(e) => set(i, { min: Number(e.target.value) })} /></label>
            <label>Máximo<Entrada type="number" inputMode="decimal" value={c.max} onChange={(e) => set(i, { max: Number(e.target.value) })} /></label>
            <label>Peso<Entrada type="number" inputMode="decimal" value={c.peso} onChange={(e) => set(i, { peso: Number(e.target.value) })} /></label>
          </div>
        </div>
      ))}
      <Botao variante="fantasma" onClick={() => onChange([...criterios, { id: novoId(), nome: '', descricao: '', min: 0, max: 10, passo: 0.5, peso: 1 }])}>+ critério</Botao>
    </Cartao>
  )
}

export function RedacaoEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const existente = useLiveQuery(() => (id ? db.redacoes.get(id) : undefined), [id])
  const ultimaOutra = useLiveQuery(async () => (await db.redacoes.where('banca').equals('OUTRA').toArray()).sort((a, b) => b.data.localeCompare(a.data))[0], [])
  const [d, setD] = useState<DadosRedacao>(vazia)
  const [problema, setProblema] = useState('')
  const [verTexto, setVerTexto] = useState(false)

  useEffect(() => {
    if (existente) {
      const { id: _i, criadoEm: _c, atualizadoEm: _a, excluidoEm: _e, ...dados } = existente as Redacao
      setD(dados)
      setVerTexto(!!dados.texto)
    }
  }, [existente?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  function trocarBanca(b: BancaRedacao) {
    // "Outra": reaproveita os critérios da última correção de outra banca
    const criterios = b === 'OUTRA' ? (ultimaOutra?.criterios ?? []) : gradeDaBanca(b)
    setD({ ...d, banca: b, criterios, bancaNome: b === 'OUTRA' ? (ultimaOutra?.bancaNome ?? '') : '', notas: {} })
  }

  async function salvar() {
    const p = validarRedacao(d)
    setProblema(p ?? '')
    if (p) return
    await salvarRedacao(db, { ...d, tema: d.tema.trim() }, id)
    nav('/questoes?aba=redacao')
  }

  if (id && existente === undefined) return <Pagina titulo="Redação">Carregando…</Pagina>
  if (id && (!existente || existente.excluidoEm)) return <Pagina titulo="Redação">Redação não encontrada. <Link to="/questoes?aba=redacao" className="text-teal-600">Voltar</Link></Pagina>
  const t = notaTotal(d)
  const grade = d.banca === 'OUTRA' ? null : GRADES[d.banca]

  return (
    <Pagina titulo={id ? 'Editar redação' : 'Nova redação'}>
      <Rotulo texto="Tema"><Entrada value={d.tema} onChange={(e) => setD({ ...d, tema: e.target.value })} placeholder="ex.: Desafios para a valorização da herança africana no Brasil" /></Rotulo>
      <div className="mb-3">
        <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">Banca</span>
        <div className="grid grid-cols-5 gap-1">
          {BANCAS.map((b) => (
            <button key={b} type="button" aria-pressed={d.banca === b} onClick={() => trocarBanca(b)} disabled={!!id && b !== d.banca}
              className={`min-h-11 rounded-lg text-sm font-semibold disabled:opacity-40 ${d.banca === b ? 'bg-teal-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>
              {b === 'OUTRA' ? 'Outra' : b}
            </button>
          ))}
        </div>
      </div>
      {d.banca === 'OUTRA' && (
        <>
          <Rotulo texto="Nome da banca"><Entrada value={d.bancaNome} onChange={(e) => setD({ ...d, bancaNome: e.target.value })} placeholder="ex.: UNICAMP, Santa Casa, cursinho" /></Rotulo>
          <EditorCriterios criterios={d.criterios} onChange={(criterios) => setD({ ...d, criterios })} />
        </>
      )}
      {grade && <p className="mb-3 rounded-xl bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{grade.fonte}</p>}
      <div className="grid grid-cols-2 gap-x-3">
        <Rotulo texto="Data"><Entrada type="date" value={d.data} onChange={(e) => setD({ ...d, data: e.target.value })} /></Rotulo>
        <Rotulo texto="Quem corrigiu">
          <Selecao value={d.corrigidaPor} onChange={(e) => setD({ ...d, corrigidaPor: e.target.value as Redacao['corrigidaPor'] })}>
            <option value="professor">Professor</option><option value="plataforma">Plataforma</option><option value="IA">IA</option><option value="eu">Eu mesmo</option>
          </Selecao>
        </Rotulo>
      </div>

      <Cartao className="mb-3">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="font-semibold">Notas por critério</p>
          <p className="text-lg font-bold tabular-nums">{String(+t.pontos.toFixed(2)).replace('.', ',')} / {t.maximo}</p>
        </div>
        {!d.zerada && d.criterios.map((k) => (
          <CampoNota key={k.id} k={k} valor={d.notas[k.id]} onChange={(n) => { const notas = { ...d.notas }; if (n == null) delete notas[k.id]; else notas[k.id] = n; setD({ ...d, notas }) }} />
        ))}
        {grade && <p className="mb-2 text-xs text-slate-500">{grade.conta}</p>}
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-teal-600" checked={d.zerada} onChange={(e) => setD({ ...d, zerada: e.target.checked })} />
          Redação zerada
        </label>
        {d.zerada && <Entrada value={d.motivoZero} onChange={(e) => setD({ ...d, motivoZero: e.target.value })} placeholder="Motivo (ex.: fuga ao tema)" />}
      </Cartao>

      <Chips rotulo="Problemas apontados" opcoes={PROBLEMAS_REDACAO} valor={d.problemas} onChange={(problemas) => setD({ ...d, problemas })} />
      <Rotulo texto="Comentários da correção"><AreaTexto rows={3} value={d.comentario} onChange={(e) => setD({ ...d, comentario: e.target.value })} /></Rotulo>
      {verTexto ? (
        <Rotulo texto="Texto da redação (opcional)"><AreaTexto rows={10} value={d.texto} onChange={(e) => setD({ ...d, texto: e.target.value })} /></Rotulo>
      ) : (
        <Botao variante="fantasma" className="mb-3" onClick={() => setVerTexto(true)}>+ guardar o texto da redação</Botao>
      )}

      {problema && <p className="mb-3 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{problema}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Botao onClick={salvar}>Salvar</Botao>
        {id && (
          <Botao variante="perigo" onClick={async () => { if (window.confirm('Excluir esta redação?')) { await db.redacoes.update(id, { excluidoEm: Date.now(), atualizadoEm: Date.now() }); nav('/questoes?aba=redacao') } }}>
            Excluir
          </Botao>
        )}
      </div>
    </Pagina>
  )
}
