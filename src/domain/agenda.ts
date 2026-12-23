import type { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import type { ItemAgenda, ItemTipo } from '../db/types'
import { estadoNovo } from './srs/srs'

export function idAgenda(tipo: ItemTipo, itemId: string) {
  return `${tipo}:${itemId}`
}

export function novoItemAgenda(tipo: ItemTipo, itemId: string, agora: number): ItemAgenda {
  const fsrs = estadoNovo(agora)
  return { ...novaBase(agora), id: idAgenda(tipo, itemId), itemTipo: tipo, itemId, due: fsrs.due, fsrs }
}

export async function excluirDaAgenda(db: MedTrackDB, tipo: ItemTipo, itemId: string, agora = Date.now()) {
  await db.agenda.update(idAgenda(tipo, itemId), { excluidoEm: agora, atualizadoEm: agora })
}
