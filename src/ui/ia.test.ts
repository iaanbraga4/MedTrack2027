// @vitest-environment jsdom
// Confere o pedido que vai para a API (sem rede: o fetch é simulado).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { explicarComIA, gerarQuestoesComIA, salvarChaveIA, apagarChaveIA } from './ia'

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_1' } })
}
const msg = (content: unknown[], stop_reason = 'end_turn') => ({
  id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content, stop_reason, stop_sequence: null,
  usage: { input_tokens: 10, output_tokens: 10 },
})

afterEach(() => { vi.unstubAllGlobals(); apagarChaveIA() })

describe('chamada à API do Claude', () => {
  it('sem chave, pede para cadastrar', async () => {
    await expect(explicarComIA({ texto: 'oi', imagens: [] }, 'claude-opus-5-6')).rejects.toThrow(/Cadastre a sua chave/)
  })

  it('explicação: chave no cabeçalho, acesso direto do navegador, imagem e troca automática de modelo', async () => {
    salvarChaveIA('sk-ant-x')
    const f = vi.fn(async () => resposta(msg([{ type: 'text', text: 'Explicação **boa**' }])))
    vi.stubGlobal('fetch', f)
    const t = await explicarComIA({ texto: 'Explique', imagens: ['data:image/png;base64,QUJD'] }, 'claude-opus-5-6')
    expect(t).toBe('Explicação **boa**')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(String(url)).toBe('https://api.anthropic.com/v1/messages')
    const h = new Headers(init.headers)
    expect(h.get('authorization')).toBe('Bearer sk-ant-x') // o SDK oficial manda a chave assim
    expect(h.get('anthropic-dangerous-direct-browser-access')).toBe('true')
    expect(h.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01')
    const corpo = JSON.parse(String(init.body))
    expect(corpo.model).toBe('claude-opus-5-6')
    expect(corpo.fallbacks).toBe('default')
    expect(corpo.output_config).toEqual({ effort: 'medium' })
    expect(corpo.messages[0].content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } })
  })

  it('Haiku vai sem a troca automática de modelo; chave recusada vira mensagem clara', async () => {
    salvarChaveIA('sk-ant-x')
    const f = vi.fn(async () => resposta({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 401))
    vi.stubGlobal('fetch', f)
    await expect(explicarComIA({ texto: 'Explique', imagens: [] }, 'claude-haiku-5-5')).rejects.toThrow(/chave foi recusada/)
    const corpo = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))
    expect(corpo.fallbacks).toBeUndefined()
  })

  it('questões: pede saída em formato fixo e devolve o objeto já conferido', async () => {
    salvarChaveIA('sk-ant-x')
    const q = { questoes: [{ enunciado: 'E', alternativas: [{ letra: 'A', texto: 'a' }, { letra: 'B', texto: 'b' }], gabarito: 'A', resolucao: 'R', dificuldade: 'média' }] }
    const f = vi.fn(async () => resposta(msg([{ type: 'text', text: JSON.stringify(q) }])))
    vi.stubGlobal('fetch', f)
    const r = await gerarQuestoesComIA({ texto: 'Gere', imagens: [] }, 'claude-sonnet-5-6')
    expect(r).toEqual(q)
    const corpo = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))
    expect(corpo.output_config.format.type).toBe('json_schema')
  })

  it('recusa da IA vira aviso', async () => {
    salvarChaveIA('sk-ant-x')
    vi.stubGlobal('fetch', vi.fn(async () => resposta(msg([], 'refusal'))))
    await expect(explicarComIA({ texto: 'x', imagens: [] }, 'claude-opus-5-6')).rejects.toThrow(/recusou/)
  })
})
