// Integração com a API do Claude: textos dos pedidos e conversão das respostas.
// Sem rede aqui (a chamada fica em ui/ia.ts), para poder testar.
import { z } from 'zod'
import type { Erro, Questao } from '../db/types'
import type { DadosQuestao } from './questoes'
import { erroEmTexto, dataBr } from './ficha'
import { chaveDia } from './tempo'

export const MODELOS_IA = [
  { id: 'claude-opus-5-6', nome: 'Claude Opus 5.6 (melhor qualidade)' },
  { id: 'claude-sonnet-5-6', nome: 'Claude Sonnet 5.6 (metade do preço do Opus)' },
  { id: 'claude-haiku-5-5', nome: 'Claude Haiku 5.5 (o mais barato)' },
] as const

export const SISTEMA = [
  'Você é um professor experiente de cursinho pré-vestibular de Medicina no Brasil (ENEM, FUVEST, UNICAMP, UNESP, UNIFESP, UERJ e particulares).',
  'Responda sempre em português do Brasil, em Markdown, com fórmulas em LaTeX entre $...$ (ou $$...$$ em linha própria).',
  'Seja claro e direto, no nível de um vestibulando. Não invente dados que não estão na questão; se faltar algo (por exemplo, uma imagem que não veio), diga isso.',
].join(' ')

export interface PedidoTexto {
  texto: string
  /** imagens do enunciado como data URL */
  imagens: string[]
}

export function pedidoExplicarErro(e: Erro, caminho: string, q?: Questao): PedidoTexto {
  return {
    texto: [
      'Errei esta questão e registrei o erro no meu caderno. Explique:',
      '1. o conceito que está por trás dela;',
      '2. onde o meu raciocínio falhou (se eu escrevi qual foi);',
      '3. a resolução passo a passo;',
      '4. uma dica curta para não cair no mesmo erro.',
      '',
      erroEmTexto(e, caminho, q),
    ].join('\n'),
    imagens: q?.imagens.slice(0, 4) ?? [],
  }
}

export function pedidoExplicarQuestao(q: Questao, caminho: string, minhaResposta?: string): PedidoTexto {
  const L = [
    'Explique esta questão de vestibular: o conceito cobrado, a resolução passo a passo e, se for objetiva, por que cada alternativa errada está errada. Termine com uma dica curta.',
    '',
    `Assunto: ${caminho || 'não informado'}`,
    `Origem: ${q.origem.tipo === 'autoral' ? 'AUTORAL (não é questão oficial)' : [q.origem.banca, q.origem.instituicao, q.origem.ano].filter(Boolean).join(' ') || 'não informada'}`,
    '',
    q.enunciado.trim(),
  ]
  if (q.imagens.length) L.push('', `(${q.imagens.length === 1 ? 'A imagem do enunciado vai anexada.' : 'As imagens do enunciado vão anexadas.'})`)
  if (q.tipo === 'objetiva') L.push('', ...q.alternativas.map((a) => `${a.letra}) ${a.texto}`), '', `Gabarito: ${q.gabarito ?? 'não informado'}`)
  else if (q.respostaEsperada.trim()) L.push('', `Resposta esperada: ${q.respostaEsperada.trim()}`)
  if (q.resolucao.trim()) L.push('', `Resolução que eu já tenho: ${q.resolucao.trim()}`)
  if (minhaResposta?.trim()) L.push('', `Minha resposta: ${minhaResposta.trim()}`)
  return { texto: L.join('\n'), imagens: q.imagens.slice(0, 4) }
}

export const LETRAS_IA = ['A', 'B', 'C', 'D', 'E'] as const

export const esquemaQuestoesIA = z.object({
  questoes: z.array(z.object({
    enunciado: z.string(),
    alternativas: z.array(z.object({ letra: z.enum(LETRAS_IA), texto: z.string() })),
    gabarito: z.enum(LETRAS_IA),
    resolucao: z.string(),
    dificuldade: z.enum(['fácil', 'média', 'difícil']),
  })),
})
export type QuestoesIA = z.infer<typeof esquemaQuestoesIA>

export function pedidoGerarQuestoes(e: Erro, caminho: string, q: Questao | undefined, n: number): PedidoTexto {
  const estilo = e.origem.tipo === 'oficial' && (e.origem.banca || e.origem.instituicao) ? `no estilo de ${[e.origem.banca, e.origem.instituicao].filter(Boolean).join(' / ')}` : 'no estilo dos vestibulares de Medicina'
  return {
    texto: [
      `Crie ${n} questões objetivas NOVAS e AUTORAIS sobre o mesmo assunto deste erro, ${estilo}, para eu treinar exatamente o ponto em que errei.`,
      'Regras:',
      '- cada questão com 5 alternativas (A a E) e uma única correta;',
      '- não copie nem adapte de perto questões de provas reais; são questões de treino;',
      '- varie o contexto e a dificuldade, e pelo menos uma deve cobrar o mesmo tipo de raciocínio que me fez errar;',
      '- a resolução explica por que a correta está certa e onde estão as pegadinhas;',
      '- se precisar de dados numéricos, use valores plausíveis e dê todos no enunciado; não use imagens.',
      '',
      erroEmTexto(e, caminho, q),
    ].join('\n'),
    imagens: q?.imagens.slice(0, 4) ?? [],
  }
}

const DIF: Record<string, 1 | 2 | 3> = { fácil: 1, média: 2, difícil: 3 }

/** Converte a resposta da IA em questões do banco, sempre marcadas como AUTORAL. Descarta as que vierem quebradas. */
export function questoesDaIA(r: QuestoesIA, e: Erro, agora: number): DadosQuestao[] {
  const out: DadosQuestao[] = []
  for (const x of r.questoes) {
    const alts = x.alternativas.filter((a) => a.texto.trim())
    const letras = new Set(alts.map((a) => a.letra))
    if (!x.enunciado.trim() || alts.length < 2 || letras.size !== alts.length || !letras.has(x.gabarito)) continue
    const ordenadas = [...alts].sort((a, b) => a.letra.localeCompare(b.letra))
    out.push({
      enunciado: x.enunciado.trim(),
      imagens: [],
      tipo: 'objetiva',
      alternativas: ordenadas.map((a) => ({ letra: a.letra, texto: a.texto.trim() })),
      gabarito: x.gabarito,
      respostaEsperada: '',
      resolucao: x.resolucao.trim(),
      origem: {
        tipo: 'autoral', banca: '', instituicao: '', ano: chaveDia(agora).slice(0, 4),
        referencia: `Gerada com IA (Claude) a partir do erro de ${dataBr(chaveDia(e.criadoEm))}`,
      },
      disciplinaId: e.disciplinaId,
      assuntoId: e.assuntoId,
      dificuldade: DIF[x.dificuldade] ?? 2,
      tags: ['IA'],
    })
  }
  return out
}

/** Mensagens de erro da API em português. */
export function mensagemErroIA(status: number | undefined, tipo?: string): string {
  if (tipo === 'conexao') return 'Sem conexão com a internet (ou a API não respondeu). Tente de novo quando estiver on-line.'
  if (status === 401) return 'A chave foi recusada. Confira a chave em Ajustes › Inteligência artificial.'
  if (status === 403) return 'Esta chave não tem permissão para usar este modelo.'
  if (status === 404) return 'Modelo não encontrado para esta chave. Escolha outro em Ajustes › Inteligência artificial.'
  if (status === 429) return 'Limite de uso da sua conta na API atingido. Espere um pouco ou confira o saldo no Console da Anthropic.'
  if (status === 400) return 'A API recusou o pedido. Se a conta estiver sem crédito, adicione saldo no Console da Anthropic.'
  if (status && status >= 500) return 'A API está com problema agora. Tente de novo em alguns minutos.'
  return 'Não consegui falar com a IA. Tente de novo.'
}
