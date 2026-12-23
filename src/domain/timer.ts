// Timer de estudo (Pomodoro ou livre) como uma máquina de estados pura.
// Tudo é calculado a partir de horários, então fechar o app no meio não perde o tempo.
import type { Atividade } from '../db/types'

export interface ConfigTimer {
  modo: 'pomodoro' | 'livre'
  focoMin: number
  pausaMin: number
  disciplinaId: string | null
  assuntoId: string | null
  atividade: Atividade
  blocoId: string | null
}

export type Fase = 'foco' | 'pausa' | 'fimFoco' | 'fimPausa'

export interface EstadoTimer extends ConfigTimer {
  inicio: number
  fase: Fase
  /** quando a fase atual voltou a correr; null = parada (pausa manual ou fim de fase) */
  rodandoDesde: number | null
  /** tempo já corrido da fase atual antes da última parada */
  acumuladoFaseMs: number
  /** focos já encerrados */
  focoTotalMs: number
  ciclos: number
}

export function iniciarTimer(c: ConfigTimer, agora: number): EstadoTimer {
  return { ...c, inicio: agora, fase: 'foco', rodandoDesde: agora, acumuladoFaseMs: 0, focoTotalMs: 0, ciclos: 0 }
}

export function duracaoFaseMs(e: EstadoTimer): number | null {
  if (e.modo === 'livre') return null
  if (e.fase === 'foco') return e.focoMin * 60_000
  if (e.fase === 'pausa') return e.pausaMin * 60_000
  return null
}

export function decorridoFase(e: EstadoTimer, agora: number): number {
  const d = e.acumuladoFaseMs + (e.rodandoDesde != null ? agora - e.rodandoDesde : 0)
  const max = duracaoFaseMs(e)
  return max == null ? d : Math.min(d, max)
}

export function restanteFase(e: EstadoTimer, agora: number): number | null {
  const max = duracaoFaseMs(e)
  return max == null ? null : max - decorridoFase(e, agora)
}

export function rodando(e: EstadoTimer) {
  return e.rodandoDesde != null
}

export function pausar(e: EstadoTimer, agora: number): EstadoTimer {
  if (e.rodandoDesde == null) return e
  return { ...e, acumuladoFaseMs: decorridoFase(e, agora), rodandoDesde: null }
}

export function retomar(e: EstadoTimer, agora: number): EstadoTimer {
  if (e.rodandoDesde != null || (e.fase !== 'foco' && e.fase !== 'pausa')) return e
  return { ...e, rodandoDesde: agora }
}

/** Fecha a fase quando o tempo dela acaba (só no Pomodoro). Chame a cada segundo. */
export function atualizar(e: EstadoTimer, agora: number): EstadoTimer {
  const resta = restanteFase(e, agora)
  if (resta == null || resta > 0 || e.rodandoDesde == null) return e
  if (e.fase === 'foco') return { ...e, fase: 'fimFoco', focoTotalMs: e.focoTotalMs + e.focoMin * 60_000, ciclos: e.ciclos + 1, rodandoDesde: null, acumuladoFaseMs: 0 }
  if (e.fase === 'pausa') return { ...e, fase: 'fimPausa', rodandoDesde: null, acumuladoFaseMs: 0 }
  return e
}

export function comecarPausa(e: EstadoTimer, agora: number): EstadoTimer {
  return { ...e, fase: 'pausa', rodandoDesde: agora, acumuladoFaseMs: 0 }
}

export function comecarFoco(e: EstadoTimer, agora: number): EstadoTimer {
  return { ...e, fase: 'foco', rodandoDesde: agora, acumuladoFaseMs: 0 }
}

/** Tempo de estudo efetivo: focos encerrados + o foco em andamento (pausas não contam). */
export function focoEfetivo(e: EstadoTimer, agora: number): number {
  return e.focoTotalMs + (e.fase === 'foco' ? decorridoFase(e, agora) : 0)
}
