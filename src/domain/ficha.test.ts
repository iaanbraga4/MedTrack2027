import { describe, expect, it } from 'vitest'
import type { Assunto, Disciplina, Erro, Questao, Redacao, Tentativa, Vestibular, BlocoCronograma } from '../db/types'
import { fichaMarkdown, montarFicha, pacoteParaIA, PERFIL_VAZIO, type DadosFicha } from './ficha'
import { gradeDaBanca } from './escrita'

const sp = (iso: string) => Date.parse(iso + '-03:00')
const DIA = 86_400_000
const agora = sp('2027-03-17T12:00:00')
const base = { criadoEm: 0, atualizadoEm: 0, excluidoEm: null }

const bio: Disciplina = { ...base, id: 'bio', nome: 'Biologia', cor: '', ordem: 0 }
const qui: Disciplina = { ...base, id: 'qui', nome: 'Química', cor: '', ordem: 1 }
const cito: Assunto = { ...base, id: 'cito', disciplinaId: 'bio', paiId: null, nome: 'Citologia', ordem: 0 }
const fuvest: Vestibular = { ...base, id: 'v1', nome: 'FUVEST', dataProva: '2027-11-21', ativo: true }
const enem: Vestibular = { ...base, id: 'v2', nome: 'ENEM', dataProva: null, ativo: true }

function questao(id: string, disc: string, assunto: string | null): Questao {
  return {
    ...base, id, enunciado: `Enunciado ${id} | com barra`, imagens: [], tipo: 'objetiva', alternativas: [{ letra: 'A', texto: 'sim' }, { letra: 'B', texto: 'não' }],
    gabarito: 'A', respostaEsperada: '', resolucao: '', origem: { tipo: 'oficial', banca: 'FUVEST', instituicao: 'USP', ano: '2024', referencia: '' },
    disciplinaId: disc, assuntoId: assunto, dificuldade: 2, tags: [],
  }
}
function tentativa(q: string, dias: number, resultado: Tentativa['resultado']): Tentativa {
  return { ...base, id: `${q}-${dias}-${resultado}`, questaoId: q, simuladoId: null, resposta: 'A', resultado, tempoMs: 120_000, confianca: 2, respondidaEm: agora - dias * DIA, erroId: null }
}
function erro(id: string, dias: number, tipo: Erro['tipoErro'], questaoId: string | null = null): Erro {
  return {
    ...base, id, criadoEm: agora - dias * DIA, disciplinaId: 'bio', assuntoId: 'cito', origem: { tipo: 'oficial', banca: 'FUVEST', instituicao: 'USP', ano: '2024', referencia: '' },
    questaoId, tipoErro: tipo, raciocinioIncorreto: 'Achei que era X', raciocinioCorreto: 'É Y porque Z', estrategia: 'Ler o comando', cartaoIds: [],
  }
}

function dados(extra: Partial<DadosFicha> = {}): DadosFicha {
  const qs = [questao('q1', 'bio', 'cito'), questao('q2', 'bio', 'cito'), questao('q3', 'qui', null)]
  return {
    perfil: { ...PERFIL_VAZIO, meta: 'Medicina numa pública', dificuldades: 'Cálculo estequiométrico' },
    disciplinas: [qui, bio], assuntos: [cito], vestibulares: [enem, fuvest],
    cartoes: [], revisoes: [], erros: [], questoes: qs,
    tentativas: [tentativa('q1', 1, 'errada'), tentativa('q2', 2, 'errada'), tentativa('q1', 3, 'certa'), tentativa('q2', 5, 'errada'), tentativa('q3', 1, 'certa')],
    simulados: [], blocos: [], sessoes: [], redacoes: [], discursivas: [],
    ...extra,
  }
}

describe('ficha do aluno', () => {
  it('provas em ordem de data, sem data no fim', () => {
    const f = montarFicha(dados(), agora)
    expect(f.provas.map((p) => p.nome)).toEqual(['FUVEST', 'ENEM'])
    expect(f.provas[0].dias).toBeGreaterThan(200)
  })

  it('nível por disciplina pelo acerto recente, e assunto fraco aparece', () => {
    const f = montarFicha(dados(), agora)
    const b = f.disciplinas.find((d) => d.nome === 'Biologia')!
    expect(b.respostas90).toBe(4)
    expect(b.nivel).toBe('fraco')
    expect(f.disciplinas.find((d) => d.nome === 'Química')!.nivel).toBe('sem dados') // 1 resposta só
    expect(f.assuntos.fracos[0]).toMatch(/^Biologia › Citologia \(\d+%\)$/)
  })

  it('padrões de erro dos últimos 90 dias e alerta de tipo repetido', () => {
    const erros = [erro('e1', 1, 'interpretação'), erro('e2', 2, 'interpretação'), erro('e3', 3, 'interpretação'), erro('e4', 100, 'cálculo')]
    const f = montarFicha(dados({ erros }), agora)
    expect(f.erros.total90).toBe(3)
    expect(f.erros.tipos).toEqual([{ tipo: 'interpretação', n: 3 }])
    expect(f.alertas.some((a) => a.includes('3 erros de interpretação'))).toBe(true)
  })

  it('redação: média das últimas e critério mais fraco', () => {
    const r = (data: string, c4: number): Redacao => ({
      ...base, id: data, tema: 'T', banca: 'ENEM', bancaNome: '', data, criterios: gradeDaBanca('ENEM'),
      notas: { c1: 160, c2: 160, c3: 160, c4, c5: 160 }, zerada: false, motivoZero: '', problemas: ['tese fraca'], comentario: '', corrigidaPor: 'professor', texto: '',
    })
    const f = montarFicha(dados({ redacoes: [r('2027-02-01', 80), r('2027-03-01', 120)] }), agora)
    expect(f.redacao[0].banca).toBe('ENEM')
    expect(f.redacao[0].mediaUltimas).toBe('740 de 1000') // 720 e 760
    expect(f.redacao[0].criterioFraco).toMatch(/Competência 4/)
    expect(f.redacao[0].problemas[0]).toBe('tese fraca (2 de 2)')
  })

  it('cronograma e tempo semanal', () => {
    const blocos: BlocoCronograma[] = [{ ...base, id: 'b1', diaSemana: 0, inicio: '07:00', fim: '08:30', disciplinaId: 'bio', assuntoId: null, atividade: 'teoria', nota: '' }]
    const sessoes = [{ ...base, id: 's1', disciplinaId: 'bio', assuntoId: null, atividade: 'teoria' as const, modo: 'livre' as const, inicio: agora - DIA, fim: agora - DIA + 3_600_000, duracaoMs: 4 * 3_600_000, blocoId: null }]
    const f = montarFicha(dados({ blocos, sessoes }), agora)
    expect(f.rotina.cronograma).toEqual(['Segunda: 07:00 a 08:30 Biologia (teoria)'])
    expect(f.disciplinas.find((d) => d.nome === 'Biologia')!.minutosSemana).toBeGreaterThanOrEqual(60)
    expect(f.rotina.sequencia).toBe(3) // estudou ontem, anteontem e 3 dias atrás
  })

  it('Markdown com seções, textos do perfil e tabela sem quebrar com barras', () => {
    const md = fichaMarkdown(montarFicha(dados({ disciplinas: [{ ...bio, nome: 'Bio | Geral' }] }), agora))
    expect(md.startsWith('# Ficha do aluno')).toBe(true)
    for (const s of ['## Objetivo', '## Prioridades', '## Nível por disciplina', '## Rotina', '## Dificuldades', '## Padrões de erro', '## Redação']) expect(md).toContain(s)
    expect(md).toContain('Medicina numa pública')
    expect(md).toContain('Cálculo estequiométrico')
    expect(md).toContain('_(não preenchido)_')
    expect(md).toContain('| Bio \\| Geral |')
    expect(md).toContain('FUVEST: 21/11/2027')
    expect(md).toContain('ENEM: data não preenchida')
  })

  it('pacote para IA traz a ficha e os erros recentes com a questão', () => {
    const d = dados({ erros: [erro('e1', 1, 'distração', 'q1'), erro('e2', 2, 'cálculo')] })
    const txt = pacoteParaIA(montarFicha(d, agora), d.erros, d.questoes, () => 'Biologia › Citologia', 1)
    expect(txt).toContain('# Ficha do aluno')
    expect(txt).toContain('## Erros recentes (1)')
    expect(txt).toContain('Enunciado q1')
    expect(txt).toContain('A) sim')
    expect(txt).toContain('Meu raciocínio: Achei que era X')
    expect(txt).not.toContain('(cálculo)')
  })
})
