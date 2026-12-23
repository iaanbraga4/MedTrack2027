import type { MedTrackDB } from '../db/db'
import { PERFIL_VAZIO, type Perfil } from './perfil'

export interface Ajustes {
  tema: 'escuro' | 'claro'
  /** tamanho da fonte em % (85 a 140) */
  fonte: number
  retencao: number
  novosPorDia: number
  ultimoExport: number | null
  /** questão errada já vira registro no caderno de erros */
  erroAutomatico: boolean
  /** textos da ficha do aluno escritos pelo Ian */
  perfil: Perfil
  /** modelo do Claude usado nos botões de IA (a chave fica fora do banco) */
  modeloIA: string
}

export const AJUSTES_PADRAO: Ajustes = {
  tema: 'escuro',
  fonte: 100,
  retencao: 0.9,
  novosPorDia: 20,
  ultimoExport: null,
  erroAutomatico: true,
  perfil: PERFIL_VAZIO,
  modeloIA: 'claude-opus-5-6',
}

export async function lerAjustes(db: MedTrackDB): Promise<Ajustes> {
  const linhas = await db.ajustes.toArray()
  const a: Record<string, unknown> = { ...AJUSTES_PADRAO }
  for (const l of linhas) if (l.chave in AJUSTES_PADRAO) a[l.chave] = l.valor
  return a as unknown as Ajustes
}

export async function salvarAjuste<K extends keyof Ajustes>(db: MedTrackDB, chave: K, valor: Ajustes[K]) {
  await db.ajustes.put({ chave, valor, atualizadoEm: Date.now() })
}

/** Lembrete semanal de exportar o backup. */
export function precisaLembreteBackup(a: Ajustes, temDados: boolean, agora: number): boolean {
  if (!temDados) return false
  if (a.ultimoExport == null) return true
  return agora - a.ultimoExport > 7 * 24 * 3_600_000
}
