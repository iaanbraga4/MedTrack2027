// Sincronização entre aparelhos por um repositório privado do GitHub.
// O arquivo medtrack-dados.json no repositório é um backup completo do app. A cada sincronização:
//   1. baixa o arquivo e mescla com o que há no aparelho (vence o registro alterado por último;
//      exclusões são suaves, então também viajam);
//   2. junta disciplinas, assuntos e vestibulares repetidos (cada aparelho começou com os seus);
//   3. envia o resultado, se mudou. Se outro aparelho enviou no meio do caminho, recomeça.
import type { MedTrackDB } from '../db/db'
import type { Assunto, Disciplina, Vestibular } from '../db/types'
import { importarBackup, montarBackup, validarBackup } from './backup/backup'

export interface ConfigSync {
  /** "dono/nome" */
  repo: string
  token: string
}

export const ARQUIVO_SYNC = 'medtrack-dados.json'
const API = 'https://api.github.com'

export class ErroSync extends Error {}

/** Aceita "dono/nome", "github.com/dono/nome" ou o endereço completo. */
export function normalizarRepo(s: string): string | null {
  const t = s.trim().replace(/^https?:\/\//, '').replace(/^github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '')
  return /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(t) ? t : null
}

function paraBase64(texto: string): string {
  const bytes = new TextEncoder().encode(texto)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
function deBase64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

function cabecalhos(cfg: ConfigSync, accept = 'application/vnd.github.object+json') {
  return { Authorization: `Bearer ${cfg.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' }
}

function erroHttp(status: number): ErroSync {
  if (status === 401) return new ErroSync('O GitHub recusou a chave de acesso (pode ter expirado). Gere outra e cole em Ajustes › Sincronização.')
  if (status === 403) return new ErroSync('A chave não tem permissão neste repositório. Ela precisa de "Contents: Read and write" no repositório escolhido.')
  if (status === 404) return new ErroSync('Repositório não encontrado. Confira o nome (dono/nome) e se a chave tem acesso a ele.')
  if (status >= 500) return new ErroSync('O GitHub está com problema agora. Tento de novo mais tarde.')
  return new ErroSync(`O GitHub respondeu com erro ${status}.`)
}

async function pedir(f: typeof fetch, url: string, init: RequestInit) {
  try {
    return await f(url, init)
  } catch {
    throw new ErroSync('Sem conexão com o GitHub. A sincronização volta quando houver internet.')
  }
}

async function lerRemoto(cfg: ConfigSync, f: typeof fetch): Promise<{ sha: string; texto: string } | null> {
  const url = `${API}/repos/${cfg.repo}/contents/${ARQUIVO_SYNC}`
  const r = await pedir(f, url, { headers: cabecalhos(cfg), cache: 'no-store' })
  if (r.status === 404) {
    // arquivo ainda não existe; confere se o repositório existe
    const repo = await pedir(f, `${API}/repos/${cfg.repo}`, { headers: cabecalhos(cfg, 'application/vnd.github+json'), cache: 'no-store' })
    if (!repo.ok) throw erroHttp(repo.status)
    return null
  }
  if (!r.ok) throw erroHttp(r.status)
  const j = (await r.json()) as { sha: string; content?: string; encoding?: string }
  if (j.encoding === 'base64' && j.content != null) return { sha: j.sha, texto: deBase64(j.content) }
  // arquivos acima de 1 MB vêm vazios nesse formato: busca o conteúdo bruto
  const bruto = await pedir(f, url, { headers: cabecalhos(cfg, 'application/vnd.github.raw+json'), cache: 'no-store' })
  if (!bruto.ok) throw erroHttp(bruto.status)
  return { sha: j.sha, texto: await bruto.text() }
}

/** Grava o arquivo. Retorna false se outro aparelho gravou antes (conflito). */
async function gravarRemoto(cfg: ConfigSync, texto: string, sha: string | null, f: typeof fetch, agora: number): Promise<boolean> {
  const r = await pedir(f, `${API}/repos/${cfg.repo}/contents/${ARQUIVO_SYNC}`, {
    method: 'PUT',
    headers: { ...cabecalhos(cfg, 'application/vnd.github+json'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `MedTrack: sincronização ${new Date(agora).toISOString()}`, content: paraBase64(texto), ...(sha ? { sha } : {}) }),
  })
  if (r.status === 409 || r.status === 422) return false
  if (!r.ok) throw erroHttp(r.status)
  return true
}

/** JSON com as chaves em ordem, para comparar conteúdo sem depender da ordem dos campos. */
function canonico(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonico).join(',')}]`
  if (x && typeof x === 'object') return `{${Object.keys(x).filter((k) => (x as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonico((x as Record<string, unknown>)[k])}`).join(',')}}`
  return JSON.stringify(x) ?? 'null'
}

const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/**
 * Junta registros repetidos (mesmo nome) de disciplinas, vestibulares e assuntos.
 * O que fica é o de menor id, para os dois aparelhos escolherem igual; os campos vêm do
 * registro alterado por último. As referências são trocadas e o repetido é excluído (suave).
 */
export async function unificarDuplicados(db: MedTrackDB, agora = Date.now()): Promise<number> {
  let juntados = 0
  await db.transaction('rw', [db.disciplinas, db.vestibulares, db.assuntos, db.cartoes, db.erros, db.questoes, db.blocos, db.sessoes, db.revisoesAssunto, db.discursivas], async () => {
    const trocarDisc = new Map<string, string>()
    const trocarVest = new Map<string, string>()
    const trocarAss = new Map<string, string>()

    async function unificar<T extends Disciplina | Vestibular | Assunto>(tabela: typeof db.disciplinas | typeof db.vestibulares | typeof db.assuntos, chave: (x: T) => string, trocas: Map<string, string>, campos: (keyof T)[]) {
      const vivos = ((await tabela.toArray()) as T[]).filter((x) => x.excluidoEm == null)
      const grupos = new Map<string, T[]>()
      for (const x of vivos) grupos.set(chave(x), [...(grupos.get(chave(x)) ?? []), x])
      for (const g of grupos.values()) {
        if (g.length < 2) continue
        const fica = [...g].sort((a, b) => a.id.localeCompare(b.id))[0]
        const recente = [...g].sort((a, b) => b.atualizadoEm - a.atualizadoEm)[0]
        const mudancas: Partial<T> = {}
        for (const c of campos) if (JSON.stringify(recente[c]) !== JSON.stringify(fica[c])) mudancas[c] = recente[c]
        if (Object.keys(mudancas).length) await (tabela as typeof db.disciplinas).update(fica.id, { ...mudancas, atualizadoEm: agora } as never)
        for (const x of g) {
          if (x.id === fica.id) continue
          trocas.set(x.id, fica.id)
          await (tabela as typeof db.disciplinas).update(x.id, { excluidoEm: agora, atualizadoEm: agora })
          juntados++
        }
      }
    }

    await unificar<Disciplina>(db.disciplinas, (d) => normal(d.nome), trocarDisc, ['nome', 'cor', 'ordem', 'peso'])
    await unificar<Vestibular>(db.vestibulares, (v) => normal(v.nome), trocarVest, ['nome', 'dataProva', 'ativo', 'minutosPorQuestao'])
    // assuntos: depois de trocar a disciplina, mesmo nome sob o mesmo pai
    if (trocarDisc.size) {
      for (const a of await db.assuntos.toArray()) {
        const d = trocarDisc.get(a.disciplinaId)
        if (d) await db.assuntos.update(a.id, { disciplinaId: d, atualizadoEm: agora })
      }
    }
    // duas passadas: assuntos primeiro, subassuntos (com o pai já trocado) depois
    for (let passada = 0; passada < 2; passada++) {
      if (passada === 1 && trocarAss.size) {
        for (const a of await db.assuntos.toArray()) {
          const p = a.paiId ? trocarAss.get(a.paiId) : undefined
          if (p) await db.assuntos.update(a.id, { paiId: p, atualizadoEm: agora })
        }
      }
      await unificar<Assunto>(db.assuntos, (a) => `${a.disciplinaId}|${a.paiId ?? ''}|${normal(a.nome)}`, trocarAss, ['nome', 'ordem'])
    }
    if (!trocarDisc.size && !trocarVest.size && !trocarAss.size) return

    // troca as referências em tudo que aponta para disciplina, assunto ou vestibular
    const tabelasRef = [db.cartoes, db.erros, db.questoes, db.blocos, db.sessoes, db.revisoesAssunto, db.discursivas] as const
    for (const t of tabelasRef) {
      for (const r of (await t.toArray()) as { id: string; disciplinaId: string | null; assuntoId: string | null; vestibularIds?: string[] }[]) {
        const mud: Record<string, unknown> = {}
        if (r.disciplinaId && trocarDisc.has(r.disciplinaId)) mud.disciplinaId = trocarDisc.get(r.disciplinaId)
        if (r.assuntoId && trocarAss.has(r.assuntoId)) mud.assuntoId = trocarAss.get(r.assuntoId)
        if (r.vestibularIds?.some((v) => trocarVest.has(v))) mud.vestibularIds = [...new Set(r.vestibularIds.map((v) => trocarVest.get(v) ?? v))]
        if (Object.keys(mud).length) await (t as typeof db.cartoes).update(r.id, { ...mud, atualizadoEm: agora } as never)
      }
    }
  })
  return juntados
}

export interface ResultadoSync {
  /** registros que vieram da nuvem e mudaram este aparelho */
  recebidos: number
  enviado: boolean
}

export async function sincronizar(db: MedTrackDB, cfg: ConfigSync, f: typeof fetch = fetch, agora = Date.now()): Promise<ResultadoSync> {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const remoto = await lerRemoto(cfg, f)
    let recebidos = 0
    let tabelasRemotas = ''
    if (remoto) {
      const v = validarBackup(remoto.texto)
      if (!v.ok) throw new ErroSync(`O arquivo ${ARQUIVO_SYNC} no GitHub não está legível: ${v.erro}`)
      recebidos = await importarBackup(db, v.dados, 'mesclar')
      tabelasRemotas = canonico((JSON.parse(remoto.texto) as { tabelas: unknown }).tabelas)
    }
    await unificarDuplicados(db, agora)
    const local = await montarBackup(db, agora)
    if (remoto && canonico(local.tabelas) === tabelasRemotas) return { recebidos, enviado: false }
    if (await gravarRemoto(cfg, JSON.stringify(local), remoto?.sha ?? null, f, agora)) return { recebidos, enviado: true }
  }
  throw new ErroSync('Outro aparelho estava sincronizando ao mesmo tempo. Tente de novo em instantes.')
}
