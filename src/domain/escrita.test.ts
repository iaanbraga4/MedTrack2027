import { beforeEach, describe, expect, it } from 'vitest'
import { MedTrackDB } from '../db/db'
import type { CriterioRedacao, Redacao } from '../db/types'
import {
  evolucao, GRADES, gradeDaBanca, mediaDiscursivas, mediaPorCriterio, nomeBanca, notaTotal, recorrentes, salvarDiscursiva, salvarRedacao,
  validarCriterios, validarDiscursiva, validarRedacao, type DadosDiscursiva, type DadosRedacao,
} from './escrita'

const base = { id: '', criadoEm: 0, atualizadoEm: 0, excluidoEm: null }
function redacao(banca: Redacao['banca'], notas: Record<string, number>, data = '2027-02-01', extra: Partial<Redacao> = {}): Redacao {
  return {
    ...base, id: data + banca + JSON.stringify(notas), tema: 'Tema', banca, bancaNome: '', data, criterios: gradeDaBanca(banca, extra.criterios),
    notas, zerada: false, motivoZero: '', problemas: [], comentario: '', corrigidaPor: 'professor', texto: '', ...extra,
  }
}

describe('grades por banca', () => {
  it('ENEM: 5 competências de 0 a 200, total 1000', () => {
    expect(GRADES.ENEM.criterios).toHaveLength(5)
    const t = notaTotal(redacao('ENEM', { c1: 160, c2: 200, c3: 160, c4: 120, c5: 200 }))
    expect(t).toEqual({ pontos: 840, maximo: 1000, fracao: 0.84, completa: true })
  })

  it('FUVEST: níveis 1 a 4 com pesos 3, 2, 3, 2 (máximo 40)', () => {
    expect(GRADES.FUVEST.criterios.map((k) => k.peso)).toEqual([3, 2, 3, 2])
    const t = notaTotal(redacao('FUVEST', { f1: 4, f2: 3, f3: 3, f4: 2 }))
    expect(t.pontos).toBe(4 * 3 + 3 * 2 + 3 * 3 + 2 * 2)
    expect(t.maximo).toBe(40)
  })

  it('redação zerada vale 0 mesmo com notas', () => {
    expect(notaTotal(redacao('ENEM', { c1: 200 }, '2027-01-01', { zerada: true })).pontos).toBe(0)
  })

  it('outra banca usa os critérios que você montar', () => {
    const cs: CriterioRedacao[] = [{ id: 'x', nome: 'Argumentação', descricao: '', min: 0, max: 5, passo: 1, peso: 2 }]
    expect(validarCriterios([])).toMatch(/pelo menos um/)
    expect(validarCriterios([{ ...cs[0], max: 0 }])).toMatch(/máximo/)
    const r = redacao('OUTRA', { x: 4 }, '2027-01-01', { criterios: cs, bancaNome: 'Cursinho' })
    expect(notaTotal(r)).toMatchObject({ pontos: 8, maximo: 10 })
    expect(nomeBanca(r)).toBe('Cursinho')
  })
})

describe('validação', () => {
  it('pede tema, data, notas completas e dentro da escala', () => {
    const r = redacao('ENEM', {})
    expect(validarRedacao({ ...r, tema: '' })).toMatch(/tema/)
    expect(validarRedacao({ ...r, data: '' })).toMatch(/data/)
    expect(validarRedacao(r)).toMatch(/Competência 1/)
    expect(validarRedacao({ ...r, notas: { c1: 240, c2: 0, c3: 0, c4: 0, c5: 0 } })).toMatch(/0 a 200/)
    expect(validarRedacao({ ...r, notas: { c1: 200, c2: 0, c3: 0, c4: 0, c5: 0 } })).toBeNull()
    expect(validarRedacao({ ...r, zerada: true })).toBeNull()
    expect(validarRedacao({ ...r, banca: 'OUTRA', criterios: [] })).toMatch(/nome à banca/)
  })

  it('discursiva pede enunciado, origem e disciplina', () => {
    const d: DadosDiscursiva = {
      questaoId: null, enunciado: '', disciplinaId: null, assuntoId: null, data: '2027-01-01',
      origem: { tipo: 'oficial', banca: '', instituicao: '', ano: '', referencia: '' },
      minhaResposta: '', notaEstimada: 6, oQueFaltou: '', respostaIdeal: '', faltas: [],
    }
    expect(validarDiscursiva(d)).toMatch(/enunciado/)
    expect(validarDiscursiva({ ...d, enunciado: 'x' })).toMatch(/origem/)
    expect(validarDiscursiva({ ...d, enunciado: 'x', origem: { ...d.origem, banca: 'UNICAMP' } })).toMatch(/disciplina/)
    expect(validarDiscursiva({ ...d, enunciado: 'x', origem: { ...d.origem, banca: 'UNICAMP' }, disciplinaId: 'bio', notaEstimada: 11 })).toMatch(/0 a 10/)
    expect(validarDiscursiva({ ...d, enunciado: 'x', origem: { ...d.origem, banca: 'UNICAMP' }, disciplinaId: 'bio' })).toBeNull()
  })
})

describe('evolução e problemas recorrentes', () => {
  const lista = [
    redacao('ENEM', { c1: 120, c2: 120, c3: 120, c4: 120, c5: 80 }, '2027-02-01', { problemas: ['repertório fraco ou genérico', 'proposta de intervenção incompleta'] }),
    redacao('ENEM', { c1: 160, c2: 160, c3: 120, c4: 160, c5: 120 }, '2027-03-01', { problemas: ['proposta de intervenção incompleta'] }),
    redacao('FUVEST', { f1: 3, f2: 3, f3: 2, f4: 3 }, '2027-02-15', { problemas: ['coesão e conectivos', 'proposta de intervenção incompleta'] }),
  ]

  it('ordena por data e normaliza para comparar bancas', () => {
    const e = evolucao(lista)
    expect(e.map((x) => x.data)).toEqual(['2027-02-01', '2027-02-15', '2027-03-01'])
    expect(e[0].fracao).toBeCloseTo(0.56)
    expect(evolucao(lista, 'ENEM')).toHaveLength(2)
  })

  it('média por critério mostra onde perde ponto', () => {
    const m = mediaPorCriterio(lista, 'ENEM')
    expect(m.find((x) => x.criterio.id === 'c5')).toMatchObject({ media: 100, redacoes: 2 })
    expect(m.find((x) => x.criterio.id === 'c5')!.fracao).toBeCloseTo(0.5)
  })

  it('conta problemas nas últimas correções', () => {
    const r = recorrentes(lista.map((x) => x.problemas))
    expect(r[0]).toEqual({ problema: 'proposta de intervenção incompleta', vezes: 3, de: 3 })
    expect(recorrentes([['a', 'a', 'b']])).toEqual([{ problema: 'a', vezes: 1, de: 1 }, { problema: 'b', vezes: 1, de: 1 }])
  })
})

describe('banco', () => {
  let db: MedTrackDB
  let n = 0
  beforeEach(async () => { n++; db = new MedTrackDB(`teste-escrita-${n}`); await db.open() })

  it('salva e edita redação e discursiva, e calcula a média das discursivas', async () => {
    const { id: _i, criadoEm: _c, atualizadoEm: _a, excluidoEm: _e, ...dados } = redacao('ENEM', { c1: 200, c2: 200, c3: 200, c4: 200, c5: 200 })
    const id = await salvarRedacao(db, dados as DadosRedacao)
    await salvarRedacao(db, { ...(dados as DadosRedacao), tema: 'Novo tema' }, id)
    expect((await db.redacoes.get(id))!.tema).toBe('Novo tema')

    const d: DadosDiscursiva = {
      questaoId: null, enunciado: 'Explique a osmose', disciplinaId: 'bio', assuntoId: null, data: '2027-01-01',
      origem: { tipo: 'oficial', banca: 'UNICAMP', instituicao: '', ano: '2024', referencia: '' },
      minhaResposta: '...', notaEstimada: 6, oQueFaltou: 'citar membrana semipermeável', respostaIdeal: '...', faltas: ['faltou conceito-chave'],
    }
    await salvarDiscursiva(db, d)
    await salvarDiscursiva(db, { ...d, notaEstimada: 8 })
    expect(mediaDiscursivas(await db.discursivas.toArray())).toEqual([{ disciplinaId: 'bio', media: 7, n: 2 }])
  })
})
