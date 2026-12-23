import type { Transaction } from 'dexie'
import { novaBase } from './base'
import type { Disciplina, Vestibular } from './types'

export const DISCIPLINAS_INICIAIS: [string, string][] = [
  ['Biologia', '#16a34a'],
  ['Química', '#9333ea'],
  ['Física', '#2563eb'],
  ['Matemática', '#dc2626'],
  ['Português', '#ea580c'],
  ['Literatura', '#db2777'],
  ['Redação', '#ca8a04'],
  ['História', '#92400e'],
  ['Geografia', '#0d9488'],
  ['Filosofia', '#4f46e5'],
  ['Sociologia', '#0891b2'],
  ['Inglês', '#64748b'],
]

export const VESTIBULARES_INICIAIS = [
  'ENEM (SiSU)', 'FUVEST', 'UNICAMP', 'UNESP (VUNESP)', 'UNIFESP', 'UERJ',
  'FAMEMA', 'FAMERP', 'Santa Casa', 'Einstein', 'Sírio-Libanês',
]

export function disciplinasIniciais(): Disciplina[] {
  return DISCIPLINAS_INICIAIS.map(([nome, cor], ordem) => ({ ...novaBase(), nome, cor, ordem }))
}

export function vestibularesIniciais(): Vestibular[] {
  // Datas em branco: o Ian preenche quando os editais saírem.
  return VESTIBULARES_INICIAIS.map((nome) => ({ ...novaBase(), nome, dataProva: null, ativo: true }))
}

export async function semear(tx: Transaction) {
  await tx.table('disciplinas').bulkAdd(disciplinasIniciais())
  await tx.table('vestibulares').bulkAdd(vestibularesIniciais())
}
