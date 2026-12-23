import type { MedTrackDB } from '../db/db'
import { novaBase } from '../db/base'
import type { Erro } from '../db/types'
import { excluirDaAgenda, novoItemAgenda } from './agenda'
import { criarCartao } from './cartoes'

export type DadosErro = Omit<Erro, 'id' | 'criadoEm' | 'atualizadoEm' | 'excluidoEm' | 'cartaoIds' | 'questaoId'> &
  Partial<Pick<Erro, 'questaoId'>>

/** Retorna a mensagem do primeiro problema, ou null se o erro pode ser salvo. */
export function validarErro(d: DadosErro): string | null {
  if (!d.disciplinaId) return 'Escolha a disciplina.'
  const o = d.origem
  if (!o.banca.trim() && !o.instituicao.trim() && !o.referencia.trim())
    return 'Informe a origem da questão (banca, instituição ou referência).'
  if (!d.raciocinioCorreto.trim()) return 'Escreva o raciocínio correto.'
  return null
}

export async function criarErro(db: MedTrackDB, d: DadosErro, agora = Date.now()): Promise<Erro> {
  const e: Erro = { ...novaBase(agora), questaoId: null, cartaoIds: [], ...d }
  await db.transaction('rw', db.erros, db.agenda, async () => {
    await db.erros.add(e)
    await db.agenda.add(novoItemAgenda('erro', e.id, agora))
  })
  return e
}

export async function atualizarErro(db: MedTrackDB, id: string, d: Partial<DadosErro>) {
  await db.erros.update(id, { ...d, atualizadoEm: Date.now() })
}

export async function excluirErro(db: MedTrackDB, id: string) {
  const agora = Date.now()
  await db.transaction('rw', db.erros, db.agenda, async () => {
    await db.erros.update(id, { excluidoEm: agora, atualizadoEm: agora })
    await excluirDaAgenda(db, 'erro', id, agora)
  })
}

export function rotuloOrigem(o: Erro['origem']): string {
  const partes = [o.banca, o.instituicao, o.ano, o.referencia].map((s) => s.trim()).filter(Boolean)
  const base = partes.join(' · ') || 'sem origem'
  return o.tipo === 'autoral' ? `AUTORAL · ${base}` : base
}

/** Frente e verso do flashcard gerado a partir de um erro. */
export function cartaoDoErro(e: Erro): { frente: string; verso: string } {
  const frente = e.raciocinioIncorreto.trim()
    ? `Onde está o erro? ${e.raciocinioIncorreto.trim()}`
    : `Qual o raciocínio correto? (${e.tipoErro})`
  const verso = [e.raciocinioCorreto.trim(), e.estrategia.trim() ? `Estratégia: ${e.estrategia.trim()}` : '']
    .filter(Boolean).join('\n')
  return { frente, verso }
}

export async function gerarFlashcardDoErro(db: MedTrackDB, erroId: string): Promise<string> {
  const e = await db.erros.get(erroId)
  if (!e) throw new Error('Erro não encontrado')
  const fv = cartaoDoErro(e)
  const c = await criarCartao(db, {
    ...fv,
    disciplinaId: e.disciplinaId,
    assuntoId: e.assuntoId,
    vestibularIds: [],
    tags: ['caderno-de-erros'],
    origem: 'erro',
    erroId: e.id,
  })
  await db.erros.update(e.id, { cartaoIds: [...e.cartaoIds, c.id], atualizadoEm: Date.now() })
  return c.id
}
