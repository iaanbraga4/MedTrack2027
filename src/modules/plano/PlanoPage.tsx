import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { RevisaoAssunto } from '../../db/types'
import { taxaPor } from '../../domain/estatisticas'
import {
  blocosDoDia, DIAS_SEMANA, diaSemanaDeEstudo, diasDeAtraso, distribuicaoSugerida, duracaoBlocoMin, ETAPAS, marcarRevisaoFeita, minutosPorDisciplina, revisoesDeHoje,
} from '../../domain/plano'
import { chaveDia, DIA } from '../../domain/tempo'
import { horas, pct } from '../../ui/Barras'
import { useCatalogo } from '../../ui/catalogo'
import { Botao, BotaoLink, Cartao, Entrada, Etiqueta, Pagina, Rotulo, Selecao, Vazio } from '../../ui/componentes'
import { useHistorico } from '../../ui/useEstatisticas'

function urlTimer(b: { disciplinaId: string | null; assuntoId: string | null; atividade: string; id?: string }) {
  const p = new URLSearchParams({ atividade: b.atividade })
  if (b.disciplinaId) p.set('disciplina', b.disciplinaId)
  if (b.assuntoId) p.set('assunto', b.assuntoId)
  if (b.id) p.set('bloco', b.id)
  return `/timer?${p}`
}

function Semana({ dia, setDia }: { dia: number; setDia: (d: number) => void }) {
  const cat = useCatalogo()
  const blocos = useLiveQuery(() => db.blocos.toArray(), []) ?? []
  const doDia = blocosDoDia(blocos, dia)
  const porDisc = [...minutosPorDisciplina(blocos).entries()].sort((a, b) => b[1] - a[1])
  const total = porDisc.reduce((s, [, m]) => s + m, 0)
  const hoje = diaSemanaDeEstudo(Date.now())
  return (
    <>
      <div className="mb-3 grid grid-cols-7 gap-1">
        {DIAS_SEMANA.map((nome, d) => (
          <button key={d} type="button" onClick={() => setDia(d)} aria-pressed={dia === d}
            className={`min-h-12 rounded-lg text-sm font-semibold ${dia === d ? 'bg-teal-600 text-white' : 'bg-slate-200 dark:bg-slate-800'} ${d === hoje && dia !== d ? 'ring-2 ring-teal-600' : ''}`}>
            {nome.slice(0, 3)}
            <span className="block text-[10px] font-normal">{blocosDoDia(blocos, d).length || ''}</span>
          </button>
        ))}
      </div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">{DIAS_SEMANA[dia]}{dia === hoje ? ' (hoje)' : ''}</h2>
        <BotaoLink to={`/plano/bloco/novo?dia=${dia}`} variante="secundario">+ Bloco</BotaoLink>
      </div>
      {doDia.length === 0 && <Vazio>Nenhum bloco neste dia. Monte a sua rotina do jeito que funciona para você.</Vazio>}
      <ul className="mb-4 space-y-2">
        {doDia.map((b) => (
          <li key={b.id}>
            <Cartao className="flex items-center gap-3 p-3">
              <Link to={`/plano/bloco/${b.id}`} className="flex-1">
                <p className="text-sm tabular-nums text-slate-500">{b.inicio}–{b.fim} · {duracaoBlocoMin(b)} min · {b.atividade}</p>
                <p className="flex items-center gap-2 font-semibold">
                  {b.disciplinaId && <span className="h-2.5 w-2.5 rounded-full" style={{ background: cat.discPorId.get(b.disciplinaId)?.cor }} />}
                  {b.disciplinaId ? cat.caminho(b.disciplinaId, b.assuntoId) : 'Outro'}
                </p>
                {b.nota && <p className="text-sm text-slate-500">{b.nota}</p>}
              </Link>
              <BotaoLink to={urlTimer(b)}>Começar</BotaoLink>
            </Cartao>
          </li>
        ))}
      </ul>
      {total > 0 && (
        <Cartao>
          <p className="mb-2 font-semibold">Na semana: {horas(total * 60_000)}</p>
          <ul className="space-y-1 text-sm">
            {porDisc.map(([d, m]) => (
              <li key={d} className="flex justify-between"><span>{cat.discPorId.get(d)?.nome ?? '?'}</span><span className="tabular-nums">{horas(m * 60_000)}</span></li>
            ))}
          </ul>
        </Cartao>
      )}
    </>
  )
}

function Distribuicao() {
  const cat = useCatalogo()
  const h = useHistorico()
  const blocos = useLiveQuery(() => db.blocos.toArray(), []) ?? []
  const noCron = minutosPorDisciplina(blocos)
  const totalCron = [...noCron.values()].reduce((a, b) => a + b, 0)
  const [horasSemana, setHorasSemana] = useState<number | null>(null)
  const totalMin = (horasSemana ?? (totalCron ? totalCron / 60 : 30)) * 60
  const linhas = useMemo(() => {
    const desde = Date.now() - 30 * DIA
    const taxas = new Map(taxaPor((h?.eventos ?? []).filter((e) => e.quando >= desde), (e) => e.disciplinaId).filter((t) => t.total >= 5).map((t) => [t.chave, t.taxa]))
    return distribuicaoSugerida(cat.disciplinas, taxas, totalMin, noCron)
  }, [h, cat.disciplinas, totalMin, blocos]) // eslint-disable-line react-hooks/exhaustive-deps
  const porId = new Map(linhas.map((l) => [l.disciplinaId, l]))

  return (
    <>
      <p className="mb-3 text-sm text-slate-500">
        Sugestão, não regra: cada disciplina recebe tempo pelo peso que ela tem nas suas provas e por quanto você erra nela nos últimos 30 dias (com pelo menos 5 respostas; sem isso conta como 50%). Peso 0 tira a disciplina da conta.
      </p>
      <Rotulo texto="Horas de estudo por semana" dica={totalCron ? `Seu cronograma soma ${horas(totalCron * 60_000)}.` : 'Seu cronograma ainda não tem blocos.'}>
        <Entrada type="number" min={1} max={100} inputMode="numeric" value={Math.round(totalMin / 60)} onChange={(e) => setHorasSemana(Math.max(1, Number(e.target.value) || 1))} />
      </Rotulo>
      <ul className="space-y-2">
        {[...cat.disciplinas]
          .sort((a, b) => (porId.get(b.id)?.fracao ?? -1) - (porId.get(a.id)?.fracao ?? -1))
          .map((d) => {
            const l = porId.get(d.id)
            const peso = d.peso ?? 1
            const dif = l ? l.noCronogramaMin - l.sugeridoMin : 0
            return (
              <li key={d.id}>
                <Cartao className="p-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.cor }} />
                    <span className="flex-1 font-semibold">{d.nome}</span>
                    <label className="flex items-center gap-1 text-sm">
                      Peso
                      <Selecao aria-label={`Peso de ${d.nome}`} className="w-16 py-2" value={String(peso)} onChange={(e) => db.disciplinas.update(d.id, { peso: Number(e.target.value), atualizadoEm: Date.now() })}>
                        {[0, 1, 2, 3, 4, 5].map((p) => <option key={p} value={p}>{p}</option>)}
                      </Selecao>
                    </label>
                  </div>
                  {l ? (
                    <>
                      <p className="mt-1 text-sm">
                        Sugerido <strong>{horas(l.sugeridoMin * 60_000)}</strong> · no cronograma {horas(l.noCronogramaMin * 60_000)}
                        {Math.abs(dif) >= 30 && <span className={dif < 0 ? ' text-amber-600 dark:text-amber-400' : ' text-slate-500'}> ({dif < 0 ? `faltam ${horas(-dif * 60_000)}` : `${horas(dif * 60_000)} a mais`})</span>}
                      </p>
                      <p className="text-xs text-slate-500">Acerto recente: {l.taxa == null ? 'sem dados (conta como 50%)' : pct(l.taxa)}</p>
                    </>
                  ) : <p className="mt-1 text-sm text-slate-500">Fora da conta (peso 0).</p>}
                </Cartao>
              </li>
            )
          })}
      </ul>
    </>
  )
}

export function ListaRevisoes({ revisoes, compacta }: { revisoes: RevisaoAssunto[]; compacta?: boolean }) {
  const cat = useCatalogo()
  const agora = Date.now()
  return (
    <ul className="space-y-2">
      {revisoes.map((r) => {
        const atraso = diasDeAtraso(r, agora)
        const p = new URLSearchParams({ tipo: 'tudo' })
        if (r.disciplinaId) p.set('disciplina', r.disciplinaId)
        if (r.assuntoId) p.set('assunto', r.assuntoId)
        return (
          <li key={r.id} className="flex items-center gap-2">
            <div className="flex-1">
              <p className="font-semibold">{cat.caminho(r.disciplinaId, r.assuntoId) || 'Sem disciplina'}</p>
              <p className="text-xs text-slate-500">
                Revisão de {ETAPAS[r.etapa].rotulo}
                {r.feitaEm ? ' · feita' : atraso > 0 ? ` · ${atraso} dia(s) de atraso` : atraso < 0 ? ` · em ${-atraso} dia(s)` : ' · hoje'}
              </p>
              {!compacta && !r.feitaEm && <Link to={`/revisar?${p}`} className="text-xs text-teal-700 underline dark:text-teal-300">Revisar cartões e erros deste assunto</Link>}
            </div>
            {!r.feitaEm && <Botao variante="secundario" onClick={() => marcarRevisaoFeita(db, r.id)}>Revisei</Botao>}
          </li>
        )
      })}
    </ul>
  )
}

function Revisoes() {
  const todas = useLiveQuery(() => db.revisoesAssunto.toArray(), []) ?? []
  const agora = Date.now()
  const hoje = chaveDia(agora)
  const vencidas = revisoesDeHoje(todas, agora)
  const proximas = todas.filter((r) => r.excluidoEm == null && !r.feitaEm && r.vence > hoje).sort((a, b) => a.vence.localeCompare(b.vence)).slice(0, 20)
  const feitas = todas.filter((r) => r.feitaEm && r.feitaEm > agora - 7 * DIA).sort((a, b) => (b.feitaEm ?? 0) - (a.feitaEm ?? 0))
  return (
    <>
      <p className="mb-3 text-sm text-slate-500">Quando você encerra uma sessão de teoria no timer, o app agenda as revisões de 24 horas, 7 dias e 30 dias daquele assunto.</p>
      <Cartao className="mb-4">
        <h2 className="mb-2 font-bold">Para hoje {vencidas.length > 0 && <Etiqueta forte>{vencidas.length}</Etiqueta>}</h2>
        {vencidas.length ? <ListaRevisoes revisoes={vencidas} /> : <p className="text-sm text-slate-500">Nenhuma revisão de assunto para hoje.</p>}
      </Cartao>
      {proximas.length > 0 && <Cartao className="mb-4"><h2 className="mb-2 font-bold">Próximas</h2><ListaRevisoes revisoes={proximas} compacta /></Cartao>}
      {feitas.length > 0 && <Cartao><h2 className="mb-2 font-bold">Feitas nos últimos 7 dias</h2><ListaRevisoes revisoes={feitas} compacta /></Cartao>}
    </>
  )
}

export function PlanoPage() {
  const [sp, setSp] = useSearchParams()
  const aba = (sp.get('aba') as 'semana' | 'distribuicao' | 'revisoes') || 'semana'
  const dia = sp.get('dia') != null ? Number(sp.get('dia')) : diaSemanaDeEstudo(Date.now())
  const ir = (p: Record<string, string>) => setSp({ aba, dia: String(dia), ...p }, { replace: true })
  return (
    <Pagina titulo="Plano" acao={<BotaoLink to="/timer">Timer</BotaoLink>}>
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
        {([['semana', 'Semana'], ['distribuicao', 'Distribuição'], ['revisoes', 'Revisões']] as const).map(([a, r]) => (
          <button key={a} type="button" onClick={() => ir({ aba: a })} className={`min-h-11 rounded-lg text-sm font-semibold ${aba === a ? 'bg-white shadow dark:bg-slate-950' : ''}`}>{r}</button>
        ))}
      </div>
      {aba === 'semana' && <Semana dia={dia} setDia={(d) => ir({ dia: String(d) })} />}
      {aba === 'distribuicao' && <Distribuicao />}
      {aba === 'revisoes' && <Revisoes />}
    </Pagina>
  )
}
