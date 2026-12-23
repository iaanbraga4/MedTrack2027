import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { ItemAgenda } from '../../db/types'
import { rotuloOrigem } from '../../domain/erros'
import { proximoItem, totalFila, type Fila } from '../../domain/hoje/fila'
import { carregarFila, opcoesSrs, responder, type Contexto, type Filtros } from '../../domain/revisao'
import { formatarIntervalo, NOTAS, OPCOES_PADRAO, previsoes, type Nota, type OpcoesSrs } from '../../domain/srs/srs'
import { useCatalogo } from '../../ui/catalogo'
import { Botao, BotaoLink, Cartao, Etiqueta, Pagina } from '../../ui/componentes'
import { Markdown, resumo } from '../../ui/Markdown'
import { AreaResposta, Enunciado } from '../questoes/QuestaoView'

const CORES_NOTA: Record<Nota, string> = {
  1: 'bg-red-600 hover:bg-red-500',
  2: 'bg-amber-600 hover:bg-amber-500',
  3: 'bg-teal-600 hover:bg-teal-500',
  4: 'bg-sky-600 hover:bg-sky-500',
}

function Conteudo({ item, ctx, virado }: { item: ItemAgenda; ctx: Contexto; virado: boolean }) {
  const cat = useCatalogo()
  if (item.itemTipo === 'cartao') {
    const c = ctx.cartoes.get(item.itemId)
    if (!c) return null
    return (
      <>
        <div className="mb-3 flex flex-wrap gap-2">
          {c.disciplinaId && <Etiqueta cor={cat.discPorId.get(c.disciplinaId)?.cor}>{cat.caminho(c.disciplinaId, c.assuntoId)}</Etiqueta>}
          {item.fsrs.state === 0 && <Etiqueta>novo</Etiqueta>}
        </div>
        <Markdown texto={c.frente} className="text-xl font-semibold" />
        {virado && (
          <>
            <hr className="my-4 border-slate-200 dark:border-slate-700" />
            <Markdown texto={c.verso} className="text-lg" />
          </>
        )}
      </>
    )
  }
  const e = ctx.erros.get(item.itemId)
  if (!e) return null
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        <Etiqueta forte>Erro · {e.tipoErro}</Etiqueta>
        {e.disciplinaId && <Etiqueta cor={cat.discPorId.get(e.disciplinaId)?.cor}>{cat.caminho(e.disciplinaId, e.assuntoId)}</Etiqueta>}
        <Etiqueta>{rotuloOrigem(e.origem)}</Etiqueta>
      </div>
      {e.questaoId && <QuestaoDoErro questaoId={e.questaoId} />}
      {e.raciocinioIncorreto.trim() && (
        <>
          <p className="text-sm font-semibold text-slate-500">Seu raciocínio errado</p>
          <Markdown texto={e.raciocinioIncorreto} className="mb-3" />
        </>
      )}
      <p className="text-xl font-semibold">Qual é o raciocínio correto?</p>
      {virado && (
        <>
          <hr className="my-4 border-slate-200 dark:border-slate-700" />
          <Markdown texto={e.raciocinioCorreto} className="text-lg" />
          {e.estrategia.trim() && (
            <>
              <p className="mt-3 text-sm font-semibold text-slate-500">Estratégia para não repetir</p>
              <Markdown texto={e.estrategia} />
            </>
          )}
        </>
      )}
    </>
  )
}

function QuestaoDoErro({ questaoId }: { questaoId: string }) {
  const q = useLiveQuery(() => db.questoes.get(questaoId), [questaoId])
  if (!q || q.excluidoEm) return null
  return (
    <details className="mb-3 rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
      <summary className="cursor-pointer font-semibold">Ver a questão</summary>
      <div className="mt-2"><Enunciado q={q} /><AreaResposta q={q} resposta="" corrigida /></div>
    </details>
  )
}

function textoCurto(item: ItemAgenda, ctx: Contexto) {
  if (item.itemTipo === 'cartao') return resumo(ctx.cartoes.get(item.itemId)?.frente ?? '', 90)
  const e = ctx.erros.get(item.itemId)
  return e ? `Erro de ${e.tipoErro}: ${resumo(e.raciocinioCorreto, 70)}` : ''
}

export function RevisarPage() {
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const filtros: Filtros = {
    tipo: (sp.get('tipo') as Filtros['tipo']) || 'tudo',
    disciplinaId: sp.get('disciplina'),
    assuntoId: sp.get('assunto'),
    vestibularId: sp.get('vestibular'),
  }
  const chaveFiltros = sp.toString()

  const [fila, setFila] = useState<Fila | null>(null)
  const [ctx, setCtx] = useState<Contexto | null>(null)
  const [atual, setAtual] = useState<ItemAgenda | null>(null)
  const [virado, setVirado] = useState(false)
  const [opcoes, setOpcoes] = useState<OpcoesSrs>(OPCOES_PADRAO)
  const [feitos, setFeitos] = useState(0)
  const [errados, setErrados] = useState<ItemAgenda[]>([])
  const [treino, setTreino] = useState<{ i: number; virado: boolean } | null>(null)
  const [salvando, setSalvando] = useState(false)
  const inicio = useRef(Date.now())

  const recarregar = useCallback(async () => {
    const r = await carregarFila(db, filtros)
    setFila(r.fila)
    setCtx(r.ctx)
    setAtual(proximoItem(r.fila, Date.now()))
    setVirado(false)
    inicio.current = Date.now()
  }, [chaveFiltros]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    opcoesSrs(db).then(setOpcoes)
    recarregar()
  }, [recarregar])

  const avaliarAtual = useCallback(async (nota: Nota) => {
    if (!atual || salvando) return
    setSalvando(true)
    await responder(db, atual, nota, Date.now() - inicio.current)
    setFeitos((n) => n + 1)
    if (nota === 1) setErrados((l) => (l.some((x) => x.id === atual.id) ? l : [...l, atual]))
    await recarregar()
    setSalvando(false)
  }, [atual, salvando, recarregar])

  // Atalhos no PC: espaço vira, 1 a 4 avaliam.
  useEffect(() => {
    function tecla(ev: KeyboardEvent) {
      if (treino) {
        if (ev.key === ' ') { ev.preventDefault(); setTreino((t) => (t ? (t.virado ? { i: t.i + 1, virado: false } : { ...t, virado: true }) : t)) }
        return
      }
      if (!atual) return
      if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); if (!virado) setVirado(true); else avaliarAtual(3) }
      if (virado && ['1', '2', '3', '4'].includes(ev.key)) avaliarAtual(Number(ev.key) as Nota)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [atual, virado, avaliarAtual, treino])

  if (!fila || !ctx) return <Pagina titulo="Revisão">Carregando…</Pagina>

  // Treino dos errados: não muda as datas.
  if (treino) {
    const item = errados[treino.i]
    if (!item) {
      return (
        <Pagina titulo="Treino concluído">
          <Cartao className="mb-4">Você passou de novo pelos {errados.length} item(ns) que errou. As datas de revisão não mudaram.</Cartao>
          <BotaoLink to="/" className="w-full">Voltar para Hoje</BotaoLink>
        </Pagina>
      )
    }
    return (
      <Pagina titulo={`Treino ${treino.i + 1}/${errados.length}`} acao={<Botao variante="fantasma" onClick={() => setTreino(null)}>Sair</Botao>}>
        <Cartao className="mb-4 min-h-64"><Conteudo item={item} ctx={ctx} virado={treino.virado} /></Cartao>
        {treino.virado
          ? <Botao className="w-full" onClick={() => setTreino({ i: treino.i + 1, virado: false })}>Próximo</Botao>
          : <Botao className="w-full" onClick={() => setTreino({ ...treino, virado: true })}>Mostrar resposta</Botao>}
        <p className="mt-2 text-center text-xs text-slate-500">Treino: não muda as datas de revisão.</p>
      </Pagina>
    )
  }

  if (!atual) {
    return (
      <Pagina titulo="Revisão concluída">
        <Cartao className="mb-4">
          <p className="text-lg font-semibold">{feitos ? `Você fez ${feitos} revisão(ões).` : 'Nada para revisar agora.'}</p>
          <p className="text-slate-500">{feitos ? 'Tudo em dia por hoje.' : 'Volte mais tarde ou crie novos cartões.'}</p>
        </Cartao>
        {errados.length > 0 && (
          <Cartao className="mb-4">
            <h2 className="mb-2 font-bold">Você errou {errados.length}</h2>
            <ul className="mb-3 list-disc space-y-1 pl-5 text-sm">
              {errados.map((e) => <li key={e.id}>{textoCurto(e, ctx)}</li>)}
            </ul>
            <Botao variante="secundario" className="w-full" onClick={() => setTreino({ i: 0, virado: false })}>Revisar os errados de novo</Botao>
          </Cartao>
        )}
        <BotaoLink to="/" className="w-full">Voltar para Hoje</BotaoLink>
      </Pagina>
    )
  }

  const prev = previsoes(atual.fsrs, Date.now(), opcoes)
  const restantes = totalFila(fila)
  return (
    <Pagina titulo={`Revisão · ${restantes} restante(s)`} acao={<Botao variante="fantasma" onClick={() => nav(-1)}>Sair</Botao>}>
      <Cartao className="mb-4 min-h-64">
        <Conteudo item={atual} ctx={ctx} virado={virado} />
      </Cartao>
      {!virado ? (
        <Botao className="min-h-16 w-full text-lg" onClick={() => setVirado(true)}>Mostrar resposta</Botao>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {NOTAS.map(({ nota, rotulo }) => (
            <button
              key={nota}
              type="button"
              disabled={salvando}
              onClick={() => avaliarAtual(nota)}
              className={`flex min-h-16 flex-col items-center justify-center rounded-xl font-semibold text-white disabled:opacity-50 ${CORES_NOTA[nota]}`}
            >
              <span>{rotulo}</span>
              <span className="text-xs font-normal opacity-90">{formatarIntervalo(prev[nota])}</span>
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 hidden text-center text-xs text-slate-500 sm:block">Atalhos: espaço mostra a resposta; 1 Errei, 2 Difícil, 3 Bom, 4 Fácil.</p>
    </Pagina>
  )
}
