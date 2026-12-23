import type { Base } from './types'

export function novoId(): string {
  return crypto.randomUUID()
}

export function novaBase(agora = Date.now()): Base {
  return { id: novoId(), criadoEm: agora, atualizadoEm: agora, excluidoEm: null }
}

export function ativo<T extends { excluidoEm: number | null }>(r: T): boolean {
  return r.excluidoEm == null
}
