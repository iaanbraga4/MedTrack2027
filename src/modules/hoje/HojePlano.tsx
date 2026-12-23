import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { blocosDoDia, diaSemanaDeEstudo, revisoesDeHoje } from '../../domain/plano'
import { formatarTempo } from '../../domain/questoes'
import { focoEfetivo, restanteFase, rodando } from '../../domain/timer'
import { useCatalogo } from '../../ui/catalogo'
import { BotaoLink, Cartao } from '../../ui/componentes'
import { useAgora } from '../../ui/tempo'
import { useTimer } from '../../ui/timerStore'
import { ListaRevisoes } from '../plano/PlanoPage'

/** Na tela Hoje: timer em andamento, blocos do cronograma de hoje e revisões 24h/7d/30d. */
export function HojePlano() {
  const cat = useCatalogo()
  const t = useTimer()
  const agora = useAgora(1000, !!t)
  const dados = useLiveQuery(async () => {
    const [blocos, revisoes, sessoes] = await Promise.all([db.blocos.toArray(), db.revisoesAssunto.toArray(), db.sessoes.toArray()])
    return { blocos, revisoes, sessoes }
  }, [])
  if (!dados) return null
  const hoje = blocosDoDia(dados.blocos, diaSemanaDeEstudo(Date.now()))
  const feitosHoje = new Set(dados.sessoes.filter((s) => s.blocoId && s.fim > Date.now() - 20 * 3_600_000).map((s) => s.blocoId))
  const revisoes = revisoesDeHoje(dados.revisoes, Date.now())

  return (
    <>
      {t && (
        <Cartao className="mb-4 border-teal-500">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="font-semibold">{t.fase === 'fimFoco' ? 'Foco concluído' : t.fase === 'pausa' ? 'Em pausa' : rodando(t) ? 'Estudando agora' : 'Timer parado'}</p>
              <p className="text-sm text-slate-500">{t.disciplinaId ? cat.caminho(t.disciplinaId, t.assuntoId) : 'Sem disciplina'} · {formatarTempo(focoEfetivo(t, agora))}{restanteFase(t, agora) != null ? ` · faltam ${formatarTempo(restanteFase(t, agora)!)}` : ''}</p>
            </div>
            <BotaoLink to="/timer">Abrir</BotaoLink>
          </div>
        </Cartao>
      )}
      {revisoes.length > 0 && (
        <Cartao className="mb-4">
          <h2 className="mb-2 text-lg font-bold">Revisões de assunto ({revisoes.length})</h2>
          <ListaRevisoes revisoes={revisoes.slice(0, 6)} />
          {revisoes.length > 6 && <BotaoLink to="/plano?aba=revisoes" variante="fantasma" className="mt-2 w-full">Ver todas</BotaoLink>}
        </Cartao>
      )}
      {hoje.length > 0 && (
        <Cartao className="mb-4">
          <h2 className="mb-2 text-lg font-bold">Cronograma de hoje</h2>
          <ul className="space-y-2">
            {hoje.map((b) => {
              const p = new URLSearchParams({ atividade: b.atividade, bloco: b.id })
              if (b.disciplinaId) p.set('disciplina', b.disciplinaId)
              if (b.assuntoId) p.set('assunto', b.assuntoId)
              return (
                <li key={b.id} className="flex items-center gap-2">
                  <div className="flex-1">
                    <p className="text-sm tabular-nums text-slate-500">{b.inicio}–{b.fim} · {b.atividade}{feitosHoje.has(b.id) ? ' · ✓ feito' : ''}</p>
                    <p className="font-semibold">{b.disciplinaId ? cat.caminho(b.disciplinaId, b.assuntoId) : 'Outro'}</p>
                  </div>
                  {!t && !feitosHoje.has(b.id) && <BotaoLink to={`/timer?${p}`} variante="secundario">Começar</BotaoLink>}
                </li>
              )
            })}
          </ul>
        </Cartao>
      )}
    </>
  )
}
