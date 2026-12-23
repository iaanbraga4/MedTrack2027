// Textos da ficha do aluno que o Ian escreve (ficam nos ajustes e entram no backup).
export interface Perfil {
  meta: string
  prioridades: string
  rotina: string
  dificuldades: string
  observacoes: string
}

export const PERFIL_VAZIO: Perfil = { meta: '', prioridades: '', rotina: '', dificuldades: '', observacoes: '' }
