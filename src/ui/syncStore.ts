// Configuração e estado da sincronização. A chave do GitHub fica só neste aparelho (localStorage),
// fora do banco e, portanto, fora do backup e do próprio arquivo sincronizado.
import { useSyncExternalStore } from 'react'
import { db } from '../db/db'
import { ErroSync, sincronizar, type ConfigSync } from '../domain/sync'

const CONFIG = 'medtrack-sync'
const ESTADO = 'medtrack-sync-estado'

export interface EstadoSync {
  ultimo: number | null
  erro: string | null
  recebidos: number
  rodando: boolean
}

const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

function lerJson<T>(chave: string, padrao: T): T {
  try { return { ...padrao, ...JSON.parse(localStorage.getItem(chave) ?? 'null') } } catch { return padrao }
}

let estado: EstadoSync = typeof localStorage === 'undefined'
  ? { ultimo: null, erro: null, recebidos: 0, rodando: false }
  : { ...lerJson<EstadoSync>(ESTADO, { ultimo: null, erro: null, recebidos: 0, rodando: false }), rodando: false }

function definir(e: Partial<EstadoSync>) {
  estado = { ...estado, ...e }
  try { localStorage.setItem(ESTADO, JSON.stringify(estado)) } catch { /* segue na memória */ }
  avisar()
}

export function lerConfigSync(): ConfigSync | null {
  const c = lerJson<ConfigSync | null>(CONFIG, null)
  return c && c.repo && c.token ? c : null
}
export function salvarConfigSync(c: ConfigSync) {
  localStorage.setItem(CONFIG, JSON.stringify(c))
  definir({ erro: null, ultimo: null })
}
export function desligarSync() {
  localStorage.removeItem(CONFIG)
  definir({ erro: null, ultimo: null, recebidos: 0 })
}

export function useSync(): EstadoSync {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => estado, () => estado)
}

let ultimoAuto = 0

/** Sincroniza agora. Automática: no máximo uma vez por minuto e só on-line. */
export async function sincronizarAgora(automatica = false): Promise<void> {
  const cfg = lerConfigSync()
  if (!cfg || estado.rodando) return
  if (automatica) {
    if (navigator.onLine === false || Date.now() - ultimoAuto < 60_000) return
    ultimoAuto = Date.now()
  }
  definir({ rodando: true })
  try {
    const r = await sincronizar(db, cfg)
    definir({ rodando: false, erro: null, ultimo: Date.now(), recebidos: r.recebidos })
  } catch (e) {
    definir({ rodando: false, erro: e instanceof ErroSync ? e.message : 'Não consegui sincronizar. Tento de novo mais tarde.' })
  }
}
