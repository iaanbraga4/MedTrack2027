import { beforeEach, describe, expect, it } from 'vitest'
import { MedTrackDB } from '../db/db'
import type { BlocoCronograma, SessaoEstudo } from '../db/types'
import type { Evento } from './estatisticas'
import {
  blocosDoDia, cicloDeRevisoes, diaSemanaDeEstudo, diasDeAtraso, distribuicaoSugerida, duracaoBlocoMin, marcarRevisaoFeita,
  minutosPorDisciplina, revisoesDeHoje, salvarSessao, sobrepostos, tempoSemanaComSessoes, validarBloco,
} from './plano'
import { atualizar, comecarFoco, comecarPausa, decorridoFase, focoEfetivo, iniciarTimer, pausar, restanteFase, retomar, type ConfigTimer } from './timer'

const sp = (iso: string) => Date.parse(iso + '-03:00')
const MIN = 60_000
const base = { criadoEm: 0, atualizadoEm: 0, excluidoEm: null }
const bloco = (id: string, diaSemana: number, inicio: string, fim: string, disciplinaId: string | null = 'bio'): BlocoCronograma =>
  ({ ...base, id, diaSemana, inicio, fim, disciplinaId, assuntoId: null, atividade: 'teoria', nota: '' })

describe('cronograma', () => {
  it('valida horários e disciplina', () => {
    expect(validarBloco({ inicio: '', fim: '09:00', disciplinaId: 'bio', atividade: 'teoria' })).toMatch(/horário/)
    expect(validarBloco({ inicio: '09:00', fim: '08:00', disciplinaId: 'bio', atividade: 'teoria' })).toMatch(/depois/)
    expect(validarBloco({ inicio: '08:00', fim: '09:00', disciplinaId: null, atividade: 'teoria' })).toMatch(/disciplina/)
    expect(validarBloco({ inicio: '08:00', fim: '09:00', disciplinaId: null, atividade: 'outro' })).toBeNull()
    expect(duracaoBlocoMin({ inicio: '08:15', fim: '09:45' })).toBe(90)
  })

  it('acha sobreposição no mesmo dia e ordena os blocos', () => {
    const todos = [bloco('a', 0, '08:00', '09:00'), bloco('b', 0, '08:30', '10:00'), bloco('c', 0, '09:00', '10:00'), bloco('d', 1, '08:00', '09:00')]
    expect(sobrepostos(todos[0], todos).map((b) => b.id)).toEqual(['b'])
    expect(sobrepostos(todos[2], todos).map((b) => b.id)).toEqual(['b'])
    expect(blocosDoDia(todos, 0).map((b) => b.id)).toEqual(['a', 'b', 'c'])
  })

  it('dia da semana do dia de estudo (segunda = 0, vira às 4h)', () => {
    expect(diaSemanaDeEstudo(sp('2027-03-15T10:00:00'))).toBe(0) // segunda
    expect(diaSemanaDeEstudo(sp('2027-03-15T02:00:00'))).toBe(6) // ainda domingo
    expect(diaSemanaDeEstudo(sp('2027-03-21T10:00:00'))).toBe(6)
  })

  it('soma minutos por disciplina', () => {
    const m = minutosPorDisciplina([bloco('a', 0, '08:00', '09:00'), bloco('b', 2, '14:00', '15:30'), bloco('c', 1, '08:00', '09:00', 'qui')])
    expect(m.get('bio')).toBe(150)
    expect(m.get('qui')).toBe(60)
  })

  it('distribuição sugerida dá mais tempo para o peso maior e para onde erra mais', () => {
    const d = distribuicaoSugerida(
      [{ id: 'bio', peso: 3 }, { id: 'mat', peso: 3 }, { id: 'fil', peso: 1 }, { id: 'ing', peso: 0 }],
      new Map([['bio', 0.9], ['mat', 0.4]]),
      600,
      new Map([['bio', 300]]),
    )
    expect(d.map((l) => l.disciplinaId)).toEqual(['mat', 'bio', 'fil']) // peso 0 sai
    // mat 3×1,6=4,8; bio 3×1,1=3,3; fil 1×1,5=1,5 (sem dados conta 50%) → soma 9,6
    expect(d[0].fracao).toBeCloseTo(0.5)
    expect(d[0].sugeridoMin).toBe(300)
    expect(d[1].noCronogramaMin).toBe(300)
    expect(d[2].taxa).toBeNull()
  })
})

describe('ciclo de revisões', () => {
  const agora = sp('2027-03-15T20:00:00')
  it('cria 24 horas, 7 dias e 30 dias a partir do dia de estudo', () => {
    const r = cicloDeRevisoes({ disciplinaId: 'bio', assuntoId: 'cito' }, 's1', [], agora)
    expect(r.map((x) => [x.etapa, x.vence])).toEqual([[1, '2027-03-16'], [2, '2027-03-22'], [3, '2027-04-14']])
  })

  it('não duplica enquanto houver ciclo em aberto do mesmo assunto', () => {
    const r = cicloDeRevisoes({ disciplinaId: 'bio', assuntoId: 'cito' }, 's1', [], agora)
    expect(cicloDeRevisoes({ disciplinaId: 'bio', assuntoId: 'cito' }, 's2', r, agora)).toEqual([])
    const feitas = r.map((x) => ({ ...x, feitaEm: 1 }))
    expect(cicloDeRevisoes({ disciplinaId: 'bio', assuntoId: 'cito' }, 's2', feitas, agora)).toHaveLength(3)
    expect(cicloDeRevisoes({ disciplinaId: 'bio', assuntoId: 'gen' }, 's2', r, agora)).toHaveLength(3)
  })

  it('lista as vencidas, a mais atrasada primeiro, e conta o atraso', () => {
    const r = cicloDeRevisoes({ disciplinaId: 'bio', assuntoId: 'cito' }, 's1', [], agora)
    const daqui8 = agora + 8 * 86_400_000
    const hoje = revisoesDeHoje(r, daqui8)
    expect(hoje.map((x) => x.etapa)).toEqual([1, 2])
    expect(diasDeAtraso(hoje[0], daqui8)).toBe(7)
    expect(revisoesDeHoje(r, agora)).toEqual([])
  })
})

describe('timer', () => {
  const cfg: ConfigTimer = { modo: 'pomodoro', focoMin: 25, pausaMin: 5, disciplinaId: 'bio', assuntoId: 'cito', atividade: 'teoria', blocoId: null }
  const t0 = 1_000_000

  it('Pomodoro: foco termina sozinho, conta o ciclo e a pausa não conta como estudo', () => {
    let e = iniciarTimer(cfg, t0)
    expect(restanteFase(e, t0 + 10 * MIN)).toBe(15 * MIN)
    e = atualizar(e, t0 + 26 * MIN)
    expect(e.fase).toBe('fimFoco')
    expect(e.ciclos).toBe(1)
    expect(focoEfetivo(e, t0 + 26 * MIN)).toBe(25 * MIN)
    e = comecarPausa(e, t0 + 27 * MIN)
    expect(focoEfetivo(e, t0 + 30 * MIN)).toBe(25 * MIN)
    e = atualizar(e, t0 + 33 * MIN)
    expect(e.fase).toBe('fimPausa')
    e = comecarFoco(e, t0 + 34 * MIN)
    expect(focoEfetivo(e, t0 + 44 * MIN)).toBe(35 * MIN)
  })

  it('pausa manual congela o tempo', () => {
    let e = iniciarTimer({ ...cfg, modo: 'livre' }, t0)
    e = pausar(e, t0 + 10 * MIN)
    expect(decorridoFase(e, t0 + 60 * MIN)).toBe(10 * MIN)
    e = retomar(e, t0 + 60 * MIN)
    expect(focoEfetivo(e, t0 + 65 * MIN)).toBe(15 * MIN)
    expect(restanteFase(e, t0)).toBeNull() // livre não tem fim
    expect(atualizar(e, t0 + 999 * MIN)).toBe(e)
  })

  it('fechar o app no meio do foco não passa do tempo do foco', () => {
    const e = iniciarTimer(cfg, t0)
    expect(focoEfetivo(e, t0 + 3 * 60 * MIN)).toBe(25 * MIN)
  })
})

describe('sessões e tempo da semana', () => {
  let db: MedTrackDB
  let n = 0
  beforeEach(async () => { n++; db = new MedTrackDB(`teste-plano-${n}`); await db.open() })

  it('salvar sessão de teoria agenda o ciclo; menos de 1 minuto não salva', async () => {
    const cfg: ConfigTimer = { modo: 'livre', focoMin: 25, pausaMin: 5, disciplinaId: 'bio', assuntoId: 'cito', atividade: 'teoria', blocoId: null }
    const t0 = sp('2027-03-15T20:00:00')
    expect(await salvarSessao(db, iniciarTimer(cfg, t0), t0 + 30_000, true)).toBeNull()
    const r = await salvarSessao(db, iniciarTimer(cfg, t0), t0 + 50 * MIN, true)
    expect(r?.sessao.duracaoMs).toBe(50 * MIN)
    expect(r?.revisoes).toBe(3)
    expect(await db.revisoesAssunto.count()).toBe(3)
    // segunda sessão do mesmo assunto com ciclo aberto não duplica
    expect((await salvarSessao(db, iniciarTimer(cfg, t0), t0 + 20 * MIN, true))?.revisoes).toBe(0)
    const primeira = (await db.revisoesAssunto.orderBy('vence').first())!
    await marcarRevisaoFeita(db, primeira.id)
    expect((await db.revisoesAssunto.get(primeira.id))!.feitaEm).not.toBeNull()
  })

  it('tempo da semana soma sessões e não conta duas vezes o que caiu dentro de uma sessão', () => {
    const agora = sp('2027-03-17T20:00:00')
    const sessao = { ...base, id: 's', disciplinaId: 'bio', assuntoId: null, atividade: 'questões', modo: 'livre', inicio: agora - 60 * MIN, fim: agora - 10 * MIN, duracaoMs: 50 * MIN, blocoId: null } as SessaoEstudo
    const ev = (quando: number, d: string): Evento => ({ quando, tipo: 'questao', disciplinaId: d, assuntoId: null, valor: 1, banca: '', instituicao: '', tempoMs: 2 * MIN })
    const t = tempoSemanaComSessoes([ev(agora - 30 * MIN, 'bio'), ev(agora - 5 * MIN, 'bio'), ev(agora - 3 * 60 * MIN, 'qui')], [sessao], agora)
    expect(t.map((x) => [x.chave, x.total])).toEqual([['bio', 52 * MIN], ['qui', 2 * MIN]])
  })
})
