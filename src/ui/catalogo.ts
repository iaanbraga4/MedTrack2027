import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { Assunto, Disciplina, Vestibular } from '../db/types'

/** Disciplinas, assuntos e vestibulares ativos, sempre atualizados. */
export function useCatalogo() {
  const dados = useLiveQuery(async () => {
    const [d, a, v] = await Promise.all([db.disciplinas.toArray(), db.assuntos.toArray(), db.vestibulares.toArray()])
    return {
      disciplinas: d.filter((x) => x.excluidoEm == null).sort((x, y) => x.ordem - y.ordem),
      assuntos: a.filter((x) => x.excluidoEm == null).sort((x, y) => x.ordem - y.ordem || x.nome.localeCompare(y.nome)),
      vestibulares: v.filter((x) => x.excluidoEm == null),
    }
  }, [])
  const disciplinas: Disciplina[] = dados?.disciplinas ?? []
  const assuntos: Assunto[] = dados?.assuntos ?? []
  const vestibulares: Vestibular[] = dados?.vestibulares ?? []
  const porId = new Map(assuntos.map((a) => [a.id, a]))
  const discPorId = new Map(disciplinas.map((d) => [d.id, d]))

  function arvore(disciplinaId: string) {
    const out: { assunto: Assunto; nivel: 0 | 1 }[] = []
    for (const a of assuntos.filter((x) => x.disciplinaId === disciplinaId && !x.paiId)) {
      out.push({ assunto: a, nivel: 0 })
      for (const s of assuntos.filter((x) => x.paiId === a.id)) out.push({ assunto: s, nivel: 1 })
    }
    return out
  }

  /** "Biologia › Citologia › Mitocôndria" */
  function caminho(disciplinaId: string | null, assuntoId: string | null) {
    const partes: string[] = []
    if (disciplinaId) partes.push(discPorId.get(disciplinaId)?.nome ?? '?')
    const a = assuntoId ? porId.get(assuntoId) : undefined
    if (a?.paiId) partes.push(porId.get(a.paiId)?.nome ?? '?')
    if (a) partes.push(a.nome)
    return partes.join(' › ')
  }

  return { carregado: !!dados, disciplinas, assuntos, vestibulares, arvore, caminho, discPorId, porId }
}
