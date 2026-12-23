// O "dia de estudo" vira às 4h da manhã no horário de São Paulo, como no Anki:
// uma revisão feita à 1h da manhã ainda conta para o dia anterior.

export const FUSO = 'America/Sao_Paulo'
export const HORA_VIRADA = 4
const HORA = 3_600_000
export const DIA = 24 * HORA

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

function partes(ms: number) {
  const p: Record<string, number> = {}
  for (const { type, value } of fmt.formatToParts(new Date(ms))) {
    if (type !== 'literal') p[type] = Number(value)
  }
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number }
}

/** Diferença entre o relógio de São Paulo e o UTC, em ms (ex.: -3h). */
function deslocamento(ms: number): number {
  const p = partes(ms)
  const comoUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return comoUtc - Math.floor(ms / 1000) * 1000
}

function aaaammdd(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** 'AAAA-MM-DD' do dia de estudo em que o instante cai. */
export function chaveDia(ms: number): string {
  const p = partes(ms - HORA_VIRADA * HORA)
  return aaaammdd(p.year, p.month, p.day)
}

/** Próxima virada (4h de São Paulo) depois do instante: fim do dia de estudo atual. */
export function fimDoDiaDeEstudo(ms: number): number {
  const chave = chaveDia(ms)
  const [y, m, d] = chave.split('-').map(Number)
  const local4hDiaSeguinte = Date.UTC(y, m - 1, d + 1, HORA_VIRADA, 0, 0)
  return local4hDiaSeguinte - deslocamento(ms)
}

export function inicioDoDiaDeEstudo(ms: number): number {
  return fimDoDiaDeEstudo(ms) - DIA
}

/** Dias de calendário entre hoje (dia de estudo) e uma data 'AAAA-MM-DD'. */
export function diasAte(data: string, agora: number): number {
  const [y, m, d] = chaveDia(agora).split('-').map(Number)
  const [Y, M, D] = data.split('-').map(Number)
  return Math.round((Date.UTC(Y, M - 1, D) - Date.UTC(y, m - 1, d)) / DIA)
}
