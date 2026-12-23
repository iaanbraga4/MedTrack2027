import type { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import type { Atividade, BlocoCronograma, RevisaoAssunto, SessaoEstudo } from '../db/types'
import type { Evento, Taxa } from './estatisticas'
import { chaveDia, DIA, inicioDoDiaDeEstudo } from './tempo'
import { focoEfetivo, type EstadoTimer } from './timer'

export const DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
export const ETAPAS: Record<1 | 2 | 3, { dias: number; rotulo: string }> = {
  1: { dias: 1, rotulo: '24 horas' },
  2: { dias: 7, rotulo: '7 dias' },
  3: { dias: 30, rotulo: '30 dias' },
}

// ---------- cronograma ----------

export function minutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function duracaoBlocoMin(b: Pick<BlocoCronograma, 'inicio' | 'fim'>): number {
  return minutos(b.fim) - minutos(b.inicio)
}

export function validarBloco(b: Pick<BlocoCronograma, 'inicio' | 'fim' | 'disciplinaId' | 'atividade'>): string | null {
  if (!/^\d{2}:\d{2}$/.test(b.inicio) || !/^\d{2}:\d{2}$/.test(b.fim)) return 'Preencha o horário de início e de fim.'
  if (duracaoBlocoMin(b) <= 0) return 'O fim precisa ser depois do início.'
  if (!b.disciplinaId && b.atividade !== 'outro') return 'Escolha a disciplina (ou marque a atividade como "outro").'
  return null
}

/** Blocos do mesmo dia que se sobrepõem a este (só avisa, não impede). */
export function sobrepostos(b: Pick<BlocoCronograma, 'id' | 'diaSemana' | 'inicio' | 'fim'>, todos: BlocoCronograma[]): BlocoCronograma[] {
  return todos.filter((x) => x.excluidoEm == null && x.id !== b.id && x.diaSemana === b.diaSemana && minutos(x.inicio) < minutos(b.fim) && minutos(b.inicio) < minutos(x.fim))
}

/** Dia da semana do dia de estudo (0 = segunda), no horário de São Paulo. */
export function diaSemanaDeEstudo(agora: number): number {
  const [y, m, d] = chaveDia(agora).split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

export function blocosDoDia(blocos: BlocoCronograma[], dia: number): BlocoCronograma[] {
  return blocos.filter((b) => b.excluidoEm == null && b.diaSemana === dia).sort((a, b) => minutos(a.inicio) - minutos(b.inicio))
}

/** Minutos por semana de cada disciplina no cronograma. */
export function minutosPorDisciplina(blocos: BlocoCronograma[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const b of blocos) {
    if (b.excluidoEm != null || !b.disciplinaId) continue
    m.set(b.disciplinaId, (m.get(b.disciplinaId) ?? 0) + duracaoBlocoMin(b))
  }
  return m
}

export interface LinhaDistribuicao {
  disciplinaId: string
  peso: number
  /** acerto recente; null = sem dados */
  taxa: number | null
  /** fração sugerida do tempo semanal */
  fracao: number
  sugeridoMin: number
  noCronogramaMin: number
}

/**
 * Distribuição sugerida: peso da disciplina nas suas provas × (1 + taxa de erro recente).
 * Sem dados de acerto, conta como 50%. Ex.: peso 3 com 60% de acerto pesa 3 × 1,4 = 4,2.
 */
export function distribuicaoSugerida(
  disciplinas: { id: string; peso?: number }[],
  taxas: Map<string, number>,
  totalSemanaMin: number,
  noCronograma: Map<string, number>,
): LinhaDistribuicao[] {
  const linhas = disciplinas
    .map((d) => {
      const peso = d.peso ?? 1
      const taxa = taxas.has(d.id) ? taxas.get(d.id)! : null
      return { disciplinaId: d.id, peso, taxa, score: peso * (1 + (1 - (taxa ?? 0.5))) }
    })
    .filter((l) => l.peso > 0)
  const soma = linhas.reduce((s, l) => s + l.score, 0)
  return linhas
    .map((l) => {
      const fracao = soma ? l.score / soma : 0
      return { disciplinaId: l.disciplinaId, peso: l.peso, taxa: l.taxa, fracao, sugeridoMin: Math.round((fracao * totalSemanaMin) / 5) * 5, noCronogramaMin: noCronograma.get(l.disciplinaId) ?? 0 }
    })
    .sort((a, b) => b.fracao - a.fracao)
}

// ---------- ciclo de revisões 24h / 7 dias / 30 dias ----------

function somarDias(chave: string, dias: number) {
  const [y, m, d] = chave.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10)
}

/**
 * Cria as revisões de 24 horas, 7 dias e 30 dias do que foi estudado.
 * Se o assunto já tem um ciclo em aberto, não cria outro (o que está em aberto continua valendo).
 */
export function cicloDeRevisoes(
  alvo: { disciplinaId: string | null; assuntoId: string | null },
  sessaoId: string | null,
  existentes: RevisaoAssunto[],
  agora: number,
): RevisaoAssunto[] {
  const aberto = existentes.some((r) => r.excluidoEm == null && r.feitaEm == null && r.assuntoId === alvo.assuntoId && r.disciplinaId === alvo.disciplinaId)
  if (aberto) return []
  const hoje = chaveDia(agora)
  return ([1, 2, 3] as const).map((etapa) => ({
    ...novaBase(agora),
    disciplinaId: alvo.disciplinaId,
    assuntoId: alvo.assuntoId,
    sessaoId,
    etapa,
    vence: somarDias(hoje, ETAPAS[etapa].dias),
    feitaEm: null,
  }))
}

/** Revisões vencidas ou de hoje, ainda não feitas; a mais atrasada primeiro. */
export function revisoesDeHoje(revisoes: RevisaoAssunto[], agora: number): RevisaoAssunto[] {
  const hoje = chaveDia(agora)
  return revisoes.filter((r) => r.excluidoEm == null && r.feitaEm == null && r.vence <= hoje).sort((a, b) => a.vence.localeCompare(b.vence) || a.etapa - b.etapa)
}

export function diasDeAtraso(r: RevisaoAssunto, agora: number): number {
  const [y, m, d] = chaveDia(agora).split('-').map(Number)
  const [Y, M, D] = r.vence.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(Y, M - 1, D)) / DIA)
}

// ---------- sessões ----------

export async function salvarSessao(db: MedTrackDB, e: EstadoTimer, agora: number, agendarRevisoes: boolean): Promise<{ sessao: SessaoEstudo; revisoes: number } | null> {
  const duracaoMs = Math.round(focoEfetivo(e, agora))
  if (duracaoMs < 60_000) return null // menos de 1 minuto não vira sessão
  const sessao: SessaoEstudo = {
    ...novaBase(agora),
    disciplinaId: e.disciplinaId,
    assuntoId: e.assuntoId,
    atividade: e.atividade,
    modo: e.modo,
    inicio: e.inicio,
    fim: agora,
    duracaoMs,
    blocoId: e.blocoId,
  }
  let novas: RevisaoAssunto[] = []
  await db.transaction('rw', db.sessoes, db.revisoesAssunto, async () => {
    await db.sessoes.add(sessao)
    if (agendarRevisoes && (e.disciplinaId || e.assuntoId)) {
      novas = cicloDeRevisoes(e, sessao.id, await db.revisoesAssunto.toArray(), agora)
      if (novas.length) await db.revisoesAssunto.bulkAdd(novas)
    }
  })
  return { sessao, revisoes: novas.length }
}

export async function marcarRevisaoFeita(db: MedTrackDB, id: string, agora = Date.now()) {
  await db.revisoesAssunto.update(id, { feitaEm: agora, atualizadoEm: agora })
}

/** Atividade padrão que agenda revisões ao terminar a sessão. */
export function agendaPorPadrao(a: Atividade) {
  return a === 'teoria'
}

/**
 * Tempo da semana por disciplina somando as sessões do timer com o tempo de revisões e
 * questões feitas fora de uma sessão (o que caiu dentro de uma sessão já está nela).
 */
export function tempoSemanaComSessoes(eventosTempo: Evento[], sessoes: SessaoEstudo[], agora: number): Taxa[] {
  const inicio = inicioDoDiaDeEstudo(agora) - 6 * DIA
  const validas = sessoes.filter((s) => s.excluidoEm == null && s.fim >= inicio)
  const dentro = (q: number) => validas.some((s) => q >= s.inicio && q <= s.fim)
  const m = new Map<string, number>()
  for (const s of validas) if (s.disciplinaId) m.set(s.disciplinaId, (m.get(s.disciplinaId) ?? 0) + s.duracaoMs)
  for (const e of eventosTempo) {
    if (e.quando < inicio || !e.disciplinaId || dentro(e.quando)) continue
    m.set(e.disciplinaId, (m.get(e.disciplinaId) ?? 0) + e.tempoMs)
  }
  return [...m.entries()].map(([chave, total]) => ({ chave, total, acertos: 0, taxa: 0 })).sort((a, b) => b.total - a.total)
}
