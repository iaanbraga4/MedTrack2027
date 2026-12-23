// Backup em JSON: exportar, validar, importar (substituir ou mesclar) e cópias automáticas diárias.
import { z } from 'zod'
import { TABELAS, VERSAO_ESQUEMA, type MedTrackDB, type NomeTabela, type SnapshotsDB } from '../../db/db'
import { chaveDia } from '../tempo'
import { disciplinasIniciais, vestibularesIniciais } from '../../db/seed'

const registro = z.looseObject({ id: z.string() })
const ajuste = z.looseObject({ chave: z.string() })

export const esquemaBackup = z.object({
  app: z.literal('medtrack-2027'),
  versaoEsquema: z.number().int().positive(),
  exportadoEm: z.string(),
  tabelas: z.object({
    disciplinas: z.array(registro),
    assuntos: z.array(registro),
    vestibulares: z.array(registro),
    cartoes: z.array(registro),
    agenda: z.array(registro),
    registrosRevisao: z.array(registro),
    erros: z.array(registro),
    ajustes: z.array(ajuste),
    // Fase 2 (esquema 2); backups do esquema 1 não têm estas tabelas
    questoes: z.array(registro).default([]),
    tentativas: z.array(registro).default([]),
    simulados: z.array(registro).default([]),
    // Fase 4 (esquema 3)
    blocos: z.array(registro).default([]),
    sessoes: z.array(registro).default([]),
    revisoesAssunto: z.array(registro).default([]),
    // Fase 5 (esquema 4)
    redacoes: z.array(registro).default([]),
    discursivas: z.array(registro).default([]),
  }),
})

export type ArquivoBackup = z.infer<typeof esquemaBackup>

export async function montarBackup(db: MedTrackDB, agora = Date.now()): Promise<ArquivoBackup> {
  const tabelas = {} as Record<NomeTabela, unknown[]>
  await db.transaction('r', TABELAS.map((t) => db.table(t)), async () => {
    for (const t of TABELAS) tabelas[t] = await db.table(t).toArray()
  })
  return {
    app: 'medtrack-2027',
    versaoEsquema: VERSAO_ESQUEMA,
    exportadoEm: new Date(agora).toISOString(),
    tabelas: tabelas as ArquivoBackup['tabelas'],
  }
}

export function nomeArquivoBackup(agora = Date.now()) {
  return `medtrack-backup-${chaveDia(agora + 4 * 3_600_000)}.json`
}

export type Validacao =
  | { ok: true; dados: ArquivoBackup; resumo: Record<NomeTabela, number> }
  | { ok: false; erro: string }

/** Converte backups de versões antigas do esquema para a atual. */
function migrar(d: ArquivoBackup): ArquivoBackup {
  // esquemas 1 a 3 → 4: tabelas novas entram vazias (o zod já preencheu com [])
  return { ...d, versaoEsquema: VERSAO_ESQUEMA }
}

export function validarBackup(texto: string): Validacao {
  let json: unknown
  try {
    json = JSON.parse(texto)
  } catch {
    return { ok: false, erro: 'O arquivo não é um JSON válido.' }
  }
  const r = esquemaBackup.safeParse(json)
  if (!r.success) {
    return { ok: false, erro: 'Este arquivo não parece um backup do MedTrack 2027.' }
  }
  if (r.data.versaoEsquema > VERSAO_ESQUEMA) {
    return { ok: false, erro: 'Este backup veio de uma versão mais nova do app. Atualize o app e tente de novo.' }
  }
  const dados = migrar(r.data)
  const resumo = {} as Record<NomeTabela, number>
  for (const t of TABELAS) resumo[t] = dados.tabelas[t].length
  return { ok: true, dados, resumo }
}

export type ModoImportacao = 'substituir' | 'mesclar'

/** Retorna quantos registros foram gravados. */
export async function importarBackup(db: MedTrackDB, dados: ArquivoBackup, modo: ModoImportacao): Promise<number> {
  let gravados = 0
  await db.transaction('rw', TABELAS.map((t) => db.table(t)), async () => {
    for (const t of TABELAS) {
      const tabela = db.table(t)
      const vindos = dados.tabelas[t] as Record<string, unknown>[]
      if (modo === 'substituir') {
        await tabela.clear()
        await tabela.bulkPut(vindos)
        gravados += vindos.length
        continue
      }
      // Mesclar: vence o registro alterado por último.
      const chave = t === 'ajustes' ? 'chave' : 'id'
      const existentes = new Map((await tabela.toArray()).map((r: Record<string, unknown>) => [r[chave], r]))
      const gravar = vindos.filter((v) => {
        const atual = existentes.get(v[chave])
        if (!atual) return true
        return Number(v.atualizadoEm ?? 0) > Number(atual.atualizadoEm ?? 0)
      })
      await tabela.bulkPut(gravar)
      gravados += gravar.length
    }
  })
  return gravados
}

export async function temDados(db: MedTrackDB): Promise<boolean> {
  return (await db.cartoes.count()) + (await db.erros.count()) > 0
}

export const MAX_SNAPSHOTS = 7

/** Cria a cópia do dia se ainda não existir; mantém as 7 mais recentes. Retorna true se criou. */
export async function snapshotDiario(db: MedTrackDB, sdb: SnapshotsDB, agora = Date.now()): Promise<boolean> {
  if (!(await temDados(db))) return false
  const data = chaveDia(agora)
  if (await sdb.snapshots.get(data)) return false
  const conteudo = JSON.stringify(await montarBackup(db, agora))
  await sdb.snapshots.put({ data, criadoEm: agora, conteudo })
  const todas = (await sdb.snapshots.orderBy('data').keys()) as string[]
  const sobrando = todas.length - MAX_SNAPSHOTS
  if (sobrando > 0) await sdb.snapshots.bulkDelete(todas.slice(0, sobrando))
  return true
}

/** Apaga tudo e volta ao estado inicial (disciplinas e vestibulares padrão). */
export async function apagarTudo(db: MedTrackDB) {
  await db.transaction('rw', TABELAS.map((t) => db.table(t)), async () => {
    for (const t of TABELAS) await db.table(t).clear()
    await db.disciplinas.bulkAdd(disciplinasIniciais())
    await db.vestibulares.bulkAdd(vestibularesIniciais())
  })
}
