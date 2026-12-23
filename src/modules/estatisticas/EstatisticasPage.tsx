import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Assunto } from '../../db/types'
import {
  assuntoRaiz, LIMITE_DOMINADO, LIMITE_FRACO, mapaDominio, padroesDeErro, serieSemanal, taxaPor, tempoContraProva, type Dominio, type Evento, type Nivel,
} from '../../domain/estatisticas'
import { formatarTempo } from '../../domain/questoes'
import { resultadoSimulado } from '../../domain/simulados'
import { DIA } from '../../domain/tempo'
import { Barras, pct } from '../../ui/Barras'
import { useCatalogo } from '../../ui/catalogo'
import { Cartao, Pagina, Vazio } from '../../ui/componentes'
import { useHistorico } from '../../ui/useEstatisticas'

type Periodo = 30 | 90 | 0

const ESTILO_NIVEL: Record<Nivel, string> = {
  'sem dados': 'border-dashed border-slate-300 text-slate-500 dark:border-slate-700',
  fraco: 'border-red-500 bg-red-50 dark:bg-red-950/60',
  'em progresso': 'border-amber-500 bg-amber-50 dark:bg-amber-950/60',
  dominado: 'border-green-600 bg-green-50 dark:bg-green-950/60',
}
const ICONE_NIVEL: Record<Nivel, string> = { 'sem dados': '·', fraco: '▼', 'em progresso': '◆', dominado: '▲' }

function Secao({ titulo, children, sub }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <Cartao className="mb-4">
      <h2 className="text-lg font-bold">{titulo}</h2>
      {sub && <p className="mb-3 text-sm text-slate-500">{sub}</p>}
      {!sub && <div className="mb-3" />}
      {children}
    </Cartao>
  )
}

function Semanal({ eventos }: { eventos: Evento[] }) {
  const s = serieSemanal(eventos, Date.now(), 12)
  const temAlgo = s.some((x) => x.total)
  if (!temAlgo) return <p className="text-sm text-slate-500">Sem respostas nas últimas 12 semanas.</p>
  const fmt = (k: string) => k.slice(8, 10) + '/' + k.slice(5, 7)
  const ultima = [...s].reverse().find((x) => x.taxa != null)
  return (
    <>
      <p className="mb-2 text-sm">Última semana com estudo: <strong>{ultima?.taxa != null ? pct(ultima.taxa) : '—'}</strong> de acerto.</p>
      <div className="flex h-40 items-end gap-1" role="img" aria-label="Taxa de acerto por semana nas últimas 12 semanas">
        {s.map((x) => (
          <div key={x.semana} className="flex h-full flex-1 flex-col items-center justify-end" title={`Semana de ${fmt(x.semana)}: ${x.taxa == null ? 'sem estudo' : `${pct(x.taxa)} em ${x.total}`}`}>
            {x.taxa != null && <span className="mb-1 text-[10px] tabular-nums text-slate-500">{Math.round(x.taxa * 100)}</span>}
            <div className={`w-full rounded-t ${x.taxa == null ? 'bg-slate-200 dark:bg-slate-800' : 'bg-teal-600 dark:bg-teal-400'}`} style={{ height: x.taxa == null ? 2 : `${Math.max(4, x.taxa * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-500"><span>{fmt(s[0].semana)}</span><span>semana atual</span></div>
    </>
  )
}

function MapaDominio({ dominio, assuntos }: { dominio: Map<string, Dominio>; assuntos: Assunto[] }) {
  const cat = useCatalogo()
  const raizes = assuntos.filter((a) => !a.paiId)
  if (!raizes.length) return <p className="text-sm text-slate-500">Cadastre assuntos em Ajustes › Disciplinas, assuntos e vestibulares para ver o mapa.</p>
  const porDisc = cat.disciplinas.map((d) => ({ d, lista: raizes.filter((a) => a.disciplinaId === d.id) })).filter((x) => x.lista.length)
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        {(['fraco', 'em progresso', 'dominado', 'sem dados'] as Nivel[]).map((n) => (
          <span key={n} className={`rounded-full border px-2 py-0.5 ${ESTILO_NIVEL[n]}`}>{ICONE_NIVEL[n]} {n}</span>
        ))}
      </div>
      {porDisc.map(({ d, lista }) => (
        <div key={d.id} className="mb-3">
          <p className="mb-1 flex items-center gap-2 text-sm font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.cor }} />{d.nome}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {lista.map((a) => {
              const x = dominio.get(a.id)
              const nivel: Nivel = x?.nivel ?? 'sem dados'
              return (
                <div key={a.id} className={`rounded-xl border-2 p-2 ${ESTILO_NIVEL[nivel]}`}>
                  <p className="text-sm font-semibold leading-tight">{a.nome}</p>
                  <p className="text-xs">{ICONE_NIVEL[nivel]} {nivel}{x && nivel !== 'sem dados' ? ` · ${pct(x.nota)}` : ''}</p>
                  {x && <p className="text-[11px] text-slate-500">{x.eventos} resposta(s) em 90 dias</p>}
                </div>
              )
            })}
          </div>
        </div>
      ))}
      <p className="text-xs text-slate-500">
        Conta questões e revisões de cartões dos últimos 90 dias, com mais peso no que é recente (o que você fez há 14 dias vale metade de hoje). Fraco: abaixo de {pct(LIMITE_FRACO)}. Dominado: a partir de {pct(LIMITE_DOMINADO)}. Precisa de pelo menos 3 respostas recentes.
      </p>
    </>
  )
}

export function EstatisticasPage() {
  const h = useHistorico()
  const cat = useCatalogo()
  const [periodo, setPeriodo] = useState<Periodo>(30)
  const [fonte, setFonte] = useState<'questoes' | 'tudo'>('questoes')

  const dados = useMemo(() => {
    if (!h) return null
    const agora = Date.now()
    const desde = periodo ? agora - periodo * DIA : 0
    const noPeriodo = h.eventos.filter((e) => e.quando >= desde)
    const base = fonte === 'questoes' ? noPeriodo.filter((e) => e.tipo === 'questao') : noPeriodo
    const qs = noPeriodo.filter((e) => e.tipo === 'questao')
    const cs = noPeriodo.filter((e) => e.tipo === 'cartao')
    const mAssuntos = new Map(cat.assuntos.map((a) => [a.id, a]))
    return {
      base,
      qs,
      cs,
      geral: base.length ? base.reduce((s, e) => s + e.valor, 0) / base.length : null,
      retencao: cs.length ? cs.reduce((s, e) => s + e.valor, 0) / cs.length : null,
      tempoMedio: qs.length ? qs.reduce((s, e) => s + e.tempoMs, 0) / qs.length : null,
      porDisc: taxaPor(base, (e) => e.disciplinaId),
      porAssunto: taxaPor(base, (e) => assuntoRaiz(e.assuntoId, mAssuntos)),
      porBanca: taxaPor(qs, (e) => e.banca || null),
      serie: fonte === 'questoes' ? h.eventos.filter((e) => e.tipo === 'questao') : h.eventos,
      dominio: mapaDominio(h.eventos, mAssuntos, agora),
      tempoProva: tempoContraProva(h.eventos.filter((e) => e.quando >= desde), h.vestibulares),
      padroes: padroesDeErro(h.erros, desde),
      simulados: h.simulados
        .filter((s) => s.finalizadoEm && s.excluidoEm == null)
        .sort((a, b) => b.iniciadoEm - a.iniciadoEm)
        .map((s) => ({ s, r: resultadoSimulado(s, h.questoes, h.tentativas) })),
    }
  }, [h, periodo, fonte, cat.assuntos])

  if (!dados) return <Pagina titulo="Estatísticas">Carregando…</Pagina>
  const nomeDisc = (id: string) => cat.discPorId.get(id)?.nome ?? 'Sem disciplina'
  const corDisc = (id: string) => cat.discPorId.get(id)?.cor
  const semNada = h!.eventos.length === 0

  return (
    <Pagina titulo="Estatísticas">
      <div className="mb-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
        {([30, 90, 0] as Periodo[]).map((p) => (
          <button key={p} type="button" onClick={() => setPeriodo(p)} className={`min-h-11 rounded-lg text-sm font-semibold ${periodo === p ? 'bg-white shadow dark:bg-slate-950' : ''}`}>
            {p ? `${p} dias` : 'Tudo'}
          </button>
        ))}
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
        {([['questoes', 'Só questões'], ['tudo', 'Questões + cartões']] as const).map(([f, r]) => (
          <button key={f} type="button" onClick={() => setFonte(f)} className={`min-h-11 rounded-lg text-sm font-semibold ${fonte === f ? 'bg-white shadow dark:bg-slate-950' : ''}`}>{r}</button>
        ))}
      </div>

      {semNada && <Vazio>Ainda não há respostas. Resolva questões ou revise cartões e volte aqui.</Vazio>}

      {!semNada && (
        <>
          <Cartao className="mb-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div><p className="text-3xl font-bold">{dados.geral != null ? pct(dados.geral) : '—'}</p><p className="text-xs text-slate-500">acerto ({dados.base.length})</p></div>
              <div><p className="text-3xl font-bold">{dados.retencao != null ? pct(dados.retencao) : '—'}</p><p className="text-xs text-slate-500">retenção nos cartões</p></div>
              <div><p className="text-3xl font-bold">{dados.tempoMedio != null ? formatarTempo(dados.tempoMedio) : '—'}</p><p className="text-xs text-slate-500">por questão</p></div>
            </div>
          </Cartao>

          <Secao titulo="Evolução por semana" sub="Taxa de acerto em cada semana; parcial vale meia.">
            <Semanal eventos={dados.serie} />
          </Secao>

          <Secao titulo="Mapa de domínio" sub="Pelo desempenho recente, não pela média de sempre.">
            <MapaDominio dominio={dados.dominio} assuntos={cat.assuntos} />
          </Secao>

          <Secao titulo="Por disciplina">
            <Barras linhas={dados.porDisc.map((t) => ({ chave: t.chave, rotulo: nomeDisc(t.chave), fracao: t.taxa, valor: pct(t.taxa), detalhe: `${t.total}`, cor: corDisc(t.chave) }))} />
          </Secao>

          <Secao titulo="Por assunto" sub="Os 12 com mais respostas; subassuntos contam no assunto.">
            <Barras
              vazio="Ligue cartões e questões a assuntos para ver esta parte."
              linhas={dados.porAssunto.slice(0, 12).map((t) => {
                const a = cat.porId.get(t.chave)
                return { chave: t.chave, rotulo: a ? `${a.nome}` : '?', fracao: t.taxa, valor: pct(t.taxa), detalhe: `${t.total}`, cor: a ? corDisc(a.disciplinaId) : undefined }
              })}
            />
          </Secao>

          <Secao titulo="Por banca" sub="Só questões.">
            <Barras vazio="Sem questões com banca no período." linhas={dados.porBanca.map((t) => ({ chave: t.chave, rotulo: t.chave, fracao: t.taxa, valor: pct(t.taxa), detalhe: `${t.total}` }))} />
          </Secao>

          <Secao titulo="Tempo por questão contra a prova">
            {dados.tempoProva.length === 0 ? (
              <p className="text-sm text-slate-500">
                Preencha os minutos por questão de cada prova (pelo edital) em <Link to="/assuntos" className="text-teal-700 underline dark:text-teal-300">Ajustes › Disciplinas, assuntos e vestibulares › Vestibulares</Link>.
              </p>
            ) : (
              <ul className="space-y-2">
                {dados.tempoProva.map((t) => {
                  const acima = t.medioMs != null && t.medioMs > t.disponivelMs
                  return (
                    <li key={t.vestibularId} className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium">{t.nome}</span>
                      <span className="tabular-nums">
                        {t.medioMs == null ? <span className="text-slate-500">sem questões dessa banca</span> : (
                          <><strong className={acima ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}>{formatarTempo(t.medioMs)}</strong> de {formatarTempo(t.disponivelMs)} {acima ? '▲ acima' : '✓ dentro'} · {t.questoes}</>
                        )}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </Secao>

          <Secao titulo="Simulados" sub="Aproveitamento é uma estimativa: parcial vale meia questão.">
            {dados.simulados.length === 0 ? <p className="text-sm text-slate-500">Nenhum simulado entregue.</p> : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {dados.simulados.map(({ s, r }) => (
                  <li key={s.id}>
                    <Link to={`/simulados/${s.id}`} className="flex min-h-12 items-center justify-between gap-2 py-2">
                      <span>
                        <span className="font-medium">{s.nome}</span>
                        <span className="block text-xs text-slate-500">{new Date(s.iniciadoEm).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · {r.certas}/{r.total} · {formatarTempo(r.tempoMedioMs)} por questão</span>
                      </span>
                      <span className="text-right"><strong>{pct(r.aproveitamento)}</strong><span className="block text-[11px] text-slate-500">estimativa</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Secao>
        </>
      )}

      <Secao titulo="Padrões de erro" sub={`${dados.padroes.total} registro(s) no caderno ${periodo ? `nos últimos ${periodo} dias` : 'no total'}.`}>
        <Barras
          vazio="Nenhum erro registrado no período."
          linhas={dados.padroes.geral.map((p) => ({ chave: p.tipo, rotulo: p.tipo, fracao: dados.padroes.total ? p.n / dados.padroes.total : 0, valor: String(p.n) }))}
        />
        {dados.padroes.porDisciplina.length > 0 && (
          <ul className="mt-4 space-y-1 text-sm">
            {dados.padroes.porDisciplina.map((d) => (
              <li key={d.disciplinaId}>
                <strong>{d.disciplinaId === 'sem' ? 'Sem disciplina' : nomeDisc(d.disciplinaId)}</strong>: {d.tipos.slice(0, 3).map((t) => `${t.tipo} (${t.n})`).join(', ')}
              </li>
            ))}
          </ul>
        )}
      </Secao>
    </Pagina>
  )
}
