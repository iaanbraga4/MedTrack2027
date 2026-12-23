import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { montarEventos } from '../domain/estatisticas'

/** Carrega o histórico inteiro e monta os eventos (atualiza sozinho quando algo muda). */
export function useHistorico() {
  return useLiveQuery(async () => {
    const [tentativas, questoes, revisoes, cartoes, erros, simulados, vestibulares] = await Promise.all([
      db.tentativas.toArray(), db.questoes.toArray(), db.registrosRevisao.toArray(), db.cartoes.toArray(),
      db.erros.toArray(), db.simulados.toArray(), db.vestibulares.toArray(),
    ])
    const mq = new Map(questoes.map((q) => [q.id, q]))
    const mc = new Map(cartoes.map((c) => [c.id, c]))
    return {
      tentativas, questoes, revisoes, cartoes, erros, simulados, vestibulares,
      eventos: montarEventos(tentativas, mq, revisoes, mc),
      eventosTempo: montarEventos(tentativas, mq, revisoes, mc, { incluirCartaoNovo: true }),
    }
  }, [])
}
