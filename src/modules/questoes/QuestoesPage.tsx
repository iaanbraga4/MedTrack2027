import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import { rotuloOrigem } from '../../domain/erros'
import { filtrarQuestoes, historicoPorQuestao, ROTULO_DIFICULDADE, type FiltrosQuestao } from '../../domain/questoes'
import { resultadoSimulado } from '../../domain/simulados'
import { useCatalogo } from '../../ui/catalogo'
import { BotaoLink, Entrada, Etiqueta, Pagina, Vazio } from '../../ui/componentes'
import { resumo } from '../../ui/Markdown'
import { FiltrosForm, filtrosParaUrl } from './filtros'
import { AbaDiscursivas, AbaRedacao } from '../escrita/Abas'

function dataCurta(ms: number) {
  return new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
}

function Simulados() {
  const dados = useLiveQuery(async () => {
    const [s, q, t] = await Promise.all([db.simulados.orderBy('iniciadoEm').reverse().toArray(), db.questoes.toArray(), db.tentativas.toArray()])
    return { simulados: s.filter((x) => x.excluidoEm == null), questoes: q, tentativas: t }
  }, [])
  if (!dados) return null
  return (
    <>
      <BotaoLink to="/simulados/novo" className="mb-3 w-full">+ Novo simulado</BotaoLink>
      {dados.simulados.length === 0 && <Vazio>Nenhum simulado ainda. Monte um com as questões do banco.</Vazio>}
      <ul className="space-y-2">
        {dados.simulados.map((s) => {
          const r = s.finalizadoEm ? resultadoSimulado(s, dados.questoes, dados.tentativas) : null
          return (
            <li key={s.id}>
              <Link to={`/simulados/${s.id}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex-1">
                  <p className="font-semibold">{s.nome}</p>
                  <p className="text-sm text-slate-500">{dataCurta(s.iniciadoEm)} · {s.questaoIds.length} questões{s.tempoLimiteMin ? ` · ${s.tempoLimiteMin} min` : ''}</p>
                </div>
                {r ? <span className="text-right font-bold">{r.certas}/{r.total}</span> : <Etiqueta forte>continuar</Etiqueta>}
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}

export function QuestoesPage() {
  const cat = useCatalogo()
  const [sp, setSp] = useSearchParams()
  const aba = (sp.get('aba') as 'banco' | 'simulados' | 'redacao' | 'discursivas') || 'banco'
  const setAba = (a: string) => setSp({ aba: a }, { replace: true })
  const [f, setF] = useState<FiltrosQuestao>({ situacao: 'todas' })
  const [busca, setBusca] = useState('')
  const dados = useLiveQuery(async () => {
    const [q, t] = await Promise.all([db.questoes.toArray(), db.tentativas.toArray()])
    return { questoes: q, hist: historicoPorQuestao(t) }
  }, [])

  const lista = useMemo(
    () => (dados ? filtrarQuestoes(dados.questoes, { ...f, busca }, cat.assuntos, dados.hist).sort((a, b) => b.criadoEm - a.criadoEm) : []),
    [dados, f, busca, cat.assuntos],
  )

  return (
    <Pagina titulo="Questões" acao={aba === 'banco' ? <BotaoLink to="/questoes/nova">+ Nova</BotaoLink> : undefined}>
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
        {([['banco', 'Banco'], ['simulados', 'Simulados'], ['redacao', 'Redação'], ['discursivas', 'Discursivas']] as const).map(([a, r]) => (
          <button key={a} type="button" onClick={() => setAba(a)} className={`min-h-11 rounded-lg text-[13px] font-semibold ${aba === a ? 'bg-white shadow dark:bg-slate-950' : ''}`}>
            {r}
          </button>
        ))}
      </div>
      {aba === 'simulados' ? <Simulados /> : aba === 'redacao' ? <AbaRedacao /> : aba === 'discursivas' ? <AbaDiscursivas /> : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <BotaoLink to={`/questoes/resolver?${filtrosParaUrl(f, { n: '10' })}`} variante="secundario">Resolver 10</BotaoLink>
            <BotaoLink to={`/simulados/novo?${filtrosParaUrl(f)}`} variante="secundario">Simulado com estes</BotaoLink>
          </div>
          <details className="mb-3">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold text-teal-700 dark:text-teal-300">Filtros</summary>
            <FiltrosForm f={f} onChange={setF} />
          </details>
          <Entrada className="mb-3" placeholder="Buscar no enunciado" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <p className="mb-2 text-sm text-slate-500">{lista.length} questão(ões)</p>
          {dados && lista.length === 0 && <Vazio>Nenhuma questão aqui. Cadastre as questões das provas que você faz, com a origem de cada uma.</Vazio>}
          <ul className="space-y-2">
            {lista.slice(0, 200).map((q) => {
              const h = dados?.hist.get(q.id)
              return (
                <li key={q.id}>
                  <Link to={`/questoes/${q.id}`} className="block rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      {q.origem.tipo === 'autoral' && <Etiqueta forte>AUTORAL</Etiqueta>}
                      <Etiqueta>{rotuloOrigem({ ...q.origem, tipo: 'oficial' })}</Etiqueta>
                      {q.disciplinaId && <Etiqueta cor={cat.discPorId.get(q.disciplinaId)?.cor}>{cat.caminho(q.disciplinaId, q.assuntoId)}</Etiqueta>}
                      <Etiqueta>{ROTULO_DIFICULDADE[q.dificuldade]}</Etiqueta>
                      <span className="ml-auto text-xs text-slate-500">
                        {!h ? 'inédita' : h.ultima?.resultado === 'certa' ? '✓ acertou' : h.ultima?.resultado === 'parcial' ? '◐ parcial' : '✗ errou'}
                      </span>
                    </div>
                    <p className="font-medium">{resumo(q.enunciado) || (q.imagens.length ? '(questão em imagem)' : '')}</p>
                  </Link>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Pagina>
  )
}
