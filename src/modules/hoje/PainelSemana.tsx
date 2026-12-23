import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { alertas, diasEstudados, sequencia } from '../../domain/estatisticas'
import { tempoSemanaComSessoes } from '../../domain/plano'
import { chaveDia } from '../../domain/tempo'
import { Barras, horas } from '../../ui/Barras'
import { useCatalogo } from '../../ui/catalogo'
import { Cartao } from '../../ui/componentes'
import { useHistorico } from '../../ui/useEstatisticas'

/** Painel da tela Hoje: sequência de dias, tempo da semana por disciplina e alertas. */
export function PainelSemana() {
  const h = useHistorico()
  const cat = useCatalogo()
  const sessoes = useLiveQuery(() => db.sessoes.toArray(), [])
  const p = useMemo(() => {
    if (!h || !sessoes) return null
    const agora = Date.now()
    const comConteudo = new Set<string>()
    for (const c of h.cartoes) if (c.excluidoEm == null && !c.suspenso && c.disciplinaId) comConteudo.add(c.disciplinaId)
    for (const q of h.questoes) if (q.excluidoEm == null && q.disciplinaId) comConteudo.add(q.disciplinaId)
    const tempo = tempoSemanaComSessoes(h.eventosTempo, sessoes, agora)
    const dias = diasEstudados(h.revisoes, h.tentativas)
    for (const s of sessoes) if (s.excluidoEm == null) dias.add(chaveDia(s.fim))
    return {
      seq: sequencia(dias, agora),
      tempo,
      total: tempo.reduce((s, t) => s + t.total, 0),
      alertas: alertas({ eventos: h.eventosTempo, erros: h.erros, disciplinasComConteudo: comConteudo, nomeDisciplina: (id) => cat.discPorId.get(id)?.nome ?? '?', agora }),
    }
  }, [h, sessoes, cat.discPorId])

  if (!p || (p.total === 0 && p.seq.dias === 0 && p.alertas.length === 0)) return null
  const max = Math.max(...p.tempo.map((t) => t.total), 1)
  return (
    <>
      {p.alertas.length > 0 && (
        <Cartao className="mb-4 border-amber-400 dark:border-amber-600">
          <h2 className="mb-2 text-lg font-bold">Atenção</h2>
          <ul className="space-y-1 text-sm">
            {p.alertas.slice(0, 5).map((a) => (
              <li key={a.texto} className="flex gap-2"><span aria-hidden="true">{a.tipo === 'padrao-erro' ? '✗' : '⏸'}</span><span>{a.texto}</span></li>
            ))}
          </ul>
          {p.alertas.some((a) => a.tipo === 'padrao-erro') && <Link to="/erros" className="mt-2 inline-block text-sm text-teal-700 underline dark:text-teal-300">Ver o caderno de erros</Link>}
        </Cartao>
      )}
      <Cartao className="mb-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Sua semana</h2>
            <p className="text-sm text-slate-500">{horas(p.total)} de estudo nos últimos 7 dias (timer, revisões e questões)</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold">{p.seq.dias}</p>
            <p className="text-xs text-slate-500">{p.seq.dias === 1 ? 'dia seguido' : 'dias seguidos'}{!p.seq.estudouHoje && p.seq.dias > 0 ? ' (estude hoje para manter)' : ''}</p>
          </div>
        </div>
        <Barras
          vazio="Nenhum tempo registrado nesta semana."
          linhas={p.tempo.map((t) => ({ chave: t.chave, rotulo: cat.discPorId.get(t.chave)?.nome ?? '?', cor: cat.discPorId.get(t.chave)?.cor, fracao: t.total / max, valor: horas(t.total) }))}
        />
        <Link to="/estatisticas" className="mt-3 inline-block font-semibold text-teal-700 dark:text-teal-300">Ver estatísticas</Link>
      </Cartao>
    </>
  )
}
