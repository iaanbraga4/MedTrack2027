import type { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import type { Assunto, Cartao, Erro, ItemAgenda } from '../db/types'
import { lerAjustes } from './ajustes'
import { montarFila, type Fila } from './hoje/fila'
import { avaliar, OPCOES_PADRAO, type Nota, type OpcoesSrs } from './srs/srs'
import { fimDoDiaDeEstudo, inicioDoDiaDeEstudo } from './tempo'

export interface Filtros {
  tipo: 'tudo' | 'cartoes' | 'erros'
  disciplinaId?: string | null
  assuntoId?: string | null
  vestibularId?: string | null
}

/** O assunto escolhido e todos os seus subassuntos. */
export function idsDoAssunto(assuntoId: string, assuntos: Assunto[]): Set<string> {
  const ids = new Set([assuntoId])
  for (const a of assuntos) if (a.paiId === assuntoId) ids.add(a.id)
  return ids
}

export function passaFiltro(
  item: Pick<Cartao, 'disciplinaId' | 'assuntoId'> & { vestibularIds?: string[] },
  f: Filtros,
  assuntosFiltro: Set<string> | null,
): boolean {
  if (f.disciplinaId && item.disciplinaId !== f.disciplinaId) return false
  if (assuntosFiltro && (!item.assuntoId || !assuntosFiltro.has(item.assuntoId))) return false
  if (f.vestibularId && !(item.vestibularIds ?? []).includes(f.vestibularId)) return false
  return true
}

export async function opcoesSrs(db: MedTrackDB): Promise<OpcoesSrs> {
  const a = await lerAjustes(db)
  return { ...OPCOES_PADRAO, retencao: a.retencao }
}

export interface Contexto {
  cartoes: Map<string, Cartao>
  erros: Map<string, Erro>
}

export async function carregarFila(db: MedTrackDB, f: Filtros, agora = Date.now()): Promise<{ fila: Fila; ctx: Contexto }> {
  const [agenda, cartoesL, errosL, assuntos, ajustes, logsHoje] = await Promise.all([
    db.agenda.toArray(),
    db.cartoes.toArray(),
    db.erros.toArray(),
    db.assuntos.toArray(),
    lerAjustes(db),
    db.registrosRevisao.where('revisadoEm').aboveOrEqual(inicioDoDiaDeEstudo(agora)).toArray(),
  ])
  const cartoes = new Map(cartoesL.filter((c) => c.excluidoEm == null && !c.suspenso).map((c) => [c.id, c]))
  const erros = new Map(errosL.filter((e) => e.excluidoEm == null).map((e) => [e.id, e]))
  const assuntosFiltro = f.assuntoId ? idsDoAssunto(f.assuntoId, assuntos) : null

  const itens = agenda.filter((it) => {
    if (it.excluidoEm != null) return false
    if (it.itemTipo === 'cartao') {
      if (f.tipo === 'erros') return false
      const c = cartoes.get(it.itemId)
      return !!c && passaFiltro(c, f, assuntosFiltro)
    }
    if (f.tipo === 'cartoes') return false
    const e = erros.get(it.itemId)
    // erros não têm vestibular; com filtro de vestibular ficam de fora
    return !!e && !f.vestibularId && passaFiltro(e, f, assuntosFiltro)
  })

  const novosFeitosHoje = logsHoje.filter((l) => l.itemTipo === 'cartao' && l.estadoAntes === 0).length
  const fila = montarFila({
    itens,
    novosFeitosHoje,
    limiteNovos: ajustes.novosPorDia,
    fimDoDia: fimDoDiaDeEstudo(agora),
    criadoEm: (it) => (it.itemTipo === 'cartao' ? cartoes.get(it.itemId)?.criadoEm : erros.get(it.itemId)?.criadoEm) ?? 0,
  })
  return { fila, ctx: { cartoes, erros } }
}

export async function responder(db: MedTrackDB, item: ItemAgenda, nota: Nota, duracaoMs: number, agora = Date.now()) {
  const opcoes = await opcoesSrs(db)
  const novo = avaliar(item.fsrs, nota, agora, opcoes)
  await db.transaction('rw', db.agenda, db.registrosRevisao, async () => {
    await db.agenda.update(item.id, { fsrs: novo, due: novo.due, atualizadoEm: agora })
    await db.registrosRevisao.add({
      ...novaBase(agora),
      itemTipo: item.itemTipo,
      itemId: item.itemId,
      nota,
      revisadoEm: agora,
      duracaoMs: Math.min(duracaoMs, 10 * 60_000),
      estadoAntes: item.fsrs.state,
    })
  })
  return novo
}
