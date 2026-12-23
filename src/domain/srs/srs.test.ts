import { describe, expect, it } from 'vitest'
import { avaliar, estadoNovo, formatarIntervalo, previsoes, type OpcoesSrs } from './srs'

const o: OpcoesSrs = { retencao: 0.9, intervaloMaximoDias: 180, fuzz: false }
const t0 = Date.parse('2027-02-01T12:00:00-03:00')
const MIN = 60_000
const DIA = 86_400_000

describe('agenda FSRS', () => {
  it('cartão novo começa como novo e vence agora', () => {
    const e = estadoNovo(t0)
    expect(e.state).toBe(0)
    expect(e.due).toBe(t0)
    expect(e.reps).toBe(0)
  })

  it('cada nota dá um intervalo maior que a anterior', () => {
    const p = previsoes(estadoNovo(t0), t0, o)
    expect(p[1]).toBeLessThan(p[2])
    expect(p[2]).toBeLessThan(p[3])
    expect(p[3]).toBeLessThan(p[4])
  })

  it('"Errei" num cartão novo volta em poucos minutos', () => {
    const e = avaliar(estadoNovo(t0), 1, t0, o)
    expect(e.state).toBe(1) // aprendendo
    expect(e.due - t0).toBeLessThanOrEqual(10 * MIN)
  })

  it('"Fácil" num cartão novo vai direto para revisão em dias', () => {
    const e = avaliar(estadoNovo(t0), 4, t0, o)
    expect(e.state).toBe(2)
    expect(e.due - t0).toBeGreaterThanOrEqual(DIA)
  })

  it('acertos seguidos aumentam o intervalo', () => {
    let e = avaliar(estadoNovo(t0), 4, t0, o)
    let agora = e.due
    const i1 = e.scheduled_days
    e = avaliar(e, 3, agora, o)
    agora = e.due
    const i2 = e.scheduled_days
    e = avaliar(e, 3, agora, o)
    expect(i2).toBeGreaterThan(i1)
    expect(e.scheduled_days).toBeGreaterThan(i2)
  })

  it('lapso: errar um cartão maduro conta lapso e volta para reaprender', () => {
    let e = avaliar(estadoNovo(t0), 4, t0, o)
    e = avaliar(e, 3, e.due, o)
    const antes = e
    e = avaliar(e, 1, antes.due, o)
    expect(e.lapses).toBe(1)
    expect(e.state).toBe(3) // reaprendendo
    expect(e.due - antes.due).toBeLessThan(DIA)
  })

  it('nunca passa do intervalo máximo de 180 dias', () => {
    let e = avaliar(estadoNovo(t0), 4, t0, o)
    for (let i = 0; i < 15; i++) e = avaliar(e, 4, e.due, o)
    expect(e.scheduled_days).toBeLessThanOrEqual(180)
  })

  it('formata intervalos para os botões', () => {
    expect(formatarIntervalo(MIN)).toBe('1 min')
    expect(formatarIntervalo(10 * MIN)).toBe('10 min')
    expect(formatarIntervalo(3 * 3_600_000)).toBe('3 h')
    expect(formatarIntervalo(4 * DIA)).toBe('4 d')
    expect(formatarIntervalo(90 * DIA)).toBe('3 m')
  })
})
