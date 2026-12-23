import { describe, expect, it } from 'vitest'
import { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import { normalizarRepo, sincronizar, unificarDuplicados, ARQUIVO_SYNC, ErroSync } from './sync'

/** GitHub de mentira: guarda um arquivo com sha, recusa sha velho (409). */
function githubFalso(opts: { semRepo?: boolean; status?: number } = {}) {
  let arquivo: { sha: string; content: string } | null = null
  let n = 0
  const pedidos: { metodo: string; url: string }[] = []
  const f = (async (url: string, init: RequestInit = {}) => {
    const metodo = init.method ?? 'GET'
    pedidos.push({ metodo, url })
    if (opts.status) return new Response('{}', { status: opts.status })
    if (url.endsWith('/repos/ian/dados')) return new Response('{}', { status: opts.semRepo ? 404 : 200 })
    if (!url.endsWith(`/contents/${ARQUIVO_SYNC}`)) return new Response('{}', { status: 404 })
    if (metodo === 'GET') {
      if (!arquivo) return new Response('{}', { status: 404 })
      return new Response(JSON.stringify({ sha: arquivo.sha, encoding: 'base64', content: arquivo.content.replace(/(.{60})/g, '$1\n') }), { status: 200 })
    }
    const corpo = JSON.parse(String(init.body))
    if ((arquivo?.sha ?? null) !== (corpo.sha ?? null)) return new Response('{}', { status: 409 })
    arquivo = { sha: `sha${++n}`, content: corpo.content }
    return new Response('{}', { status: 200 })
  }) as unknown as typeof fetch
  return { f, pedidos, get arquivo() { return arquivo } }
}

const cfg = { repo: 'ian/dados', token: 'github_pat_x' }
let nomeDb = 0
async function aparelho() {
  const db = new MedTrackDB(`sync-${++nomeDb}`)
  await db.open()
  return db
}

describe('sincronização pelo GitHub', () => {
  it('aceita o nome do repositório em vários formatos', () => {
    expect(normalizarRepo('iaanbraga4/medtrack-dados')).toBe('iaanbraga4/medtrack-dados')
    expect(normalizarRepo('https://github.com/iaanbraga4/medtrack-dados.git')).toBe('iaanbraga4/medtrack-dados')
    expect(normalizarRepo('medtrack-dados')).toBeNull()
  })

  it('celular e PC começam separados e terminam com os mesmos dados, sem disciplinas repetidas', async () => {
    const gh = githubFalso()
    const celular = await aparelho()
    const pc = await aparelho()
    const bioCel = (await celular.disciplinas.toArray()).find((d) => d.nome === 'Biologia')!
    const bioPc = (await pc.disciplinas.toArray()).find((d) => d.nome === 'Biologia')!
    expect(bioCel.id).not.toBe(bioPc.id) // cada aparelho semeou as suas
    const t0 = Date.now()
    await celular.cartoes.add({ ...novaBase(t0), frente: 'ATP?', verso: 'Mitocôndria', disciplinaId: bioCel.id, assuntoId: null, vestibularIds: [], tags: [], origem: 'manual', erroId: null, suspenso: false })
    await pc.cartoes.add({ ...novaBase(t0), frente: 'pH?', verso: '7', disciplinaId: bioPc.id, assuntoId: null, vestibularIds: [], tags: [], origem: 'manual', erroId: null, suspenso: false })
    const fuvestPc = (await pc.vestibulares.toArray()).find((v) => v.nome === 'FUVEST')!
    await pc.vestibulares.update(fuvestPc.id, { dataProva: '2027-11-21', atualizadoEm: t0 + 10 })

    expect(await sincronizar(celular, cfg, gh.f, t0 + 100)).toMatchObject({ enviado: true })
    expect((await sincronizar(pc, cfg, gh.f, t0 + 200)).enviado).toBe(true)
    expect((await sincronizar(celular, cfg, gh.f, t0 + 300)).recebidos).toBeGreaterThan(0)

    for (const db of [celular, pc]) {
      const vivas = (await db.disciplinas.toArray()).filter((d) => d.excluidoEm == null)
      expect(vivas).toHaveLength(12)
      const bio = vivas.find((d) => d.nome === 'Biologia')!
      const cartoes = await db.cartoes.toArray()
      expect(cartoes.map((c) => c.frente).sort()).toEqual(['ATP?', 'pH?'])
      expect(cartoes.every((c) => c.disciplinaId === bio.id)).toBe(true)
      const fuvest = (await db.vestibulares.toArray()).filter((v) => v.excluidoEm == null && v.nome === 'FUVEST')
      expect(fuvest).toHaveLength(1)
      expect(fuvest[0].dataProva).toBe('2027-11-21')
    }
    // nada mudou: não envia de novo
    expect(await sincronizar(pc, cfg, gh.f, t0 + 400)).toEqual({ recebidos: 0, enviado: false })
    celular.close(); pc.close()
  })

  it('exclusão num aparelho chega ao outro', async () => {
    const gh = githubFalso()
    const a = await aparelho()
    const b = await aparelho()
    const t0 = Date.now()
    const id = (await a.erros.add({ ...novaBase(t0), disciplinaId: null, assuntoId: null, origem: { tipo: 'oficial', banca: 'ENEM', instituicao: '', ano: '', referencia: '' }, questaoId: null, tipoErro: 'distração', raciocinioIncorreto: '', raciocinioCorreto: '', estrategia: '', cartaoIds: [] })) as string
    await sincronizar(a, cfg, gh.f, t0 + 1)
    await sincronizar(b, cfg, gh.f, t0 + 2)
    expect((await b.erros.get(id))?.excluidoEm).toBeNull()
    await b.erros.update(id, { excluidoEm: t0 + 3, atualizadoEm: t0 + 3 })
    await sincronizar(b, cfg, gh.f, t0 + 4)
    await sincronizar(a, cfg, gh.f, t0 + 5)
    expect((await a.erros.get(id))?.excluidoEm).toBe(t0 + 3)
    a.close(); b.close()
  })

  it('assuntos com o mesmo nome viram um só, e os subassuntos acompanham', async () => {
    const db = await aparelho()
    const bio = (await db.disciplinas.toArray()).find((d) => d.nome === 'Biologia')!
    const t = Date.now()
    const a1 = { ...novaBase(t), id: 'a-1', disciplinaId: bio.id, paiId: null, nome: 'Citologia', ordem: 0 }
    const a2 = { ...novaBase(t), id: 'a-2', disciplinaId: bio.id, paiId: null, nome: 'citologia ', ordem: 0 }
    const s2 = { ...novaBase(t), id: 's-2', disciplinaId: bio.id, paiId: 'a-2', nome: 'Mitocôndria', ordem: 0 }
    await db.assuntos.bulkAdd([a1, a2, s2])
    expect(await unificarDuplicados(db, t + 1)).toBe(1)
    expect((await db.assuntos.get('a-2'))?.excluidoEm).toBe(t + 1)
    expect((await db.assuntos.get('s-2'))?.paiId).toBe('a-1')
    db.close()
  })

  it('mensagens claras para chave recusada e repositório inexistente', async () => {
    const db = await aparelho()
    await expect(sincronizar(db, cfg, githubFalso({ status: 401 }).f)).rejects.toThrow(/recusou a chave/)
    await expect(sincronizar(db, cfg, githubFalso({ semRepo: true }).f)).rejects.toThrow(/Repositório não encontrado/)
    await expect(sincronizar(db, cfg, (async () => { throw new TypeError('offline') }) as unknown as typeof fetch)).rejects.toBeInstanceOf(ErroSync)
    db.close()
  })

  it('outro aparelho gravou no meio: recomeça e não perde nada', async () => {
    const gh = githubFalso()
    const a = await aparelho()
    const b = await aparelho()
    await sincronizar(a, cfg, gh.f)
    let primeira = true
    const comCorrida = (async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT' && primeira) { primeira = false; await sincronizar(a, cfg, gh.f, Date.now() + 50); await a.ajustes.put({ chave: 'tema', valor: 'claro', atualizadoEm: Date.now() + 60 }); await sincronizar(a, cfg, gh.f, Date.now() + 70) }
      return gh.f(url, init)
    }) as unknown as typeof fetch
    await b.ajustes.put({ chave: 'fonte', valor: 120, atualizadoEm: Date.now() })
    expect((await sincronizar(b, cfg, comCorrida)).enviado).toBe(true)
    expect((await b.ajustes.get('tema'))?.valor).toBe('claro')
    await sincronizar(a, cfg, gh.f)
    expect((await a.ajustes.get('fonte'))?.valor).toBe(120)
    a.close(); b.close()
  })
})
