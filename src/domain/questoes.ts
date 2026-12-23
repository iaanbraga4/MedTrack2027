import type { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import type { Alternativa, Assunto, Confianca, Dificuldade, Erro, Questao, Resultado, Tentativa, TipoQuestao } from '../db/types'
import { lerAjustes } from './ajustes'
import { criarErro, type DadosErro } from './erros'
import { idsDoAssunto } from './revisao'

export const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F']
export const ROTULO_DIFICULDADE: Record<Dificuldade, string> = { 1: 'Fácil', 2: 'Média', 3: 'Difícil' }
export const ROTULO_CONFIANCA: Record<Confianca, string> = { 1: 'Chutei', 2: 'Em dúvida', 3: 'Tenho certeza' }

export type DadosQuestao = Omit<Questao, 'id' | 'criadoEm' | 'atualizadoEm' | 'excluidoEm'>

export function questaoVazia(tipo: TipoQuestao = 'objetiva'): DadosQuestao {
  return {
    enunciado: '',
    imagens: [],
    tipo,
    alternativas: LETRAS.slice(0, 5).map((letra) => ({ letra, texto: '' })),
    gabarito: null,
    respostaEsperada: '',
    resolucao: '',
    origem: { tipo: 'oficial', banca: '', instituicao: '', ano: '', referencia: '' },
    disciplinaId: null,
    assuntoId: null,
    dificuldade: 2,
    tags: [],
  }
}

/** Reordena as letras depois de tirar ou pôr alternativas (A, B, C…), mantendo o gabarito na mesma alternativa. */
export function relabelar(alts: Alternativa[], gabarito: string | null): { alternativas: Alternativa[]; gabarito: string | null } {
  let novoGab: string | null = null
  const alternativas = alts.map((a, i) => {
    const letra = LETRAS[i]
    if (a.letra === gabarito) novoGab = letra
    return { letra, texto: a.texto }
  })
  return { alternativas, gabarito: novoGab }
}

export function validarQuestao(d: DadosQuestao): string | null {
  if (!d.enunciado.trim() && d.imagens.length === 0) return 'Escreva o enunciado ou anexe uma imagem.'
  const o = d.origem
  if (!o.banca.trim() && !o.instituicao.trim() && !o.referencia.trim())
    return 'Informe a origem (banca, instituição ou referência). Questão sua? Marque AUTORAL.'
  if (!d.disciplinaId) return 'Escolha a disciplina.'
  if (d.tipo === 'objetiva') {
    const preenchidas = d.alternativas.filter((a) => a.texto.trim())
    if (preenchidas.length < 2) return 'Preencha pelo menos duas alternativas.'
    if (!d.gabarito) return 'Marque a alternativa correta (gabarito).'
    if (!d.alternativas.find((a) => a.letra === d.gabarito)?.texto.trim()) return 'A alternativa do gabarito está vazia.'
  }
  return null
}

/** Tira alternativas vazias do fim e normaliza textos antes de salvar. */
export function limparQuestao(d: DadosQuestao): DadosQuestao {
  if (d.tipo === 'discursiva') return { ...d, alternativas: [], gabarito: null }
  const alts = d.alternativas.filter((a) => a.texto.trim())
  const r = relabelar(alts.map((a) => ({ ...a, texto: a.texto.trim() })), d.gabarito)
  return { ...d, ...r }
}

export async function criarQuestao(db: MedTrackDB, d: DadosQuestao, agora = Date.now()): Promise<Questao> {
  const q: Questao = { ...novaBase(agora), ...limparQuestao(d) }
  await db.questoes.add(q)
  return q
}

export async function atualizarQuestao(db: MedTrackDB, id: string, d: DadosQuestao) {
  await db.questoes.update(id, { ...limparQuestao(d), atualizadoEm: Date.now() })
}

export async function excluirQuestao(db: MedTrackDB, id: string) {
  const agora = Date.now()
  await db.questoes.update(id, { excluidoEm: agora, atualizadoEm: agora })
}

/** Correção automática da objetiva. A discursiva é autoavaliada (certa, parcial ou errada). */
export function corrigirObjetiva(q: Questao, resposta: string): Resultado {
  return resposta !== '' && resposta === q.gabarito ? 'certa' : 'errada'
}

export function rotuloResposta(q: Questao, resposta: string) {
  if (!resposta) return 'em branco'
  if (q.tipo === 'objetiva') return `marquei ${resposta}`
  return 'respondi por escrito'
}

/** Registro pré-preenchido do caderno de erros a partir de uma questão errada. */
export function erroDaQuestao(q: Questao, resposta: string, resultado: Resultado): DadosErro {
  const correto =
    q.tipo === 'objetiva'
      ? [`Gabarito: ${q.gabarito}) ${q.alternativas.find((a) => a.letra === q.gabarito)?.texto ?? ''}`.trim(), q.resolucao.trim()]
      : [q.respostaEsperada.trim(), q.resolucao.trim()]
  return {
    disciplinaId: q.disciplinaId,
    assuntoId: q.assuntoId,
    origem: { ...q.origem },
    questaoId: q.id,
    tipoErro: 'lacuna teórica',
    raciocinioIncorreto:
      q.tipo === 'objetiva'
        ? resposta ? `Marquei ${resposta}) ${q.alternativas.find((a) => a.letra === resposta)?.texto ?? ''}`.trim() : 'Deixei em branco.'
        : `${resultado === 'parcial' ? 'Resposta incompleta' : 'Resposta errada'}: ${resposta.trim() || '(em branco)'}`,
    raciocinioCorreto: correto.filter(Boolean).join('\n\n') || 'Completar com a resolução.',
    estrategia: '',
  }
}

export interface DadosTentativa {
  questao: Questao
  resposta: string
  resultado: Resultado
  tempoMs: number
  confianca: Confianca | null
  simuladoId?: string | null
}

/**
 * Grava a tentativa. Se errou (ou acertou em parte) e o ajuste estiver ligado,
 * já cria o registro no caderno de erros, pré-preenchido, para completar depois.
 */
export async function registrarTentativa(db: MedTrackDB, t: DadosTentativa, agora = Date.now()): Promise<{ tentativa: Tentativa; erro: Erro | null }> {
  const ajustes = await lerAjustes(db)
  let erro: Erro | null = null
  if (t.resultado !== 'certa' && ajustes.erroAutomatico) {
    erro = await criarErro(db, erroDaQuestao(t.questao, t.resposta, t.resultado), agora)
  }
  const tentativa: Tentativa = {
    ...novaBase(agora),
    questaoId: t.questao.id,
    simuladoId: t.simuladoId ?? null,
    resposta: t.resposta,
    resultado: t.resultado,
    tempoMs: Math.round(t.tempoMs),
    confianca: t.confianca,
    respondidaEm: agora,
    erroId: erro?.id ?? null,
  }
  await db.tentativas.add(tentativa)
  return { tentativa, erro }
}

// ---------- filtros e seleção ----------

export interface FiltrosQuestao {
  disciplinaId?: string | null
  assuntoId?: string | null
  banca?: string
  instituicao?: string
  dificuldade?: Dificuldade | null
  tipo?: TipoQuestao | null
  /** 'todas' | 'ineditas' (nunca resolvidas) | 'erradas' (última tentativa errada) */
  situacao?: 'todas' | 'ineditas' | 'erradas'
  busca?: string
}

export interface HistoricoQuestao {
  tentativas: number
  ultima: Tentativa | null
}

export function historicoPorQuestao(tentativas: Tentativa[]): Map<string, HistoricoQuestao> {
  const m = new Map<string, HistoricoQuestao>()
  for (const t of tentativas) {
    if (t.excluidoEm != null) continue
    const h = m.get(t.questaoId) ?? { tentativas: 0, ultima: null }
    h.tentativas++
    if (!h.ultima || t.respondidaEm > h.ultima.respondidaEm) h.ultima = t
    m.set(t.questaoId, h)
  }
  return m
}

const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

export function filtrarQuestoes(questoes: Questao[], f: FiltrosQuestao, assuntos: Assunto[], hist: Map<string, HistoricoQuestao>): Questao[] {
  const af = f.assuntoId ? idsDoAssunto(f.assuntoId, assuntos) : null
  const banca = normal(f.banca ?? '')
  const inst = normal(f.instituicao ?? '')
  const busca = normal(f.busca ?? '')
  return questoes.filter((q) => {
    if (q.excluidoEm != null) return false
    if (f.disciplinaId && q.disciplinaId !== f.disciplinaId) return false
    if (af && (!q.assuntoId || !af.has(q.assuntoId))) return false
    if (banca && !normal(q.origem.banca).includes(banca)) return false
    if (inst && !normal(q.origem.instituicao).includes(inst)) return false
    if (f.dificuldade && q.dificuldade !== f.dificuldade) return false
    if (f.tipo && q.tipo !== f.tipo) return false
    const h = hist.get(q.id)
    if (f.situacao === 'ineditas' && h) return false
    if (f.situacao === 'erradas' && (!h?.ultima || h.ultima.resultado === 'certa')) return false
    if (busca && !normal(q.enunciado).includes(busca)) return false
    return true
  })
}

/** Gerador pseudoaleatório com semente (para testes reproduzíveis). */
export function aleatorio(semente: number) {
  let s = semente >>> 0 || 1
  return () => {
    s ^= s << 13; s >>>= 0
    s ^= s >>> 17
    s ^= s << 5; s >>>= 0
    return s / 2 ** 32
  }
}

/**
 * Escolhe n questões: primeiro as inéditas, depois as que errou por último, depois as demais;
 * sorteia dentro de cada grupo.
 */
export function escolherQuestoes(candidatas: Questao[], n: number, hist: Map<string, HistoricoQuestao>, rnd: () => number = Math.random): Questao[] {
  const embaralhar = <T,>(l: T[]) => {
    const a = [...l]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  const ineditas = candidatas.filter((q) => !hist.get(q.id))
  const erradas = candidatas.filter((q) => { const u = hist.get(q.id)?.ultima; return u && u.resultado !== 'certa' })
  const demais = candidatas.filter((q) => hist.get(q.id)?.ultima?.resultado === 'certa')
  return [...embaralhar(ineditas), ...embaralhar(erradas), ...embaralhar(demais)].slice(0, n)
}

export function formatarTempo(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = s % 60
  const dois = (x: number) => String(x).padStart(2, '0')
  return h ? `${h}:${dois(m)}:${dois(ss)}` : `${m}:${dois(ss)}`
}
