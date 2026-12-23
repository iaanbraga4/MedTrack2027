// Chamadas à API do Claude, direto do navegador, com a chave que o Ian digita.
// A chave fica só no localStorage deste aparelho: não entra no banco, no backup nem na sincronização.
import type Anthropic from '@anthropic-ai/sdk'
import { esquemaQuestoesIA, mensagemErroIA, SISTEMA, type PedidoTexto, type QuestoesIA } from '../domain/ia'

const CHAVE = 'medtrack-chave-ia'

export const lerChaveIA = () => localStorage.getItem(CHAVE) ?? ''
export const salvarChaveIA = (k: string) => localStorage.setItem(CHAVE, k.trim())
export const apagarChaveIA = () => localStorage.removeItem(CHAVE)

export class ErroIA extends Error {}

async function cliente(): Promise<Anthropic> {
  const chave = lerChaveIA()
  if (!chave) throw new ErroIA('Cadastre a sua chave da API em Ajustes › Inteligência artificial.')
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ErroIA(mensagemErroIA(undefined, 'conexao'))
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  return new Anthropic({ apiKey: chave, baseURL: 'https://api.anthropic.com', dangerouslyAllowBrowser: true, timeout: 5 * 60_000 })
}

async function traduzirErro(e: unknown): Promise<never> {
  if (e instanceof ErroIA) throw e
  const sdk = await import('@anthropic-ai/sdk')
  if (e instanceof sdk.APIConnectionError) throw new ErroIA(mensagemErroIA(undefined, 'conexao'))
  if (e instanceof sdk.APIError) throw new ErroIA(mensagemErroIA(e.status))
  throw new ErroIA('A resposta da IA veio incompleta. Tente de novo.')
}

function conteudo(p: PedidoTexto): Anthropic.Beta.Messages.BetaContentBlockParam[] {
  const imgs = p.imagens.flatMap((url) => {
    const m = /^data:(image\/(?:jpeg|png|gif|webp));base64,(.+)$/.exec(url)
    return m ? [{ type: 'image' as const, source: { type: 'base64' as const, media_type: m[1] as 'image/jpeg', data: m[2] } }] : []
  })
  return [...imgs, { type: 'text', text: p.texto }]
}

/** Opus e Sonnet ganham a troca automática de modelo se o pedido for recusado; o Haiku não tem essa opção. */
function extras(modelo: string) {
  return modelo.startsWith('claude-haiku')
    ? {}
    : { betas: ['server-side-fallback-2026-07-01'] as Anthropic.Beta.AnthropicBeta[], fallbacks: 'default' as const }
}

function conferirFim(stop: string | null) {
  if (stop === 'refusal') throw new ErroIA('A IA recusou este pedido. Tente reformular o erro ou a questão.')
  if (stop === 'max_tokens') throw new ErroIA('A resposta ficou longa demais e foi cortada. Tente de novo.')
}

export async function testarChaveIA(modelo: string): Promise<string> {
  const c = await cliente()
  try {
    const m = await c.models.retrieve(modelo)
    return m.display_name
  } catch (e) {
    return traduzirErro(e)
  }
}

/** Explicação em Markdown. */
export async function explicarComIA(p: PedidoTexto, modelo: string): Promise<string> {
  const c = await cliente()
  try {
    const r = await c.beta.messages.create({
      model: modelo, max_tokens: 16000, system: SISTEMA, output_config: { effort: 'medium' },
      messages: [{ role: 'user', content: conteudo(p) }], ...extras(modelo),
    })
    conferirFim(r.stop_reason)
    const texto = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim()
    if (!texto) throw new ErroIA('A IA não devolveu texto. Tente de novo.')
    return texto
  } catch (e) {
    return traduzirErro(e)
  }
}

/** Questões no formato fixo do app (validado pelo esquema). Tenta de novo uma vez se o formato não fechar. */
export async function gerarQuestoesComIA(p: PedidoTexto, modelo: string): Promise<QuestoesIA> {
  const c = await cliente()
  const { betaZodOutputFormat } = await import('@anthropic-ai/sdk/helpers/beta/zod')
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      const r = await c.beta.messages.parse({
        model: modelo, max_tokens: 16000, system: SISTEMA,
        output_config: { effort: 'medium', format: betaZodOutputFormat(esquemaQuestoesIA) },
        messages: [{ role: 'user', content: conteudo(p) }], ...extras(modelo),
      })
      if (r.stop_reason === 'schema_enforcement_failed') continue
      conferirFim(r.stop_reason)
      if (!r.parsed_output) continue
      return r.parsed_output
    } catch (e) {
      const sdk = await import('@anthropic-ai/sdk')
      if (e instanceof sdk.APIError || e instanceof ErroIA) return traduzirErro(e)
      if (tentativa === 1) return traduzirErro(e)
    }
  }
  throw new ErroIA('A IA não devolveu as questões no formato certo. Tente de novo.')
}
