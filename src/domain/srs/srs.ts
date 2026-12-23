// Adaptador do FSRS (biblioteca ts-fsrs). Todo o resto do app fala só com este arquivo,
// então trocar o algoritmo um dia seria mexer aqui e em mais nenhum lugar.
import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs'
import type { EstadoFsrs } from '../../db/types'

export type Nota = 1 | 2 | 3 | 4
export const NOTAS: { nota: Nota; rotulo: string }[] = [
  { nota: 1, rotulo: 'Errei' },
  { nota: 2, rotulo: 'Difícil' },
  { nota: 3, rotulo: 'Bom' },
  { nota: 4, rotulo: 'Fácil' },
]

export interface OpcoesSrs {
  retencao: number
  intervaloMaximoDias: number
  /** aleatoriedade pequena nos intervalos longos; desligada nos testes */
  fuzz: boolean
}

export const OPCOES_PADRAO: OpcoesSrs = { retencao: 0.9, intervaloMaximoDias: 180, fuzz: true }

const NOTA_PARA_RATING: Record<Nota, Grade> = {
  1: Rating.Again, 2: Rating.Hard, 3: Rating.Good, 4: Rating.Easy,
}

function agendador(o: OpcoesSrs) {
  return fsrs({
    request_retention: o.retencao,
    maximum_interval: o.intervaloMaximoDias,
    enable_fuzz: o.fuzz,
    enable_short_term: true,
  })
}

function paraCard(e: EstadoFsrs): Card {
  return {
    due: new Date(e.due),
    stability: e.stability,
    difficulty: e.difficulty,
    elapsed_days: e.elapsed_days,
    scheduled_days: e.scheduled_days,
    learning_steps: e.learning_steps,
    reps: e.reps,
    lapses: e.lapses,
    state: e.state,
    last_review: e.last_review == null ? undefined : new Date(e.last_review),
  }
}

function deCard(c: Card): EstadoFsrs {
  return {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review ? c.last_review.getTime() : null,
  }
}

export function estadoNovo(agora: number): EstadoFsrs {
  return deCard(createEmptyCard(new Date(agora)))
}

const DIA = 86_400_000

/** O ts-fsrs pode passar 1 ou 2 dias do máximo no "Fácil"; aqui o limite vale sempre. */
function limitar(c: Card, agora: number, o: OpcoesSrs): Card {
  const maximo = agora + o.intervaloMaximoDias * DIA
  if (c.due.getTime() <= maximo) return c
  return { ...c, due: new Date(maximo), scheduled_days: o.intervaloMaximoDias }
}

export function avaliar(e: EstadoFsrs, nota: Nota, agora: number, o: OpcoesSrs = OPCOES_PADRAO): EstadoFsrs {
  const r = agendador(o).next(paraCard(e), new Date(agora), NOTA_PARA_RATING[nota])
  return deCard(limitar(r.card, agora, o))
}

/** Quanto tempo até a próxima revisão para cada nota (para mostrar nos botões). */
export function previsoes(e: EstadoFsrs, agora: number, o: OpcoesSrs = OPCOES_PADRAO): Record<Nota, number> {
  const p = agendador(o).repeat(paraCard(e), new Date(agora))
  const r = {} as Record<Nota, number>
  for (const n of [1, 2, 3, 4] as Nota[]) r[n] = limitar(p[NOTA_PARA_RATING[n]].card, agora, o).due.getTime() - agora
  return r
}

export function formatarIntervalo(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return `${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h`
  const d = Math.round(h / 24)
  if (d < 31) return `${d} d`
  const meses = d / 30
  if (meses < 12) return `${Math.round(meses)} m`
  return `${(d / 365).toFixed(1).replace('.', ',')} a`
}

export function ehNovo(e: EstadoFsrs) {
  return e.state === 0
}
