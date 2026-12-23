// Monta a fila de revisão do dia. Lógica pura, sem banco, para poder testar.
import type { ItemAgenda } from '../../db/types'

export interface EntradaFila {
  itens: ItemAgenda[]
  /** cartões novos já começados hoje */
  novosFeitosHoje: number
  limiteNovos: number
  fimDoDia: number
  /** ordem de chegada dos novos (criadoEm do cartão) */
  criadoEm: (item: ItemAgenda) => number
}

export interface Fila {
  /** aprendendo, reaprendendo e revisões que vencem até o fim do dia de estudo */
  vencidos: ItemAgenda[]
  /** cartões e erros novos liberados hoje */
  novos: ItemAgenda[]
}

export function montarFila(e: EntradaFila): Fila {
  const vencidos: ItemAgenda[] = []
  const novosCartoes: ItemAgenda[] = []
  const novosErros: ItemAgenda[] = []
  for (const it of e.itens) {
    if (it.excluidoEm != null) continue
    if (it.fsrs.state === 0) {
      if (it.itemTipo === 'cartao') novosCartoes.push(it)
      else novosErros.push(it)
    } else if (it.due <= e.fimDoDia) {
      vencidos.push(it)
    }
  }
  vencidos.sort((a, b) => a.due - b.due)
  novosCartoes.sort((a, b) => e.criadoEm(a) - e.criadoEm(b))
  novosErros.sort((a, b) => e.criadoEm(a) - e.criadoEm(b))
  const restantes = Math.max(0, e.limiteNovos - e.novosFeitosHoje)
  // Erros novos não entram no limite: o caderno de erros é prioridade.
  return { vencidos, novos: [...novosErros, ...novosCartoes.slice(0, restantes)] }
}

/**
 * Escolhe o próximo item da sessão: primeiro o que já venceu (mais antigo antes),
 * depois os novos, e por último os que ainda vão vencer hoje (passos de aprendizagem).
 */
export function proximoItem(fila: Fila, agora: number): ItemAgenda | null {
  const jaVencidos = fila.vencidos.filter((i) => i.due <= agora)
  if (jaVencidos.length) return jaVencidos[0]
  if (fila.novos.length) return fila.novos[0]
  return fila.vencidos[0] ?? null
}

export function totalFila(f: Fila) {
  return f.vencidos.length + f.novos.length
}
