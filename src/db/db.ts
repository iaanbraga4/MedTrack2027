import Dexie, { type EntityTable } from 'dexie'
import type { Ajuste, Assunto, Cartao, Disciplina, Erro, ItemAgenda, RegistroRevisao, Snapshot, Vestibular } from './types'
import { semear } from './seed'

export class MedTrackDB extends Dexie {
  disciplinas!: EntityTable<Disciplina, 'id'>
  assuntos!: EntityTable<Assunto, 'id'>
  vestibulares!: EntityTable<Vestibular, 'id'>
  cartoes!: EntityTable<Cartao, 'id'>
  agenda!: EntityTable<ItemAgenda, 'id'>
  registrosRevisao!: EntityTable<RegistroRevisao, 'id'>
  erros!: EntityTable<Erro, 'id'>
  ajustes!: EntityTable<Ajuste, 'chave'>

  constructor(nome = 'medtrack-2027') {
    super(nome)
    this.version(1).stores({
      disciplinas: 'id, ordem',
      assuntos: 'id, disciplinaId, paiId',
      vestibulares: 'id',
      cartoes: 'id, disciplinaId, assuntoId, erroId, criadoEm',
      agenda: 'id, itemTipo, itemId, due',
      registrosRevisao: 'id, [itemTipo+itemId], revisadoEm',
      erros: 'id, disciplinaId, assuntoId, criadoEm',
      ajustes: 'chave',
    })
    this.on('populate', (tx) => semear(tx))
  }
}

/** Cópias automáticas ficam num banco separado, para sobreviver a um problema no banco principal. */
export class SnapshotsDB extends Dexie {
  snapshots!: EntityTable<Snapshot, 'data'>
  constructor(nome = 'medtrack-2027-snapshots') {
    super(nome)
    this.version(1).stores({ snapshots: 'data' })
  }
}

export const VERSAO_ESQUEMA = 1
export const TABELAS = ['disciplinas', 'assuntos', 'vestibulares', 'cartoes', 'agenda', 'registrosRevisao', 'erros', 'ajustes'] as const
export type NomeTabela = (typeof TABELAS)[number]

export const db = new MedTrackDB()
export const snapshotsDb = new SnapshotsDB()
