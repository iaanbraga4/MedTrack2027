import { describe, expect, it } from 'vitest'
import type { Assunto, Cartao, Erro, Questao, RegistroRevisao, Tentativa, Vestibular } from '../db/types'
import {
  alertas, diasEstudados, inicioSemana, mapaDominio, montarEventos, nivelDe, padroesDeErro, questaoDoVestibular,
  sequencia, serieSemanal, taxaPor, tempoContraProva, tempoSemanaPorDisciplina, type Evento,
} from './estatisticas'

const sp = (iso: string) => Date.parse(iso + '-03:00')
const DIA = 86_400_000
const base = { criadoEm: 0, atualizadoEm: 0, excluidoEm: null }
const agora = sp('2027-03-17T12:00:00') // quarta-feira

function ev(dias: number, valor: number, extra: Partial<Evento> = {}): Evento {
  return { quando: agora - dias * DIA, tipo: 'questao', disciplinaId: 'bio', assuntoId: 'cito', valor, banca: 'FUVEST', instituicao: 'USP', tempoMs: 60_000, ...extra }
}

describe('eventos', () => {
  it('junta tentativas de questões e revisões de cartões, sem contar a primeira vez do cartão novo', () => {
    const q = { ...base, id: 'q1', disciplinaId: 'bio', assuntoId: 'a1', origem: { tipo: 'oficial', banca: 'ENEM', instituicao: '', ano: '', referencia: '' } } as unknown as Questao
    const c = { ...base, id: 'c1', disciplinaId: 'qui', assuntoId: null } as unknown as Cartao
    const t = { ...base, id: 't1', questaoId: 'q1', resultado: 'parcial', respondidaEm: 10, tempoMs: 5 } as unknown as Tentativa
    const r1 = { ...base, id: 'r1', itemTipo: 'cartao', itemId: 'c1', nota: 3, revisadoEm: 20, duracaoMs: 4, estadoAntes: 0 } as RegistroRevisao
    const r2 = { ...r1, id: 'r2', nota: 1, revisadoEm: 30, estadoAntes: 2 } as RegistroRevisao
    const e = montarEventos([t], new Map([['q1', q]]), [r1, r2], new Map([['c1', c]]))
    expect(e.map((x) => [x.tipo, x.valor, x.disciplinaId])).toEqual([['questao', 0.5, 'bio'], ['cartao', 0, 'qui']])
    expect(montarEventos([t], new Map([['q1', q]]), [r1, r2], new Map([['c1', c]]), { incluirCartaoNovo: true })).toHaveLength(3)
  })

  it('calcula a taxa por chave', () => {
    const t = taxaPor([ev(1, 1), ev(1, 0), ev(1, 0.5, { banca: 'VUNESP' })], (e) => e.banca)
    expect(t).toEqual([
      { chave: 'FUVEST', total: 2, acertos: 1, taxa: 0.5 },
      { chave: 'VUNESP', total: 1, acertos: 0.5, taxa: 0.5 },
    ])
  })
})

describe('semanas', () => {
  it('semana começa na segunda (dia de estudo de São Paulo)', () => {
    expect(inicioSemana(sp('2027-03-17T12:00:00'))).toBe('2027-03-15')
    expect(inicioSemana(sp('2027-03-15T02:00:00'))).toBe('2027-03-08') // 2h da segunda ainda é domingo
    expect(inicioSemana(sp('2027-03-21T23:00:00'))).toBe('2027-03-15')
  })

  it('série das últimas semanas com taxa e semanas vazias', () => {
    const s = serieSemanal([ev(0, 1), ev(1, 0), ev(8, 1)], agora, 3)
    expect(s).toEqual([
      { semana: '2027-03-01', total: 0, taxa: null },
      { semana: '2027-03-08', total: 1, taxa: 1 },
      { semana: '2027-03-15', total: 2, taxa: 0.5 },
    ])
  })
})

describe('mapa de domínio', () => {
  const assuntos = new Map<string, Assunto>([
    ['cito', { ...base, id: 'cito', disciplinaId: 'bio', paiId: null, nome: 'Citologia', ordem: 0 }],
    ['mito', { ...base, id: 'mito', disciplinaId: 'bio', paiId: 'cito', nome: 'Mitocôndria', ordem: 0 }],
  ])

  it('classifica por limites', () => {
    expect(nivelDe(1, 2)).toBe('sem dados')
    expect(nivelDe(0.5, 5)).toBe('fraco')
    expect(nivelDe(0.7, 5)).toBe('em progresso')
    expect(nivelDe(0.9, 5)).toBe('dominado')
  })

  it('subassunto conta no assunto pai, e o recente pesa mais que o antigo', () => {
    // errou muito há 60 dias, acertou tudo esta semana
    const eventos = [...Array(6)].map(() => ev(60, 0, { assuntoId: 'mito' })).concat([...Array(4)].map(() => ev(1, 1)))
    const d = mapaDominio(eventos, assuntos, agora).get('cito')!
    expect(d.eventos).toBe(10)
    expect(d.nota).toBeGreaterThan(0.85)
    expect(d.nivel).toBe('dominado')
    // a média simples seria 40%
  })

  it('ignora eventos de mais de 90 dias e pede evidência mínima', () => {
    expect(mapaDominio([ev(100, 1), ev(100, 1), ev(100, 1)], assuntos, agora).size).toBe(0)
    expect(mapaDominio([ev(1, 1), ev(1, 1)], assuntos, agora).get('cito')!.nivel).toBe('sem dados')
    expect(mapaDominio([ev(1, 0), ev(1, 0), ev(1, 1), ev(1, 0)], assuntos, agora).get('cito')!.nivel).toBe('fraco')
  })
})

describe('painel', () => {
  const rev = (quando: number) => ({ ...base, id: String(quando), revisadoEm: quando }) as RegistroRevisao

  it('sequência de dias, contando ontem se ainda não estudou hoje', () => {
    const dias = diasEstudados([rev(agora - DIA), rev(agora - 2 * DIA), rev(agora - 4 * DIA)], [])
    expect(sequencia(dias, agora)).toEqual({ dias: 2, estudouHoje: false })
    dias.add('2027-03-17')
    expect(sequencia(dias, agora)).toEqual({ dias: 3, estudouHoje: true })
    expect(sequencia(new Set(), agora).dias).toBe(0)
  })

  it('tempo da semana por disciplina, só dos últimos 7 dias', () => {
    const t = tempoSemanaPorDisciplina([ev(0, 1), ev(3, 0, { disciplinaId: 'qui', tempoMs: 120_000 }), ev(10, 1)], agora)
    expect(t.map((x) => [x.chave, x.total])).toEqual([['qui', 120_000], ['bio', 60_000]])
  })

  it('alerta de disciplina parada e de padrão de erro', () => {
    const erro = (tipo: string, d: string, dias: number) => ({ ...base, id: tipo + dias, criadoEm: agora - dias * DIA, disciplinaId: d, tipoErro: tipo }) as unknown as Erro
    const a = alertas({
      eventos: [ev(1, 1), ev(12, 1, { disciplinaId: 'fis' })],
      erros: [erro('cálculo', 'qui', 1), erro('cálculo', 'qui', 5), erro('cálculo', 'qui', 20), erro('cálculo', 'qui', 40), erro('distração', 'bio', 2)],
      disciplinasComConteudo: new Set(['bio', 'fis', 'mat']),
      nomeDisciplina: (id) => ({ bio: 'Biologia', fis: 'Física', mat: 'Matemática', qui: 'Química' })[id] ?? id,
      agora,
    })
    expect(a.map((x) => x.texto)).toEqual([
      'Física: 12 dias sem estudar',
      'Matemática: você tem material cadastrado, mas ainda não estudou',
      '3 erros de cálculo em Química nos últimos 30 dias',
    ])
  })

  it('sem estudo na semana, não alerta disciplinas paradas', () => {
    expect(alertas({ eventos: [ev(20, 1)], erros: [], disciplinasComConteudo: new Set(['mat']), nomeDisciplina: (x) => x, agora })).toEqual([])
  })
})

describe('tempo de prova', () => {
  const v = (nome: string, min: number | null): Vestibular => ({ ...base, id: nome, nome, dataProva: null, ativo: true, minutosPorQuestao: min })
  it('liga a questão ao vestibular pela banca ou instituição', () => {
    expect(questaoDoVestibular({ banca: 'VUNESP', instituicao: '' }, v('UNESP (VUNESP)', 3))).toBe(true)
    expect(questaoDoVestibular({ banca: 'ENEM', instituicao: '' }, v('ENEM (SiSU)', 3))).toBe(true)
    expect(questaoDoVestibular({ banca: 'Comvest', instituicao: 'Unicamp' }, v('UNICAMP', 3))).toBe(true)
    expect(questaoDoVestibular({ banca: 'FUVEST', instituicao: 'USP' }, v('UNIFESP', 3))).toBe(false)
  })
  it('compara o tempo médio com o tempo da prova configurado', () => {
    const r = tempoContraProva([ev(1, 1, { tempoMs: 120_000 }), ev(1, 1, { tempoMs: 240_000 }), ev(1, 1, { tipo: 'cartao', tempoMs: 1 })], [v('FUVEST', 3), v('UERJ', null), v('ENEM (SiSU)', 3)])
    expect(r).toEqual([
      { vestibularId: 'FUVEST', nome: 'FUVEST', disponivelMs: 180_000, medioMs: 180_000, questoes: 2 },
      { vestibularId: 'ENEM (SiSU)', nome: 'ENEM (SiSU)', disponivelMs: 180_000, medioMs: null, questoes: 0 },
    ])
  })
})

describe('padrões de erro', () => {
  it('conta tipos no geral e por disciplina', () => {
    const e = (tipo: string, d: string) => ({ ...base, id: tipo + d + Math.random(), disciplinaId: d, tipoErro: tipo }) as unknown as Erro
    const p = padroesDeErro([e('cálculo', 'qui'), e('cálculo', 'qui'), e('distração', 'bio'), e('cálculo', 'bio')])
    expect(p.total).toBe(4)
    expect(p.geral[0]).toEqual({ tipo: 'cálculo', n: 3 })
    expect(p.porDisciplina[0]).toMatchObject({ disciplinaId: 'qui', total: 2 })
  })
})
