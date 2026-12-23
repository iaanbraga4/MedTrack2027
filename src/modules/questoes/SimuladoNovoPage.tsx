import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import { escolherQuestoes, filtrarQuestoes, historicoPorQuestao, type FiltrosQuestao } from '../../domain/questoes'
import { criarSimulado } from '../../domain/simulados'
import { useCatalogo } from '../../ui/catalogo'
import { Botao, Cartao, Entrada, Pagina, Rotulo } from '../../ui/componentes'
import { FiltrosForm, filtrosDaUrl } from './filtros'

type ModoTempo = 'livre' | 'porQuestao' | 'total'

export function SimuladoNovoPage() {
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const cat = useCatalogo()
  const [f, setF] = useState<FiltrosQuestao>(() => filtrosDaUrl(sp))
  const [nome, setNome] = useState('')
  const [quantidade, setQuantidade] = useState(20)
  const [modo, setModo] = useState<ModoTempo>('porQuestao')
  const [minPorQuestao, setMinPorQuestao] = useState(3)
  const [minTotal, setMinTotal] = useState(60)
  const dados = useLiveQuery(async () => {
    const [q, t] = await Promise.all([db.questoes.toArray(), db.tentativas.toArray()])
    return { questoes: q, hist: historicoPorQuestao(t) }
  }, [])
  const candidatas = useMemo(() => (dados ? filtrarQuestoes(dados.questoes, f, cat.assuntos, dados.hist) : []), [dados, f, cat.assuntos])
  const n = Math.min(quantidade, candidatas.length)
  const limite = modo === 'livre' ? null : modo === 'total' ? minTotal : Math.round(minPorQuestao * n)

  async function comecar() {
    if (!dados || n === 0) return
    const escolhidas = escolherQuestoes(candidatas, n, dados.hist)
    const s = await criarSimulado(db, nome || `Simulado de ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`, escolhidas, limite)
    nav(`/simulados/${s.id}`, { replace: true })
  }

  return (
    <Pagina titulo="Novo simulado">
      <Rotulo texto="Nome"><Entrada value={nome} onChange={(e) => setNome(e.target.value)} placeholder="ex.: Biologia FUVEST" /></Rotulo>
      <Cartao className="mb-3">
        <p className="mb-2 font-semibold">Quais questões</p>
        <FiltrosForm f={f} onChange={setF} />
        <p className="text-sm text-slate-500">{candidatas.length} questão(ões) com esses filtros. As inéditas entram primeiro, depois as que você errou.</p>
      </Cartao>
      <Rotulo texto="Quantidade">
        <Entrada type="number" min={1} max={200} inputMode="numeric" value={quantidade} onChange={(e) => setQuantidade(Math.max(1, Number(e.target.value) || 1))} />
      </Rotulo>
      <Cartao className="mb-4">
        <p className="mb-2 font-semibold">Tempo</p>
        <div className="mb-3 grid grid-cols-3 gap-2">
          {([['livre', 'Sem limite'], ['porQuestao', 'Por questão'], ['total', 'Total']] as const).map(([m, r]) => (
            <button key={m} type="button" onClick={() => setModo(m)} className={`min-h-11 rounded-xl border text-sm font-semibold ${modo === m ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-700'}`}>{r}</button>
          ))}
        </div>
        {modo === 'porQuestao' && (
          <Rotulo texto="Minutos por questão" dica="Use o tempo da prova real: duração da prova dividida pelo número de questões (confira no edital).">
            <Entrada type="number" step="0.5" min={0.5} inputMode="decimal" value={minPorQuestao} onChange={(e) => setMinPorQuestao(Math.max(0.5, Number(e.target.value) || 0.5))} />
          </Rotulo>
        )}
        {modo === 'total' && (
          <Rotulo texto="Minutos no total">
            <Entrada type="number" min={1} inputMode="numeric" value={minTotal} onChange={(e) => setMinTotal(Math.max(1, Number(e.target.value) || 1))} />
          </Rotulo>
        )}
        {limite != null && <p className="text-sm">Limite: <strong>{limite} min</strong> para {n} questão(ões).</p>}
      </Cartao>
      <Botao className="min-h-14 w-full text-lg" disabled={n === 0} onClick={comecar}>Começar simulado ({n})</Botao>
    </Pagina>
  )
}
