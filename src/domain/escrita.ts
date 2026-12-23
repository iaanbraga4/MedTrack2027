// Discursivas e redação: grades de correção por banca, nota total, evolução e problemas recorrentes.
import type { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import type { BancaRedacao, CriterioRedacao, Discursiva, Redacao } from '../db/types'

export interface Grade {
  banca: BancaRedacao
  nome: string
  criterios: CriterioRedacao[]
  /** de onde veio a grade e o que conferir */
  fonte: string
  /** como o app soma (quando a banca não publica a conta) */
  conta: string
}

const c = (id: string, nome: string, descricao: string, min: number, max: number, passo: number, peso = 1): CriterioRedacao => ({ id, nome, descricao, min, max, passo, peso })

export const GRADES: Record<Exclude<BancaRedacao, 'OUTRA'>, Grade> = {
  ENEM: {
    banca: 'ENEM',
    nome: 'ENEM',
    criterios: [
      c('c1', 'Competência 1', 'Domínio da modalidade escrita formal da língua portuguesa', 0, 200, 40),
      c('c2', 'Competência 2', 'Compreender a proposta e aplicar conceitos das várias áreas para desenvolver o tema, no texto dissertativo-argumentativo', 0, 200, 40),
      c('c3', 'Competência 3', 'Selecionar, relacionar, organizar e interpretar informações e argumentos em defesa de um ponto de vista', 0, 200, 40),
      c('c4', 'Competência 4', 'Conhecimento dos mecanismos linguísticos necessários para a argumentação', 0, 200, 40),
      c('c5', 'Competência 5', 'Proposta de intervenção para o problema, respeitando os direitos humanos', 0, 200, 40),
    ],
    fonte: 'Cinco competências do INEP, de 0 a 200 cada (de 40 em 40), total de 1000.',
    conta: 'Soma das cinco competências (0 a 1000).',
  },
  FUVEST: {
    banca: 'FUVEST',
    nome: 'FUVEST',
    criterios: [
      c('f1', 'Tema, coletânea e autoria', 'Compreensão e desenvolvimento do tema, uso da coletânea e autoria', 1, 4, 1, 3),
      c('f2', 'Tipo e gênero', 'Compreensão e atendimento da proposta quanto à modalidade textual (tipo/gênero)', 1, 4, 1, 2),
      c('f3', 'Coesão, coerência e progressão', 'Recursos linguísticos (coesão e coerência) e progressão textual', 1, 4, 1, 3),
      c('f4', 'Correção e vocabulário', 'Correção gramatical, convenção da escrita e adequação vocabular', 1, 4, 1, 2),
    ],
    fonte: 'Critérios e pesos (3, 2, 3, 2) do documento da FUVEST para o Simulado de Redação 2027, níveis de 1 a 4. Zero: fuga ao tema, tipo/gênero não atendido ou cópia da coletânea. Confira no manual do vestibular.',
    conta: 'Soma ponderada dos níveis (10 a 40). A FUVEST não informa nesse documento como converte para a nota da prova.',
  },
  VUNESP: {
    banca: 'VUNESP',
    nome: 'VUNESP (UNESP e outras)',
    criterios: [
      c('v1', 'A) Tema', 'Desenvolvimento do tema proposto', 0, 10, 0.5),
      c('v2', 'B) Estrutura', 'Gênero/tipo de texto e coerência: estrutura argumentativa, ponto de vista claro, autonomia do texto', 0, 10, 0.5),
      c('v3', 'C) Expressão', 'Coesão e modalidade: mecanismos de coesão e norma-padrão', 0, 10, 0.5),
    ],
    fonte: 'Os três critérios (Tema, Estrutura, Expressão) vêm de um anexo da VUNESP. O material não traz a pontuação de cada critério, então o app usa de 0 a 10 em cada um.',
    conta: 'Soma dos três critérios na escala do app (0 a 30).',
  },
  UERJ: {
    banca: 'UERJ',
    nome: 'UERJ',
    criterios: [c('u1', 'Nota da redação', 'A redação vale 20 pontos no Exame Discursivo', 0, 20, 0.5)],
    fonte: 'O edital da UERJ informa que a redação vale 20 pontos, mas não detalha critérios. Se o seu professor usa uma grade, escolha "Outra banca" e monte os critérios.',
    conta: 'Nota única de 0 a 20.',
  },
}

export const PROBLEMAS_REDACAO = [
  'fuga parcial ao tema', 'repertório fraco ou genérico', 'argumentação superficial', 'tese pouco clara',
  'proposta de intervenção incompleta', 'coesão e conectivos', 'desvios gramaticais', 'paragrafação',
  'conclusão fraca', 'cópia da coletânea', 'tempo ou texto curto', 'letra ou legibilidade',
]

export const FALTAS_DISCURSIVA = [
  'faltou conceito-chave', 'resposta incompleta', 'erro conceitual', 'não usou o termo técnico',
  'não relacionou com o texto ou a figura', 'cálculo ou unidade', 'não respondeu o que foi pedido', 'organização da resposta',
]

export function gradeDaBanca(banca: BancaRedacao, criteriosOutra: CriterioRedacao[] = []): CriterioRedacao[] {
  return banca === 'OUTRA' ? criteriosOutra : GRADES[banca].criterios
}

export interface Total {
  pontos: number
  maximo: number
  /** 0 a 1 em relação ao máximo da grade (para comparar bancas diferentes) */
  fracao: number
  completa: boolean
}

export function notaTotal(r: Pick<Redacao, 'criterios' | 'notas' | 'zerada'>): Total {
  const maximo = r.criterios.reduce((s, k) => s + k.max * k.peso, 0)
  const completa = r.criterios.every((k) => typeof r.notas[k.id] === 'number')
  if (r.zerada) return { pontos: 0, maximo, fracao: 0, completa: true }
  const pontos = r.criterios.reduce((s, k) => s + (r.notas[k.id] ?? 0) * k.peso, 0)
  return { pontos, maximo, fracao: maximo ? pontos / maximo : 0, completa }
}

export function validarCriterios(cs: CriterioRedacao[]): string | null {
  if (cs.length === 0) return 'Crie pelo menos um critério.'
  for (const k of cs) {
    if (!k.nome.trim()) return 'Dê nome a todos os critérios.'
    if (!(k.max > k.min)) return `No critério "${k.nome}", o máximo precisa ser maior que o mínimo.`
    if (!(k.peso > 0)) return `No critério "${k.nome}", o peso precisa ser maior que zero.`
  }
  return null
}

export function validarRedacao(r: Pick<Redacao, 'tema' | 'banca' | 'bancaNome' | 'criterios' | 'notas' | 'zerada' | 'data'>): string | null {
  if (!r.tema.trim()) return 'Escreva o tema da redação.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) return 'Informe a data.'
  if (r.banca === 'OUTRA' && !r.bancaNome.trim()) return 'Dê nome à banca.'
  const g = validarCriterios(r.criterios)
  if (g) return g
  if (r.zerada) return null
  for (const k of r.criterios) {
    const n = r.notas[k.id]
    if (typeof n !== 'number' || Number.isNaN(n)) return `Dê a nota de "${k.nome}".`
    if (n < k.min || n > k.max) return `A nota de "${k.nome}" vai de ${k.min} a ${k.max}.`
  }
  return null
}

export type DadosRedacao = Omit<Redacao, 'id' | 'criadoEm' | 'atualizadoEm' | 'excluidoEm'>

export async function salvarRedacao(db: MedTrackDB, d: DadosRedacao, id?: string): Promise<string> {
  if (id) {
    await db.redacoes.update(id, { ...d, atualizadoEm: Date.now() })
    return id
  }
  const r: Redacao = { ...novaBase(), ...d }
  await db.redacoes.add(r)
  return r.id
}

export function nomeBanca(r: Pick<Redacao, 'banca' | 'bancaNome'>) {
  return r.banca === 'OUTRA' ? r.bancaNome.trim() || 'Outra' : GRADES[r.banca].nome
}

export interface PontoEvolucao {
  id: string
  data: string
  banca: string
  pontos: number
  maximo: number
  fracao: number
}

/** Notas em ordem de data, para o gráfico de evolução. */
export function evolucao(redacoes: Redacao[], banca?: string): PontoEvolucao[] {
  return redacoes
    .filter((r) => r.excluidoEm == null && (!banca || nomeBanca(r) === banca))
    .map((r) => ({ id: r.id, data: r.data, banca: nomeBanca(r), ...notaTotal(r) }))
    .sort((a, b) => a.data.localeCompare(b.data))
}

/** Média por critério das últimas n redações de uma banca (mostra onde você perde ponto). */
export function mediaPorCriterio(redacoes: Redacao[], banca: BancaRedacao, n = 5) {
  const ultimas = redacoes
    .filter((r) => r.excluidoEm == null && r.banca === banca && !r.zerada)
    .sort((a, b) => b.data.localeCompare(a.data))
    .slice(0, n)
  const grade = banca === 'OUTRA' ? [] : GRADES[banca].criterios
  return grade.map((k) => {
    const notas = ultimas.map((r) => r.notas[k.id]).filter((x): x is number => typeof x === 'number')
    const media = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null
    return { criterio: k, media, fracao: media == null ? null : (media - k.min) / (k.max - k.min), redacoes: notas.length }
  })
}

/** Problemas que mais aparecem nas últimas n correções (redações ou discursivas). */
export function recorrentes(listas: string[][], n = 10): { problema: string; vezes: number; de: number }[] {
  const recentes = listas.slice(-n)
  const m = new Map<string, number>()
  for (const l of recentes) for (const p of new Set(l)) m.set(p, (m.get(p) ?? 0) + 1)
  return [...m.entries()].map(([problema, vezes]) => ({ problema, vezes, de: recentes.length })).sort((a, b) => b.vezes - a.vezes || a.problema.localeCompare(b.problema))
}

export type DadosDiscursiva = Omit<Discursiva, 'id' | 'criadoEm' | 'atualizadoEm' | 'excluidoEm'>

export function validarDiscursiva(d: DadosDiscursiva): string | null {
  if (!d.enunciado.trim() && !d.questaoId) return 'Escreva o enunciado (ou um resumo dele).'
  const o = d.origem
  if (!o.banca.trim() && !o.instituicao.trim() && !o.referencia.trim()) return 'Informe a origem (banca, instituição ou referência). Questão sua? Marque AUTORAL.'
  if (!d.disciplinaId) return 'Escolha a disciplina.'
  if (d.notaEstimada != null && (d.notaEstimada < 0 || d.notaEstimada > 10)) return 'A nota estimada vai de 0 a 10.'
  return null
}

export async function salvarDiscursiva(db: MedTrackDB, d: DadosDiscursiva, id?: string): Promise<string> {
  if (id) {
    await db.discursivas.update(id, { ...d, atualizadoEm: Date.now() })
    return id
  }
  const x: Discursiva = { ...novaBase(), ...d }
  await db.discursivas.add(x)
  return x.id
}

/** Nota média estimada por disciplina nas discursivas. */
export function mediaDiscursivas(lista: Discursiva[]) {
  const m = new Map<string, { soma: number; n: number }>()
  for (const d of lista) {
    if (d.excluidoEm != null || d.notaEstimada == null || !d.disciplinaId) continue
    const a = m.get(d.disciplinaId) ?? { soma: 0, n: 0 }
    a.soma += d.notaEstimada
    a.n++
    m.set(d.disciplinaId, a)
  }
  return [...m.entries()].map(([disciplinaId, a]) => ({ disciplinaId, media: a.soma / a.n, n: a.n })).sort((a, b) => a.media - b.media)
}
