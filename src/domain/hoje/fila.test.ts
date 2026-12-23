import { describe, expect, it } from 'vitest'
import type { ItemAgenda, ItemTipo } from '../../db/types'
import { estadoNovo } from '../srs/srs'
import { montarFila, proximoItem } from './fila'

const agora = 1_000_000_000
const fim = agora + 10 * 3_600_000

function item(id: string, tipo: ItemTipo, state: number, due: number): ItemAgenda {
  const fsrs = { ...estadoNovo(0), state, due }
  return { id, itemTipo: tipo, itemId: id, due, fsrs, criadoEm: Number(id.replace(/\D/g, '')) || 0, atualizadoEm: 0, excluidoEm: null }
}

describe('fila do dia', () => {
  const base = {
    novosFeitosHoje: 0,
    limiteNovos: 2,
    fimDoDia: fim,
    criadoEm: (i: ItemAgenda) => i.criadoEm,
  }

  it('inclui revisões que vencem até o fim do dia, em ordem de vencimento', () => {
    const f = montarFila({ ...base, itens: [item('r2', 'cartao', 2, agora + 3600), item('r1', 'cartao', 2, agora - 100), item('r3', 'cartao', 2, fim + 1)] })
    expect(f.vencidos.map((i) => i.id)).toEqual(['r1', 'r2'])
  })

  it('respeita o limite de cartões novos por dia, mas não limita erros novos', () => {
    const itens = [item('n1', 'cartao', 0, 0), item('n2', 'cartao', 0, 0), item('n3', 'cartao', 0, 0), item('e1', 'erro', 0, 0), item('e2', 'erro', 0, 0)]
    const f = montarFila({ ...base, itens })
    expect(f.novos.map((i) => i.id)).toEqual(['e1', 'e2', 'n1', 'n2'])
  })

  it('desconta os novos já feitos hoje', () => {
    const itens = [item('n1', 'cartao', 0, 0), item('n2', 'cartao', 0, 0)]
    expect(montarFila({ ...base, novosFeitosHoje: 1, itens }).novos).toHaveLength(1)
    expect(montarFila({ ...base, novosFeitosHoje: 5, itens }).novos).toHaveLength(0)
  })

  it('ignora itens excluídos', () => {
    const x = { ...item('r1', 'cartao', 2, agora - 1), excluidoEm: 5 }
    expect(montarFila({ ...base, itens: [x] }).vencidos).toHaveLength(0)
  })

  it('próximo item: vencido primeiro, depois novo, depois passo de aprendizagem futuro', () => {
    const futuro = item('l1', 'cartao', 1, agora + 600_000)
    const vencido = item('r1', 'cartao', 2, agora - 1)
    const novo = item('n1', 'cartao', 0, 0)
    expect(proximoItem({ vencidos: [vencido, futuro], novos: [novo] }, agora)?.id).toBe('r1')
    expect(proximoItem({ vencidos: [futuro], novos: [novo] }, agora)?.id).toBe('n1')
    expect(proximoItem({ vencidos: [futuro], novos: [] }, agora)?.id).toBe('l1')
    expect(proximoItem({ vencidos: [], novos: [] }, agora)).toBeNull()
  })
})
