import { describe, expect, it } from 'vitest'
import { chaveDia, diasAte, fimDoDiaDeEstudo, inicioDoDiaDeEstudo } from './tempo'

// São Paulo = UTC-3 (sem horário de verão desde 2019)
const sp = (iso: string) => Date.parse(iso + '-03:00')

describe('dia de estudo (vira às 4h de São Paulo)', () => {
  it('à 1h da manhã ainda conta como o dia anterior', () => {
    expect(chaveDia(sp('2027-03-10T01:00:00'))).toBe('2027-03-09')
  })
  it('às 4h já é o novo dia', () => {
    expect(chaveDia(sp('2027-03-10T04:00:00'))).toBe('2027-03-10')
  })
  it('fim do dia é a próxima virada às 4h', () => {
    expect(fimDoDiaDeEstudo(sp('2027-03-10T15:00:00'))).toBe(sp('2027-03-11T04:00:00'))
    expect(fimDoDiaDeEstudo(sp('2027-03-10T02:00:00'))).toBe(sp('2027-03-10T04:00:00'))
    expect(inicioDoDiaDeEstudo(sp('2027-03-10T15:00:00'))).toBe(sp('2027-03-10T04:00:00'))
  })
  it('conta os dias até a prova', () => {
    expect(diasAte('2027-11-07', sp('2027-11-01T10:00:00'))).toBe(6)
    expect(diasAte('2027-11-07', sp('2027-11-07T10:00:00'))).toBe(0)
  })
})
