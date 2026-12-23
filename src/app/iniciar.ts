import { db, snapshotsDb } from '../db/db'
import { snapshotDiario } from '../domain/backup/backup'

/** Tarefas de abertura: pedir armazenamento persistente e fazer a cópia automática do dia. */
export async function iniciar() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch { /* navegador sem suporte: segue normal */ }
  try {
    await db.open()
    await snapshotDiario(db, snapshotsDb)
  } catch (e) {
    console.error('Falha na cópia automática', e)
  }
}
