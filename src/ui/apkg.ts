// Carrega o SQLite (sql.js) só quando você exporta um .apkg, para não pesar na abertura do app.
import type { CartaoApkg } from '../domain/anki/apkg'

export async function montarApkg(cartoes: CartaoApkg[]): Promise<Uint8Array> {
  const [{ default: initSqlJs }, { default: wasmUrl }, { gerarApkg }] = await Promise.all([
    import('sql.js'),
    import('sql.js/dist/sql-wasm-browser.wasm?url'),
    import('../domain/anki/apkg'),
  ])
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  return gerarApkg(SQL, cartoes)
}
