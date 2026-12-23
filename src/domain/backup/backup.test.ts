import { beforeEach, describe, expect, it } from 'vitest'
import { MedTrackDB, SnapshotsDB } from '../../db/db'
import { criarCartao } from '../cartoes'
import { criarErro } from '../erros'
import { responder, carregarFila } from '../revisao'
import { apagarTudo, importarBackup, montarBackup, snapshotDiario, validarBackup } from './backup'

let n = 0
let db: MedTrackDB
let sdb: SnapshotsDB

beforeEach(async () => {
  n++
  db = new MedTrackDB(`teste-${n}`)
  sdb = new SnapshotsDB(`teste-snap-${n}`)
  await db.open()
})

async function popular() {
  const disc = (await db.disciplinas.toArray())[0]
  const c = await criarCartao(db, { frente: 'Q', verso: 'R', disciplinaId: disc.id, assuntoId: null, vestibularIds: [], tags: [] })
  await criarErro(db, {
    disciplinaId: disc.id, assuntoId: null,
    origem: { tipo: 'oficial', banca: 'FUVEST', instituicao: 'USP', ano: '2025', referencia: 'Q12' },
    tipoErro: 'cálculo', raciocinioIncorreto: 'x', raciocinioCorreto: 'y', estrategia: 'z',
  })
  return c
}

describe('backup', () => {
  it('começa com 12 disciplinas e 11 vestibulares', async () => {
    expect(await db.disciplinas.count()).toBe(12)
    expect(await db.vestibulares.count()).toBe(11)
  })

  it('exportar, apagar e importar devolve tudo', async () => {
    await popular()
    const { fila } = await carregarFila(db, { tipo: 'tudo' })
    await responder(db, fila.novos[0], 3, 5000)
    const antes = await montarBackup(db)
    const texto = JSON.stringify(antes)

    await apagarTudo(db)
    expect(await db.cartoes.count()).toBe(0)

    const v = validarBackup(texto)
    expect(v.ok).toBe(true)
    if (!v.ok) return
    expect(v.resumo.cartoes).toBe(1)
    await importarBackup(db, v.dados, 'substituir')
    const depois = await montarBackup(db)
    expect(depois.tabelas).toEqual(antes.tabelas)
  })

  it('recusa arquivos que não são backup', () => {
    expect(validarBackup('isto não é json').ok).toBe(false)
    expect(validarBackup('{"a":1}').ok).toBe(false)
    expect(validarBackup(JSON.stringify({ app: 'medtrack-2027', versaoEsquema: 99, exportadoEm: '', tabelas: { disciplinas: [], assuntos: [], vestibulares: [], cartoes: [], agenda: [], registrosRevisao: [], erros: [], ajustes: [] } })).ok).toBe(false)
  })

  it('mesclar mantém a versão alterada por último', async () => {
    const c = await popular()
    const backup = await montarBackup(db)
    await db.cartoes.update(c.id, { frente: 'nova', atualizadoEm: Date.now() + 1000 })
    await importarBackup(db, backup, 'mesclar')
    expect((await db.cartoes.get(c.id))?.frente).toBe('nova')

    const backup2 = await montarBackup(db)
    ;(backup2.tabelas.cartoes[0] as Record<string, unknown>).frente = 'do arquivo'
    ;(backup2.tabelas.cartoes[0] as Record<string, unknown>).atualizadoEm = Date.now() + 5000
    await importarBackup(db, backup2, 'mesclar')
    expect((await db.cartoes.get(c.id))?.frente).toBe('do arquivo')
  })

  it('cópia automática: uma por dia, guarda as 7 últimas', async () => {
    await popular()
    const dia = 86_400_000
    const t = Date.parse('2027-01-01T12:00:00-03:00')
    expect(await snapshotDiario(db, sdb, t)).toBe(true)
    expect(await snapshotDiario(db, sdb, t + 1000)).toBe(false)
    for (let i = 1; i <= 9; i++) await snapshotDiario(db, sdb, t + i * dia)
    const datas = await sdb.snapshots.orderBy('data').keys()
    expect(datas).toHaveLength(7)
    expect(datas[0]).toBe('2027-01-04')
  })
})
