import Dexie, { type EntityTable } from 'dexie'
import type { Ajuste, Assunto, Cartao, Disciplina, Erro, ItemAgenda, Questao, RegistroRevisao, Simulado, Snapshot, Tentativa, Vestibular, BlocoCronograma, SessaoEstudo, RevisaoAssunto, Redacao, Discursiva } from './types'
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
  questoes!: EntityTable<Questao, 'id'>
  tentativas!: EntityTable<Tentativa, 'id'>
  simulados!: EntityTable<Simulado, 'id'>
  blocos!: EntityTable<BlocoCronograma, 'id'>
  sessoes!: EntityTable<SessaoEstudo, 'id'>
  revisoesAssunto!: EntityTable<RevisaoAssunto, 'id'>
  redacoes!: EntityTable<Redacao, 'id'>
  discursivas!: EntityTable<Discursiva, 'id'>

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
    // Fase 2: banco de questões, tentativas e simulados
    this.version(2).stores({
      questoes: 'id, disciplinaId, assuntoId, criadoEm',
      tentativas: 'id, questaoId, simuladoId, respondidaEm',
      simulados: 'id, iniciadoEm',
    })
    // Fase 4: cronograma, sessões do timer e ciclo de revisões 24h/7d/30d
    this.version(3).stores({
      blocos: 'id, diaSemana',
      sessoes: 'id, inicio, disciplinaId',
      revisoesAssunto: 'id, vence, assuntoId',
    })
    // Fase 5: redações e discursivas
    this.version(4).stores({
      redacoes: 'id, banca, data',
      discursivas: 'id, disciplinaId, data, questaoId',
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

export const VERSAO_ESQUEMA = 4
export const TABELAS = [
  'disciplinas', 'assuntos', 'vestibulares', 'cartoes', 'agenda', 'registrosRevisao', 'erros', 'ajustes',
  'questoes', 'tentativas', 'simulados',
  'blocos', 'sessoes', 'revisoesAssunto',
  'redacoes', 'discursivas',
] as const
export type NomeTabela = (typeof TABELAS)[number]

export const db = new MedTrackDB()
export const snapshotsDb = new SnapshotsDB()
