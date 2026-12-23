// Tipos de todas as tabelas da Fase 1. Datas são guardadas como número (milissegundos desde 1970).

export interface Base {
  id: string
  criadoEm: number
  atualizadoEm: number
  /** Exclusão suave: preenchido quando o registro é apagado (prepara a sincronização da Fase 6). */
  excluidoEm: number | null
}

export interface Disciplina extends Base {
  nome: string
  cor: string
  ordem: number
}

export interface Assunto extends Base {
  disciplinaId: string
  /** null = assunto; preenchido = subassunto (id do assunto pai). */
  paiId: string | null
  nome: string
  ordem: number
}

export interface Vestibular extends Base {
  nome: string
  /** 'AAAA-MM-DD' ou null quando a data ainda não foi preenchida. */
  dataProva: string | null
  ativo: boolean
  /** minutos por questão na prova real (o Ian preenche pelo edital); usado nas estatísticas */
  minutosPorQuestao?: number | null
}

export type OrigemCartao = 'manual' | 'erro' | 'importado'

export interface Cartao extends Base {
  frente: string
  verso: string
  disciplinaId: string | null
  assuntoId: string | null
  vestibularIds: string[]
  tags: string[]
  origem: OrigemCartao
  erroId: string | null
  suspenso: boolean
}

export type ItemTipo = 'cartao' | 'erro'

/** Estado FSRS (mesmos campos do ts-fsrs), datas em milissegundos. */
export interface EstadoFsrs {
  due: number
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  /** 0 novo, 1 aprendendo, 2 revisão, 3 reaprendendo */
  state: number
  last_review: number | null
}

export interface ItemAgenda extends Base {
  /** id = `${itemTipo}:${itemId}` */
  itemTipo: ItemTipo
  itemId: string
  due: number
  fsrs: EstadoFsrs
}

export interface RegistroRevisao extends Base {
  itemTipo: ItemTipo
  itemId: string
  /** 1 Errei, 2 Difícil, 3 Bom, 4 Fácil */
  nota: 1 | 2 | 3 | 4
  revisadoEm: number
  duracaoMs: number
  /** estado FSRS antes da revisão (0 = era novo) */
  estadoAntes: number
}

export const TIPOS_ERRO = [
  'lacuna teórica',
  'interpretação',
  'distração',
  'cálculo',
  'aplicação incorreta de fórmula',
  'raciocínio lógico',
  'gestão de tempo',
  'confusão entre conceitos',
] as const
export type TipoErro = (typeof TIPOS_ERRO)[number]

export interface OrigemQuestao {
  tipo: 'oficial' | 'autoral'
  banca: string
  instituicao: string
  ano: string
  referencia: string
}

export interface Erro extends Base {
  disciplinaId: string | null
  assuntoId: string | null
  origem: OrigemQuestao
  /** Usado a partir da Fase 2 (banco de questões). */
  questaoId: string | null
  tipoErro: TipoErro
  raciocinioIncorreto: string
  raciocinioCorreto: string
  estrategia: string
  cartaoIds: string[]
}

export interface Ajuste {
  chave: string
  valor: unknown
  atualizadoEm: number
}

export interface Snapshot {
  data: string
  criadoEm: number
  conteudo: string
}

// ---------- Fase 2: banco de questões e simulados ----------

export type TipoQuestao = 'objetiva' | 'discursiva'
export type Dificuldade = 1 | 2 | 3 // fácil, média, difícil

export interface Alternativa {
  letra: string
  texto: string
}

export interface Questao extends Base {
  enunciado: string
  /** imagens do enunciado como data URL (entram no backup JSON) */
  imagens: string[]
  tipo: TipoQuestao
  alternativas: Alternativa[]
  /** letra correta (objetiva) */
  gabarito: string | null
  /** resposta esperada (discursiva) */
  respostaEsperada: string
  resolucao: string
  origem: OrigemQuestao
  disciplinaId: string | null
  assuntoId: string | null
  dificuldade: Dificuldade
  tags: string[]
}

/** certa / parcial (só discursiva) / errada */
export type Resultado = 'certa' | 'parcial' | 'errada'
export type Confianca = 1 | 2 | 3 // baixa, média, alta

export interface Tentativa extends Base {
  questaoId: string
  simuladoId: string | null
  /** letra marcada ou texto da discursiva; '' = em branco */
  resposta: string
  resultado: Resultado
  tempoMs: number
  confianca: Confianca | null
  respondidaEm: number
  erroId: string | null
}

export interface RespostaSimulado {
  resposta: string
  confianca: Confianca | null
  tempoMs: number
  /** autoavaliação da discursiva, feita na correção */
  resultado?: Resultado
}

export interface Simulado extends Base {
  nome: string
  questaoIds: string[]
  /** null = sem limite */
  tempoLimiteMin: number | null
  iniciadoEm: number
  finalizadoEm: number | null
  respostas: Record<string, RespostaSimulado>
  /** índice da questão aberta (para continuar de onde parou) */
  atual: number
}
