import type { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import type { Questao, RespostaSimulado, Resultado, Simulado, Tentativa } from '../db/types'
import { corrigirObjetiva, registrarTentativa } from './questoes'

export async function criarSimulado(db: MedTrackDB, nome: string, questoes: Questao[], tempoLimiteMin: number | null, agora = Date.now()): Promise<Simulado> {
  const s: Simulado = {
    ...novaBase(agora),
    nome: nome.trim() || 'Simulado',
    questaoIds: questoes.map((q) => q.id),
    tempoLimiteMin,
    iniciadoEm: agora,
    finalizadoEm: null,
    respostas: {},
    atual: 0,
  }
  await db.simulados.add(s)
  return s
}

export async function salvarResposta(db: MedTrackDB, simuladoId: string, questaoId: string, r: RespostaSimulado, atual?: number) {
  await db.simulados
    .where('id').equals(simuladoId)
    .modify((s) => {
      s.respostas[questaoId] = r
      if (atual != null) s.atual = atual
      s.atualizadoEm = Date.now()
    })
}

export function tempoRestanteMs(s: Simulado, agora: number): number | null {
  if (s.tempoLimiteMin == null) return null
  return s.iniciadoEm + s.tempoLimiteMin * 60_000 - agora
}

/**
 * Entrega o simulado: corrige as objetivas, usa a autoavaliação das discursivas
 * e grava uma tentativa por questão (as erradas vão para o caderno de erros).
 */
export async function finalizarSimulado(db: MedTrackDB, simuladoId: string, autoavaliacao: Record<string, Resultado> = {}, agora = Date.now()) {
  const s = await db.simulados.get(simuladoId)
  if (!s || s.finalizadoEm) return
  const questoes = (await db.questoes.bulkGet(s.questaoIds)).filter((q): q is Questao => !!q)
  for (const q of questoes) {
    const r = s.respostas[q.id] ?? { resposta: '', confianca: null, tempoMs: 0 }
    const resultado: Resultado = q.tipo === 'objetiva' ? corrigirObjetiva(q, r.resposta) : (autoavaliacao[q.id] ?? r.resultado ?? (r.resposta.trim() ? 'parcial' : 'errada'))
    await registrarTentativa(db, { questao: q, resposta: r.resposta, resultado, tempoMs: r.tempoMs, confianca: r.confianca, simuladoId }, agora)
  }
  await db.simulados.update(simuladoId, { finalizadoEm: agora, atualizadoEm: agora })
}

export interface LinhaDesempenho {
  chave: string
  total: number
  certas: number
  parciais: number
}

export interface ResultadoSimulado {
  total: number
  certas: number
  parciais: number
  erradas: number
  emBranco: number
  /** certas + metade das parciais, sobre o total (estimativa) */
  aproveitamento: number
  tempoTotalMs: number
  tempoMedioMs: number
  /** tempo disponível por questão, se havia limite */
  tempoDisponivelPorQuestaoMs: number | null
  porDisciplina: LinhaDesempenho[]
}

export function resultadoSimulado(s: Simulado, questoes: Questao[], tentativas: Tentativa[]): ResultadoSimulado {
  const doSim = tentativas.filter((t) => t.simuladoId === s.id && t.excluidoEm == null)
  const porQ = new Map(doSim.map((t) => [t.questaoId, t]))
  const porDisc = new Map<string, LinhaDesempenho>()
  let certas = 0, parciais = 0, erradas = 0, emBranco = 0, tempo = 0
  for (const id of s.questaoIds) {
    const t = porQ.get(id)
    const q = questoes.find((x) => x.id === id)
    if (!t || !q) continue
    tempo += t.tempoMs
    if (!t.resposta.trim()) emBranco++
    if (t.resultado === 'certa') certas++
    else if (t.resultado === 'parcial') parciais++
    else erradas++
    const chave = q.disciplinaId ?? 'sem'
    const l = porDisc.get(chave) ?? { chave, total: 0, certas: 0, parciais: 0 }
    l.total++
    if (t.resultado === 'certa') l.certas++
    if (t.resultado === 'parcial') l.parciais++
    porDisc.set(chave, l)
  }
  const total = certas + parciais + erradas
  return {
    total,
    certas,
    parciais,
    erradas,
    emBranco,
    aproveitamento: total ? (certas + parciais / 2) / total : 0,
    tempoTotalMs: tempo,
    tempoMedioMs: total ? tempo / total : 0,
    tempoDisponivelPorQuestaoMs: s.tempoLimiteMin != null && s.questaoIds.length ? (s.tempoLimiteMin * 60_000) / s.questaoIds.length : null,
    porDisciplina: [...porDisc.values()].sort((a, b) => b.total - a.total),
  }
}
