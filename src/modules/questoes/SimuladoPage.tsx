import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { Questao, Resultado, Simulado } from '../../db/types'
import { formatarTempo } from '../../domain/questoes'
import { finalizarSimulado, resultadoSimulado, salvarResposta, tempoRestanteMs } from '../../domain/simulados'
import { useCatalogo } from '../../ui/catalogo'
import { Botao, BotaoLink, Cartao, Pagina } from '../../ui/componentes'
import { useAgora } from '../../ui/tempo'
import { BotoesConfianca } from './BotoesConfianca'
import { AreaResposta, CabecalhoQuestao, Enunciado, Resolucao } from './QuestaoView'

function Prova({ s, questoes, onEntregar }: { s: Simulado; questoes: Questao[]; onEntregar: () => void }) {
  const [i, setI] = useState(Math.min(s.atual, questoes.length - 1))
  const inicio = useRef(Date.now())
  const agora = useAgora(1000)
  const q = questoes[i]
  const r = s.respostas[q.id] ?? { resposta: '', confianca: null, tempoMs: 0 }
  const restante = tempoRestanteMs(s, agora)

  // Soma o tempo gasto na questão aberta e grava (chamado ao trocar de questão ou entregar).
  async function guardarTempo(proxima?: number) {
    const gasto = Date.now() - inicio.current
    inicio.current = Date.now()
    const atual = (await db.simulados.get(s.id))?.respostas[q.id] ?? r
    await salvarResposta(db, s.id, q.id, { ...atual, tempoMs: atual.tempoMs + gasto }, proxima)
  }

  async function ir(n: number) {
    await guardarTempo(n)
    setI(n)
    window.scrollTo(0, 0)
  }

  async function entregar(confirmar: boolean) {
    const brancos = questoes.filter((x) => !s.respostas[x.id]?.resposta?.trim()).length
    if (confirmar && !window.confirm(brancos ? `Entregar com ${brancos} questão(ões) em branco?` : 'Entregar o simulado?')) return
    await guardarTempo()
    onEntregar()
  }

  // Tempo esgotado: entrega sozinho.
  useEffect(() => {
    if (restante != null && restante <= 0) entregar(false)
  }, [restante != null && restante <= 0]) // eslint-disable-line react-hooks/exhaustive-deps

  const respondidas = questoes.filter((x) => s.respostas[x.id]?.resposta?.trim()).length
  return (
    <Pagina titulo={s.nome} acao={<Link to="/questoes" className="min-h-11 px-2 py-3 font-semibold text-teal-700 dark:text-teal-300">Pausar</Link>}>
      <div className="sticky top-0 z-10 -mx-4 mb-3 bg-slate-50/95 px-4 py-2 backdrop-blur dark:bg-[#0b1220]/95">
        <div className="mb-2 flex justify-between text-sm font-semibold tabular-nums">
          <span>{respondidas}/{questoes.length} respondidas</span>
          <span className={restante != null && restante < 5 * 60_000 ? 'text-red-600' : ''}>
            {restante != null ? `Restam ${formatarTempo(restante)}` : `Tempo ${formatarTempo(agora - s.iniciadoEm)}`}
          </span>
        </div>
        <div className="flex gap-1 overflow-x-auto pb-1">
          {questoes.map((x, k) => (
            <button key={x.id} type="button" onClick={() => ir(k)} aria-label={`Ir para a questão ${k + 1}`}
              className={`h-9 min-w-9 rounded-lg text-sm font-semibold ${k === i ? 'bg-teal-600 text-white' : s.respostas[x.id]?.resposta?.trim() ? 'bg-slate-400 text-white dark:bg-slate-600' : 'bg-slate-200 dark:bg-slate-800'}`}>
              {k + 1}
            </button>
          ))}
        </div>
      </div>
      <Cartao className="mb-3">
        <p className="mb-2 text-sm font-semibold text-slate-500">Questão {i + 1} de {questoes.length}</p>
        <CabecalhoQuestao q={q} />
        <Enunciado q={q} />
        <AreaResposta q={q} resposta={r.resposta} onResposta={(resposta) => salvarResposta(db, s.id, q.id, { ...r, resposta })} />
      </Cartao>
      <BotoesConfianca valor={r.confianca} onChange={(confianca) => salvarResposta(db, s.id, q.id, { ...r, confianca })} />
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Botao variante="secundario" disabled={i === 0} onClick={() => ir(i - 1)}>Anterior</Botao>
        <Botao variante="secundario" disabled={i === questoes.length - 1} onClick={() => ir(i + 1)}>Próxima</Botao>
      </div>
      <Botao className="w-full" onClick={() => entregar(true)}>Entregar simulado</Botao>
    </Pagina>
  )
}

/** Discursivas: o Ian compara com a resposta esperada e avalia antes de fechar o simulado. */
function Autoavaliacao({ s, discursivas, onFechar }: { s: Simulado; discursivas: Questao[]; onFechar: (a: Record<string, Resultado>) => void }) {
  const [a, setA] = useState<Record<string, Resultado>>({})
  const faltam = discursivas.filter((q) => !a[q.id]).length
  return (
    <Pagina titulo="Corrigir discursivas">
      <p className="mb-3 text-sm text-slate-500">Compare cada resposta sua com a esperada e diga como foi.</p>
      {discursivas.map((q, k) => (
        <Cartao key={q.id} className="mb-3">
          <p className="mb-2 text-sm font-semibold text-slate-500">Discursiva {k + 1}</p>
          <Enunciado q={q} />
          <p className="font-semibold">Sua resposta</p>
          <p className="mb-2 whitespace-pre-wrap">{s.respostas[q.id]?.resposta?.trim() || '(em branco)'}</p>
          <Resolucao q={q} />
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(['certa', 'parcial', 'errada'] as Resultado[]).map((res) => (
              <button key={res} type="button" onClick={() => setA({ ...a, [q.id]: res })}
                className={`min-h-11 rounded-xl border font-semibold ${a[q.id] === res ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-700'}`}>
                {res === 'certa' ? 'Acertei' : res === 'parcial' ? 'Parcial' : 'Errei'}
              </button>
            ))}
          </div>
        </Cartao>
      ))}
      <Botao className="w-full" disabled={faltam > 0} onClick={() => onFechar(a)}>{faltam ? `Faltam ${faltam}` : 'Ver resultado'}</Botao>
    </Pagina>
  )
}

function ResultadoView({ s, questoes }: { s: Simulado; questoes: Questao[] }) {
  const cat = useCatalogo()
  const tentativas = useLiveQuery(() => db.tentativas.where('simuladoId').equals(s.id).toArray(), [s.id]) ?? []
  const [aberta, setAberta] = useState<string | null>(null)
  const r = resultadoSimulado(s, questoes, tentativas)
  const porQ = new Map(tentativas.map((t) => [t.questaoId, t]))
  const erros = tentativas.filter((t) => t.erroId)
  const lento = r.tempoDisponivelPorQuestaoMs != null && r.tempoMedioMs > r.tempoDisponivelPorQuestaoMs
  return (
    <Pagina titulo={s.nome}>
      <Cartao className="mb-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><p className="text-3xl font-bold">{r.certas}/{r.total}</p><p className="text-xs text-slate-500">acertos</p></div>
          <div><p className="text-3xl font-bold">{Math.round(r.aproveitamento * 100)}%</p><p className="text-xs text-slate-500">aproveitamento (estimativa)</p></div>
          <div><p className="text-3xl font-bold">{formatarTempo(r.tempoMedioMs)}</p><p className="text-xs text-slate-500">por questão</p></div>
        </div>
        <p className="mt-3 text-sm text-slate-500">
          {r.parciais > 0 && `${r.parciais} parcial(is) contam meia questão. `}
          {r.emBranco > 0 && `${r.emBranco} em branco. `}
          Tempo total {formatarTempo(r.tempoTotalMs)}.
          {r.tempoDisponivelPorQuestaoMs != null && <> Disponível por questão: {formatarTempo(r.tempoDisponivelPorQuestaoMs)}{lento ? ', e você passou disso na média.' : '.'}</>}
        </p>
      </Cartao>
      {r.porDisciplina.length > 1 && (
        <Cartao className="mb-4">
          <p className="mb-2 font-semibold">Por disciplina</p>
          {r.porDisciplina.map((l) => {
            const pct = l.total ? Math.round(((l.certas + l.parciais / 2) / l.total) * 100) : 0
            return (
              <div key={l.chave} className="mb-2">
                <div className="flex justify-between text-sm"><span>{cat.discPorId.get(l.chave)?.nome ?? 'Sem disciplina'}</span><span>{l.certas}/{l.total}</span></div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-2 rounded-full bg-teal-600" style={{ width: `${pct}%` }} /></div>
              </div>
            )
          })}
        </Cartao>
      )}
      {erros.length > 0 && (
        <p className="mb-3 text-sm">{erros.length} erro(s) foram para o <Link to="/erros" className="text-teal-700 underline dark:text-teal-300">caderno de erros</Link>, pré-preenchidos. Complete cada um com o seu raciocínio e a estratégia.</p>
      )}
      <ul className="mb-4 space-y-2">
        {questoes.map((q, k) => {
          const t = porQ.get(q.id)
          const marca = t?.resultado === 'certa' ? '✓' : t?.resultado === 'parcial' ? '◐' : '✗'
          return (
            <li key={q.id}>
              <Cartao className="p-3">
                <button type="button" className="flex min-h-11 w-full items-center gap-3 text-left" onClick={() => setAberta(aberta === q.id ? null : q.id)}>
                  <span className={`text-xl font-bold ${t?.resultado === 'certa' ? 'text-green-600' : t?.resultado === 'parcial' ? 'text-amber-500' : 'text-red-600'}`}>{marca}</span>
                  <span className="flex-1">Questão {k + 1}{t ? ` · ${formatarTempo(t.tempoMs)}` : ''}</span>
                  <span className="text-slate-400">{aberta === q.id ? '▲' : '▼'}</span>
                </button>
                {aberta === q.id && (
                  <div className="mt-2">
                    <CabecalhoQuestao q={q} />
                    <Enunciado q={q} />
                    <AreaResposta q={q} resposta={t?.resposta ?? ''} corrigida />
                    <Resolucao q={q} />
                    {t?.erroId && <p className="mt-2 text-sm"><Link className="text-teal-700 underline dark:text-teal-300" to={`/erros/${t.erroId}`}>Completar o erro no caderno</Link></p>}
                  </div>
                )}
              </Cartao>
            </li>
          )
        })}
      </ul>
      <div className="grid gap-2 sm:grid-cols-2">
        <BotaoLink to="/questoes">Voltar às questões</BotaoLink>
        <BotaoLink to="/erros" variante="secundario">Ir para o caderno de erros</BotaoLink>
      </div>
    </Pagina>
  )
}

export function SimuladoPage() {
  const { id } = useParams()
  const s = useLiveQuery(() => (id ? db.simulados.get(id) : undefined), [id])
  const questoes = useLiveQuery(async () => {
    if (!s) return undefined
    return (await db.questoes.bulkGet(s.questaoIds)).filter((q): q is Questao => !!q)
  }, [s?.id])
  const [corrigindo, setCorrigindo] = useState(false)

  if (s === undefined || (s && questoes === undefined)) return <Pagina titulo="Simulado">Carregando…</Pagina>
  if (!s || s.excluidoEm || !questoes || questoes.length === 0) return <Pagina titulo="Simulado">Simulado não encontrado. <Link to="/questoes" className="text-teal-600">Voltar</Link></Pagina>
  if (s.finalizadoEm) return <ResultadoView s={s} questoes={questoes} />

  const discursivas = questoes.filter((q) => q.tipo === 'discursiva')
  if (corrigindo && discursivas.length) {
    return <Autoavaliacao s={s} discursivas={discursivas} onFechar={(a) => finalizarSimulado(db, s.id, a)} />
  }
  return (
    <Prova
      s={s}
      questoes={questoes}
      onEntregar={() => (discursivas.length ? setCorrigindo(true) : finalizarSimulado(db, s.id))}
    />
  )
}
