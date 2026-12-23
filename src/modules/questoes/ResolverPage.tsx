import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { Confianca, Questao, Resultado } from '../../db/types'
import { corrigirObjetiva, escolherQuestoes, filtrarQuestoes, formatarTempo, historicoPorQuestao, registrarTentativa } from '../../domain/questoes'
import { useAjustes } from '../../ui/ajustes'
import { Botao, BotaoLink, Cartao, Pagina } from '../../ui/componentes'
import { useAgora } from '../../ui/tempo'
import { BotoesConfianca } from './BotoesConfianca'
import { filtrosDaUrl } from './filtros'
import { RASCUNHO_DISCURSIVA } from '../escrita/DiscursivaEditor'
import { AreaResposta, CabecalhoQuestao, Enunciado, Resolucao } from './QuestaoView'
import { useCatalogo } from '../../ui/catalogo'
import { pedidoExplicarQuestao } from '../../domain/ia'
import { ExplicarComIA } from '../ia/PainelIA'

interface Feito {
  questaoId: string
  resultado: Resultado
  tempoMs: number
  erroId: string | null
}

interface Bloco {
  chave: string
  ids: string[]
  i: number
  feitos: Feito[]
  inicioBloco: number
}

const GUARDA = 'medtrack-bloco'

function lerBloco(chave: string): Bloco | null {
  try {
    const b = JSON.parse(sessionStorage.getItem(GUARDA) ?? 'null') as Bloco | null
    return b && b.chave === chave && b.i < b.ids.length ? b : null
  } catch {
    return null
  }
}

export function ResolverPage() {
  const [sp] = useSearchParams()
  const chave = sp.toString()
  const ajustes = useAjustes()
  const cat = useCatalogo()
  const [bloco, setBloco] = useState<Bloco | null>(null)
  const [questoes, setQuestoes] = useState<Map<string, Questao>>(new Map())
  const [vazio, setVazio] = useState(false)
  /** questão na tela; bloco.i é a próxima ainda não respondida (assim, sair e voltar não repete a resposta) */
  const [exibindo, setExibindo] = useState(0)

  const [resposta, setResposta] = useState('')
  const [confianca, setConfianca] = useState<Confianca | null>(null)
  const [fase, setFase] = useState<'respondendo' | 'gabarito' | 'feito'>('respondendo')
  const [ultimo, setUltimo] = useState<Feito | null>(null)
  const inicioQuestao = useRef(Date.now())
  const tempoGasto = useRef(0)
  const agora = useAgora(1000)

  // Monta (ou retoma) o bloco de questões
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const [qs, ts, assuntos] = await Promise.all([db.questoes.toArray(), db.tentativas.toArray(), db.assuntos.toArray()])
      const mapa = new Map(qs.map((q) => [q.id, q]))
      let b = lerBloco(chave)
      if (!b) {
        const ids = sp.get('ids')
        let escolhidas: Questao[]
        if (ids) escolhidas = ids.split(',').map((id) => mapa.get(id)).filter((q): q is Questao => !!q && q.excluidoEm == null)
        else {
          const hist = historicoPorQuestao(ts)
          const n = Math.max(1, Number(sp.get('n') ?? 10))
          escolhidas = escolherQuestoes(filtrarQuestoes(qs, filtrosDaUrl(sp), assuntos, hist), n, hist)
        }
        b = { chave, ids: escolhidas.map((q) => q.id), i: 0, feitos: [], inicioBloco: Date.now() }
      }
      if (!vivo) return
      setQuestoes(mapa)
      setVazio(b.ids.length === 0)
      setBloco(b)
      setExibindo(b.i)
      inicioQuestao.current = Date.now()
    })()
    return () => { vivo = false }
  }, [chave]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (bloco) sessionStorage.setItem(GUARDA, JSON.stringify(bloco))
  }, [bloco])

  if (!bloco) return <Pagina titulo="Resolver">Carregando…</Pagina>
  if (vazio) {
    return (
      <Pagina titulo="Resolver">
        <Cartao className="mb-4">Nenhuma questão com esses filtros. Cadastre questões ou mude os filtros.</Cartao>
        <BotaoLink to="/questoes" className="w-full">Voltar ao banco</BotaoLink>
      </Pagina>
    )
  }

  // Fim do bloco
  if (exibindo >= bloco.ids.length) {
    const certas = bloco.feitos.filter((f) => f.resultado === 'certa').length
    const tempo = bloco.feitos.reduce((s, f) => s + f.tempoMs, 0)
    const erros = bloco.feitos.filter((f) => f.erroId)
    return (
      <Pagina titulo="Bloco concluído">
        <Cartao className="mb-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><p className="text-3xl font-bold">{certas}/{bloco.feitos.length}</p><p className="text-xs text-slate-500">acertos</p></div>
            <div><p className="text-3xl font-bold">{formatarTempo(tempo)}</p><p className="text-xs text-slate-500">tempo total</p></div>
            <div><p className="text-3xl font-bold">{formatarTempo(bloco.feitos.length ? tempo / bloco.feitos.length : 0)}</p><p className="text-xs text-slate-500">por questão</p></div>
          </div>
        </Cartao>
        {erros.length > 0 && (
          <Cartao className="mb-4">
            <p className="mb-2 font-semibold">{erros.length} erro(s) foram para o caderno, pré-preenchidos.</p>
            <p className="mb-2 text-sm text-slate-500">Complete o tipo de erro, o seu raciocínio e a estratégia enquanto está fresco:</p>
            <ul className="space-y-1">
              {erros.map((f, k) => (
                <li key={f.erroId}><Link className="text-teal-700 underline dark:text-teal-300" to={`/erros/${f.erroId}`}>Completar erro {k + 1}</Link></li>
              ))}
            </ul>
          </Cartao>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <BotaoLink to="/questoes">Voltar ao banco</BotaoLink>
          <BotaoLink to="/" variante="secundario">Ir para Hoje</BotaoLink>
        </div>
      </Pagina>
    )
  }

  const q = questoes.get(bloco.ids[exibindo])!
  const tempoQuestao = fase === 'respondendo' ? agora - inicioQuestao.current : tempoGasto.current

  async function finalizar(resultado: Resultado) {
    const r = await registrarTentativa(db, { questao: q, resposta, resultado, tempoMs: tempoGasto.current, confianca })
    const feito: Feito = { questaoId: q.id, resultado, tempoMs: tempoGasto.current, erroId: r.erro?.id ?? null }
    setUltimo(feito)
    setFase('feito')
    setBloco((b) => (b ? { ...b, i: exibindo + 1, feitos: [...b.feitos, feito] } : b))
  }

  async function responder() {
    tempoGasto.current = Date.now() - inicioQuestao.current
    if (q.tipo === 'objetiva') await finalizar(corrigirObjetiva(q, resposta))
    else setFase('gabarito')
  }

  function proxima() {
    setResposta('')
    setConfianca(null)
    setFase('respondendo')
    setUltimo(null)
    inicioQuestao.current = Date.now()
    setExibindo(exibindo + 1)
    window.scrollTo(0, 0)
  }

  return (
    <Pagina titulo={`Questão ${exibindo + 1} de ${bloco.ids.length}`} acao={<Link to="/questoes" className="min-h-11 px-2 py-3 font-semibold text-teal-700 dark:text-teal-300">Sair</Link>}>
      <div className="sticky top-0 z-10 -mx-4 mb-3 flex justify-between bg-slate-50/95 px-4 py-2 text-sm font-semibold tabular-nums backdrop-blur dark:bg-[#0b1220]/95">
        <span>Questão {formatarTempo(tempoQuestao)}</span>
        <span>Bloco {formatarTempo(agora - bloco.inicioBloco)}</span>
      </div>
      <Cartao className="mb-3">
        <CabecalhoQuestao q={q} />
        <Enunciado q={q} />
        <AreaResposta q={q} resposta={resposta} onResposta={fase === 'respondendo' ? setResposta : undefined} corrigida={fase === 'feito' && q.tipo === 'objetiva'} />
        {fase !== 'respondendo' && <Resolucao q={q} />}
      </Cartao>

      {fase === 'respondendo' && (
        <>
          <BotoesConfianca valor={confianca} onChange={setConfianca} />
          <Botao className="min-h-14 w-full text-lg" disabled={!confianca || (q.tipo === 'objetiva' && !resposta)} onClick={responder}>
            {q.tipo === 'objetiva' ? 'Responder' : 'Ver resposta esperada'}
          </Botao>
          {!confianca && <p className="mt-2 text-center text-xs text-slate-500">Marque a alternativa e quanta certeza você tem.</p>}
        </>
      )}

      {fase === 'gabarito' && (
        <>
          <p className="mb-2 font-semibold">Compare com a resposta esperada. Como foi?</p>
          <div className="grid grid-cols-3 gap-2">
            <Botao className="bg-green-600 hover:bg-green-500" onClick={() => finalizar('certa')}>Acertei</Botao>
            <Botao className="bg-amber-600 hover:bg-amber-500" onClick={() => finalizar('parcial')}>Parcial</Botao>
            <Botao variante="perigo" onClick={() => finalizar('errada')}>Errei</Botao>
          </div>
        </>
      )}

      {fase === 'feito' && ultimo && (
        <>
          <p className={`mb-3 rounded-xl p-3 text-center text-lg font-bold ${ultimo.resultado === 'certa' ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200' : ultimo.resultado === 'parcial' ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'}`}>
            {ultimo.resultado === 'certa' ? 'Acertou' : ultimo.resultado === 'parcial' ? 'Acertou em parte' : 'Errou'} · {formatarTempo(ultimo.tempoMs)}
          </p>
          {ultimo.erroId && (
            <p className="mb-3 text-sm">
              Foi para o caderno de erros, pré-preenchido. <Link className="text-teal-700 underline dark:text-teal-300" to={`/erros/${ultimo.erroId}`}>Completar agora</Link>
            </p>
          )}
          {q.tipo === 'discursiva' && (
            <p className="mb-3 text-sm">
              <Link className="text-teal-700 underline dark:text-teal-300" to={`/discursivas/nova?questao=${q.id}`}
                onClick={() => sessionStorage.setItem(RASCUNHO_DISCURSIVA, JSON.stringify({ questaoId: q.id, resposta }))}>
                Registrar em Discursivas (nota estimada e o que faltou)
              </Link>
            </p>
          )}
          <div className="mb-3">
            <ExplicarComIA key={q.id} pedido={() => pedidoExplicarQuestao(q, cat.caminho(q.disciplinaId, q.assuntoId), resposta)} />
          </div>
          {!ultimo.erroId && ultimo.resultado !== 'certa' && !ajustes.erroAutomatico && (
            <p className="mb-3 text-sm text-slate-500">O registro automático no caderno está desligado nos Ajustes.</p>
          )}
          <Botao className="min-h-14 w-full text-lg" onClick={proxima}>{exibindo + 1 < bloco.ids.length ? 'Próxima questão' : 'Ver resultado do bloco'}</Botao>
        </>
      )}
    </Pagina>
  )
}
