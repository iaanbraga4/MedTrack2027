import type { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import type { Cartao } from '../db/types'
import { excluirDaAgenda, novoItemAgenda } from './agenda'
import type { FrenteVerso } from './anki/anki'

export type DadosCartao = Pick<Cartao, 'frente' | 'verso' | 'disciplinaId' | 'assuntoId' | 'vestibularIds' | 'tags'> &
  Partial<Pick<Cartao, 'origem' | 'erroId'>>

export async function criarCartao(db: MedTrackDB, d: DadosCartao, agora = Date.now()): Promise<Cartao> {
  const c: Cartao = { ...novaBase(agora), origem: 'manual', erroId: null, suspenso: false, ...d }
  await db.transaction('rw', db.cartoes, db.agenda, async () => {
    await db.cartoes.add(c)
    await db.agenda.add(novoItemAgenda('cartao', c.id, agora))
  })
  return c
}

export async function atualizarCartao(db: MedTrackDB, id: string, d: Partial<DadosCartao & { suspenso: boolean }>) {
  await db.cartoes.update(id, { ...d, atualizadoEm: Date.now() })
}

export async function excluirCartao(db: MedTrackDB, id: string) {
  const agora = Date.now()
  await db.transaction('rw', db.cartoes, db.agenda, db.erros, async () => {
    const c = await db.cartoes.get(id)
    await db.cartoes.update(id, { excluidoEm: agora, atualizadoEm: agora })
    await excluirDaAgenda(db, 'cartao', id, agora)
    if (c?.erroId) {
      const e = await db.erros.get(c.erroId)
      if (e) await db.erros.update(e.id, { cartaoIds: e.cartaoIds.filter((x) => x !== id), atualizadoEm: agora })
    }
  })
}

/** Importa cartões em lote (formato Anki), todos com a mesma disciplina, assunto e vestibulares. */
export async function importarCartoes(
  db: MedTrackDB,
  lista: FrenteVerso[],
  comum: Pick<Cartao, 'disciplinaId' | 'assuntoId' | 'vestibularIds' | 'tags'>,
  agora = Date.now(),
): Promise<number> {
  const cartoes: Cartao[] = lista.map((fv, i) => ({
    ...novaBase(agora + i), // +i mantém a ordem do arquivo entre os novos
    ...fv, ...comum, origem: 'importado', erroId: null, suspenso: false,
  }))
  await db.transaction('rw', db.cartoes, db.agenda, async () => {
    await db.cartoes.bulkAdd(cartoes)
    await db.agenda.bulkAdd(cartoes.map((c) => novoItemAgenda('cartao', c.id, c.criadoEm)))
  })
  return cartoes.length
}
