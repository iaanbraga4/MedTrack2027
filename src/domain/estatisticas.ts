// Estatísticas e alertas. Tudo é calculado a partir do histórico (tentativas de questões e
// revisões de cartões), sem tabelas novas. Lógica pura para poder testar.
import type { Assunto, Cartao, Erro, Questao, RegistroRevisao, Tentativa, Vestibular } from '../db/types'
import { chaveDia, DIA, inicioDoDiaDeEstudo } from './tempo'

export interface Evento {
  quando: number
  tipo: 'questao' | 'cartao'
  disciplinaId: string | null
  assuntoId: string | null
  /** 1 acerto, 0,5 parcial, 0 erro */
  valor: number
  banca: string
  instituicao: string
  tempoMs: number
}

const VALOR: Record<Tentativa['resultado'], number> = { certa: 1, parcial: 0.5, errada: 0 }

export function montarEventos(
  tentativas: Tentativa[],
  questoes: Map<string, Questao>,
  revisoes: RegistroRevisao[],
  cartoes: Map<string, Cartao>,
  /** para somar tempo de estudo, a primeira revisão do cartão novo também conta */
  opcoes: { incluirCartaoNovo?: boolean } = {},
): Evento[] {
  const ev: Evento[] = []
  for (const t of tentativas) {
    if (t.excluidoEm != null) continue
    const q = questoes.get(t.questaoId)
    if (!q) continue
    ev.push({
      quando: t.respondidaEm, tipo: 'questao', disciplinaId: q.disciplinaId, assuntoId: q.assuntoId,
      valor: VALOR[t.resultado], banca: q.origem.banca.trim(), instituicao: q.origem.instituicao.trim(), tempoMs: t.tempoMs,
    })
  }
  for (const r of revisoes) {
    if (r.excluidoEm != null || r.itemTipo !== 'cartao') continue
    // revisão de cartão novo não mede o que você sabia; só conta a partir da segunda vez
    if (r.estadoAntes === 0 && !opcoes.incluirCartaoNovo) continue
    const c = cartoes.get(r.itemId)
    if (!c) continue
    ev.push({
      quando: r.revisadoEm, tipo: 'cartao', disciplinaId: c.disciplinaId, assuntoId: c.assuntoId,
      valor: r.nota === 1 ? 0 : 1, banca: '', instituicao: '', tempoMs: r.duracaoMs,
    })
  }
  return ev.sort((a, b) => a.quando - b.quando)
}

export interface Taxa {
  chave: string
  total: number
  acertos: number
  taxa: number
}

export function taxaPor(eventos: Evento[], chave: (e: Evento) => string | null): Taxa[] {
  const m = new Map<string, Taxa>()
  for (const e of eventos) {
    const k = chave(e)
    if (!k) continue
    const t = m.get(k) ?? { chave: k, total: 0, acertos: 0, taxa: 0 }
    t.total++
    t.acertos += e.valor
    m.set(k, t)
  }
  for (const t of m.values()) t.taxa = t.total ? t.acertos / t.total : 0
  return [...m.values()].sort((a, b) => b.total - a.total)
}

/** Raiz do assunto (subassunto conta no assunto pai). */
export function assuntoRaiz(assuntoId: string | null, assuntos: Map<string, Assunto>): string | null {
  if (!assuntoId) return null
  const a = assuntos.get(assuntoId)
  return a?.paiId ?? assuntoId
}

/** Segunda-feira (dia de estudo) da semana do instante, 'AAAA-MM-DD'. */
export function inicioSemana(ms: number): string {
  const chave = chaveDia(ms)
  const [y, m, d] = chave.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const dow = (dt.getUTCDay() + 6) % 7 // 0 = segunda
  dt.setUTCDate(dt.getUTCDate() - dow)
  return dt.toISOString().slice(0, 10)
}

export interface Semana {
  semana: string
  total: number
  taxa: number | null
}

/** Taxa de acerto por semana, das últimas n semanas (a atual por último). */
export function serieSemanal(eventos: Evento[], agora: number, semanas = 12): Semana[] {
  const atual = inicioSemana(agora)
  const [y, m, d] = atual.split('-').map(Number)
  const chaves: string[] = []
  for (let i = semanas - 1; i >= 0; i--) chaves.push(new Date(Date.UTC(y, m - 1, d - 7 * i)).toISOString().slice(0, 10))
  const acc = new Map(chaves.map((k) => [k, { total: 0, soma: 0 }]))
  for (const e of eventos) {
    const a = acc.get(inicioSemana(e.quando))
    if (a) { a.total++; a.soma += e.valor }
  }
  return chaves.map((k) => {
    const a = acc.get(k)!
    return { semana: k, total: a.total, taxa: a.total ? a.soma / a.total : null }
  })
}

// ---------- mapa de domínio ----------

export type Nivel = 'sem dados' | 'fraco' | 'em progresso' | 'dominado'

export interface Dominio {
  assuntoId: string
  /** 0 a 1, com mais peso no desempenho recente */
  nota: number
  /** quantidade efetiva de eventos (já com o peso do tempo) */
  evidencia: number
  eventos: number
  nivel: Nivel
}

/** Meia-vida de 14 dias: um acerto de duas semanas atrás vale metade de um de hoje. */
export const MEIA_VIDA_DIAS = 14
export const JANELA_DIAS = 90
export const MIN_EVIDENCIA = 3
export const LIMITE_FRACO = 0.6
export const LIMITE_DOMINADO = 0.85

export function nivelDe(nota: number, evidencia: number): Nivel {
  if (evidencia < MIN_EVIDENCIA) return 'sem dados'
  if (nota < LIMITE_FRACO) return 'fraco'
  if (nota < LIMITE_DOMINADO) return 'em progresso'
  return 'dominado'
}

/**
 * Domínio por assunto, pelo desempenho recente: cada evento dos últimos 90 dias pesa
 * 0,5^(idade/14 dias). Precisa de pelo menos 3 eventos "efetivos" para classificar.
 */
export function mapaDominio(eventos: Evento[], assuntos: Map<string, Assunto>, agora: number): Map<string, Dominio> {
  const acc = new Map<string, { soma: number; peso: number; n: number }>()
  for (const e of eventos) {
    const raiz = assuntoRaiz(e.assuntoId, assuntos)
    if (!raiz) continue
    const idadeDias = (agora - e.quando) / DIA
    if (idadeDias > JANELA_DIAS || idadeDias < 0) continue
    const w = Math.pow(0.5, idadeDias / MEIA_VIDA_DIAS)
    const a = acc.get(raiz) ?? { soma: 0, peso: 0, n: 0 }
    a.soma += w * e.valor
    a.peso += w
    a.n++
    acc.set(raiz, a)
  }
  const out = new Map<string, Dominio>()
  for (const [assuntoId, a] of acc) {
    const nota = a.peso ? a.soma / a.peso : 0
    out.set(assuntoId, { assuntoId, nota, evidencia: a.peso, eventos: a.n, nivel: nivelDe(nota, a.peso) })
  }
  return out
}

// ---------- painel ----------

/** Dias de estudo (4h a 4h) com alguma revisão ou questão. */
export function diasEstudados(revisoes: RegistroRevisao[], tentativas: Tentativa[]): Set<string> {
  const s = new Set<string>()
  for (const r of revisoes) if (r.excluidoEm == null) s.add(chaveDia(r.revisadoEm))
  for (const t of tentativas) if (t.excluidoEm == null) s.add(chaveDia(t.respondidaEm))
  return s
}

/** Sequência de dias seguidos. Se ainda não estudou hoje, a sequência de ontem continua valendo. */
export function sequencia(dias: Set<string>, agora: number): { dias: number; estudouHoje: boolean } {
  const hoje = chaveDia(agora)
  const estudouHoje = dias.has(hoje)
  let cursor = estudouHoje ? agora : agora - DIA
  let n = 0
  while (dias.has(chaveDia(cursor))) {
    n++
    cursor -= DIA
  }
  return { dias: n, estudouHoje }
}

/** Tempo registrado nos últimos 7 dias de estudo, por disciplina (revisões + questões). */
export function tempoSemanaPorDisciplina(eventosComNovos: Evento[], agora: number): Taxa[] {
  const inicio = inicioDoDiaDeEstudo(agora) - 6 * DIA
  const m = new Map<string, Taxa>()
  for (const e of eventosComNovos) {
    if (e.quando < inicio || !e.disciplinaId) continue
    const t = m.get(e.disciplinaId) ?? { chave: e.disciplinaId, total: 0, acertos: 0, taxa: 0 }
    t.total += e.tempoMs
    m.set(e.disciplinaId, t)
  }
  return [...m.values()].sort((a, b) => b.total - a.total)
}

export interface Alerta {
  tipo: 'negligenciada' | 'padrao-erro' | 'fraco'
  texto: string
  disciplinaId: string | null
}

/**
 * Alertas do painel:
 * - disciplina com cartões ou questões cadastrados e nenhum estudo há 7 dias ou mais
 *   (só avisa se você estudou alguma coisa nos últimos 7 dias, para não alarmar no começo);
 * - o mesmo tipo de erro 3 vezes ou mais na mesma disciplina nos últimos 30 dias.
 */
export function alertas(args: {
  eventos: Evento[]
  erros: Erro[]
  disciplinasComConteudo: Set<string>
  nomeDisciplina: (id: string) => string
  agora: number
}): Alerta[] {
  const { eventos, erros, disciplinasComConteudo, nomeDisciplina, agora } = args
  const out: Alerta[] = []
  const semana = agora - 7 * DIA
  const estudouNaSemana = eventos.some((e) => e.quando >= semana)
  if (estudouNaSemana) {
    const ultimo = new Map<string, number>()
    for (const e of eventos) if (e.disciplinaId) ultimo.set(e.disciplinaId, Math.max(ultimo.get(e.disciplinaId) ?? 0, e.quando))
    for (const d of disciplinasComConteudo) {
      const u = ultimo.get(d)
      if (u == null) out.push({ tipo: 'negligenciada', texto: `${nomeDisciplina(d)}: você tem material cadastrado, mas ainda não estudou`, disciplinaId: d })
      else if (u < semana) out.push({ tipo: 'negligenciada', texto: `${nomeDisciplina(d)}: ${Math.floor((agora - u) / DIA)} dias sem estudar`, disciplinaId: d })
    }
  }
  const mes = agora - 30 * DIA
  const contagem = new Map<string, { d: string | null; tipo: string; n: number }>()
  for (const e of erros) {
    if (e.excluidoEm != null || e.criadoEm < mes) continue
    const k = `${e.disciplinaId}|${e.tipoErro}`
    const c = contagem.get(k) ?? { d: e.disciplinaId, tipo: e.tipoErro, n: 0 }
    c.n++
    contagem.set(k, c)
  }
  for (const c of [...contagem.values()].sort((a, b) => b.n - a.n)) {
    if (c.n >= 3) out.push({ tipo: 'padrao-erro', texto: `${c.n} erros de ${c.tipo}${c.d ? ` em ${nomeDisciplina(c.d)}` : ''} nos últimos 30 dias`, disciplinaId: c.d })
  }
  return out
}

// ---------- tempo de prova ----------

const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** A questão é dessa prova se a banca ou a instituição aparece no nome do vestibular (ou o contrário). */
export function questaoDoVestibular(e: Pick<Evento, 'banca' | 'instituicao'>, v: Vestibular): boolean {
  const nome = normal(v.nome)
  return [e.banca, e.instituicao].some((x) => {
    const n = normal(x)
    return n.length >= 3 && (nome.includes(n) || n.includes(nome))
  })
}

export interface TempoProva {
  vestibularId: string
  nome: string
  disponivelMs: number
  medioMs: number | null
  questoes: number
}

export function tempoContraProva(eventos: Evento[], vestibulares: Vestibular[]): TempoProva[] {
  const qs = eventos.filter((e) => e.tipo === 'questao')
  return vestibulares
    .filter((v) => v.excluidoEm == null && v.ativo && v.minutosPorQuestao)
    .map((v) => {
      const doV = qs.filter((e) => questaoDoVestibular(e, v))
      const soma = doV.reduce((s, e) => s + e.tempoMs, 0)
      return { vestibularId: v.id, nome: v.nome, disponivelMs: v.minutosPorQuestao! * 60_000, medioMs: doV.length ? soma / doV.length : null, questoes: doV.length }
    })
}

/** Tipos de erro mais frequentes, no geral e por disciplina. */
export function padroesDeErro(erros: Erro[], desde = 0) {
  const ativos = erros.filter((e) => e.excluidoEm == null && e.criadoEm >= desde)
  const geral = new Map<string, number>()
  const porDisc = new Map<string, Map<string, number>>()
  for (const e of ativos) {
    geral.set(e.tipoErro, (geral.get(e.tipoErro) ?? 0) + 1)
    const d = e.disciplinaId ?? 'sem'
    const m = porDisc.get(d) ?? new Map<string, number>()
    m.set(e.tipoErro, (m.get(e.tipoErro) ?? 0) + 1)
    porDisc.set(d, m)
  }
  const ordenar = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([tipo, n]) => ({ tipo, n }))
  return {
    total: ativos.length,
    geral: ordenar(geral),
    porDisciplina: [...porDisc.entries()].map(([d, m]) => ({ disciplinaId: d, total: [...m.values()].reduce((a, b) => a + b, 0), tipos: ordenar(m) })).sort((a, b) => b.total - a.total),
  }
}
