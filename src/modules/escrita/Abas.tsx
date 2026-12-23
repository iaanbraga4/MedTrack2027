import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../../db/db'
import type { BancaRedacao } from '../../db/types'
import { rotuloOrigem } from '../../domain/erros'
import { evolucao, GRADES, mediaDiscursivas, mediaPorCriterio, nomeBanca, notaTotal, recorrentes } from '../../domain/escrita'
import { Barras, pct } from '../../ui/Barras'
import { useCatalogo } from '../../ui/catalogo'
import { BotaoLink, Cartao, Etiqueta, Vazio } from '../../ui/componentes'
import { resumo } from '../../ui/Markdown'

const dataBr = (d: string) => d.split('-').reverse().join('/')

export function AbaRedacao() {
  const redacoes = useLiveQuery(async () => (await db.redacoes.toArray()).filter((r) => r.excluidoEm == null), [])
  const [banca, setBanca] = useState<string>('')
  if (!redacoes) return null
  const bancas = [...new Set(redacoes.map((r) => nomeBanca(r)))]
  const lista = redacoes.filter((r) => !banca || nomeBanca(r) === banca).sort((a, b) => b.data.localeCompare(a.data))
  const pontos = evolucao(redacoes, banca || undefined).slice(-12)
  const probs = recorrentes([...lista].reverse().map((r) => r.problemas))
  const bancaGrade = (redacoes.find((r) => nomeBanca(r) === banca)?.banca ?? null) as BancaRedacao | null
  const medias = bancaGrade && bancaGrade !== 'OUTRA' ? mediaPorCriterio(redacoes, bancaGrade) : []

  return (
    <>
      <BotaoLink to="/redacoes/nova" className="mb-3 w-full">+ Registrar redação corrigida</BotaoLink>
      {redacoes.length === 0 && <Vazio>Registre cada redação corrigida com a nota de cada critério. O app mostra a evolução e os problemas que se repetem.</Vazio>}
      {bancas.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {['', ...bancas].map((b) => (
            <button key={b || 'todas'} type="button" onClick={() => setBanca(b)} className={`min-h-10 rounded-full px-3 text-sm font-semibold ${banca === b ? 'bg-teal-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>{b || 'Todas'}</button>
          ))}
        </div>
      )}
      {pontos.length > 0 && (
        <Cartao className="mb-4">
          <h2 className="font-bold">Evolução das notas</h2>
          <p className="mb-3 text-sm text-slate-500">{banca ? 'Nota de cada redação.' : 'Em % do máximo de cada banca, para comparar bancas diferentes.'}</p>
          <div className="flex h-40 items-end gap-1" role="img" aria-label="Notas das últimas redações, da mais antiga para a mais recente">
            {pontos.map((p) => (
              <div key={p.id} className="flex h-full flex-1 flex-col items-center justify-end" title={`${dataBr(p.data)} · ${p.banca}: ${+p.pontos.toFixed(1)} de ${p.maximo}`}>
                <span className="mb-1 text-[10px] tabular-nums text-slate-500">{banca ? +p.pontos.toFixed(1) : Math.round(p.fracao * 100)}</span>
                <div className="w-full rounded-t bg-teal-600 dark:bg-teal-400" style={{ height: `${Math.max(3, p.fracao * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-500"><span>{dataBr(pontos[0].data)}</span><span>{dataBr(pontos[pontos.length - 1].data)}</span></div>
        </Cartao>
      )}
      {medias.length > 0 && medias.some((m) => m.media != null) && (
        <Cartao className="mb-4">
          <h2 className="font-bold">Onde você perde ponto ({banca})</h2>
          <p className="mb-3 text-sm text-slate-500">Média das últimas {Math.max(...medias.map((m) => m.redacoes))} redações em cada critério.</p>
          <Barras linhas={[...medias].filter((m) => m.media != null).sort((a, b) => (a.fracao ?? 0) - (b.fracao ?? 0)).map((m) => ({
            chave: m.criterio.id, rotulo: m.criterio.nome, fracao: m.fracao ?? 0, valor: `${+m.media!.toFixed(1)} de ${m.criterio.max}`,
          }))} />
        </Cartao>
      )}
      {probs.length > 0 && (
        <Cartao className="mb-4">
          <h2 className="font-bold">Problemas recorrentes</h2>
          <p className="mb-3 text-sm text-slate-500">Nas últimas {probs[0].de} correções.</p>
          <Barras linhas={probs.slice(0, 8).map((p) => ({ chave: p.problema, rotulo: p.problema, fracao: p.vezes / p.de, valor: `${p.vezes} de ${p.de}` }))} />
        </Cartao>
      )}
      <ul className="space-y-2">
        {lista.map((r) => {
          const t = notaTotal(r)
          return (
            <li key={r.id}>
              <Link to={`/redacoes/${r.id}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex-1">
                  <p className="font-semibold">{r.tema}</p>
                  <p className="text-sm text-slate-500">{dataBr(r.data)} · {nomeBanca(r)}{r.zerada ? ' · zerada' : ''}</p>
                </div>
                <span className="text-right font-bold tabular-nums">{+t.pontos.toFixed(1)}<span className="block text-[11px] font-normal text-slate-500">de {t.maximo}</span></span>
              </Link>
            </li>
          )
        })}
      </ul>
      <p className="mt-4 text-xs text-slate-500">Grades: {Object.values(GRADES).map((g) => g.nome).join(', ')} e outra banca com os seus critérios. Em cada banca, o app mostra de onde veio a grade.</p>
    </>
  )
}

export function AbaDiscursivas() {
  const cat = useCatalogo()
  const lista = useLiveQuery(async () => (await db.discursivas.toArray()).filter((d) => d.excluidoEm == null).sort((a, b) => b.data.localeCompare(a.data)), [])
  if (!lista) return null
  const medias = mediaDiscursivas(lista)
  const faltas = recorrentes([...lista].reverse().map((d) => d.faltas), 20)
  return (
    <>
      <BotaoLink to="/discursivas/nova" className="mb-3 w-full">+ Registrar discursiva</BotaoLink>
      {lista.length === 0 && <Vazio>Registre suas respostas discursivas com a nota estimada, o que faltou e a resposta ideal. Ao resolver uma discursiva do banco, há um atalho que já preenche tudo.</Vazio>}
      {medias.length > 0 && (
        <Cartao className="mb-4">
          <h2 className="mb-3 font-bold">Nota estimada por disciplina</h2>
          <Barras linhas={medias.map((m) => ({ chave: m.disciplinaId, rotulo: cat.discPorId.get(m.disciplinaId)?.nome ?? '?', cor: cat.discPorId.get(m.disciplinaId)?.cor, fracao: m.media / 10, valor: String(+m.media.toFixed(1)).replace('.', ','), detalhe: `${m.n}` }))} />
        </Cartao>
      )}
      {faltas.length > 0 && (
        <Cartao className="mb-4">
          <h2 className="font-bold">O que mais falta</h2>
          <p className="mb-3 text-sm text-slate-500">Nas últimas {faltas[0].de} discursivas.</p>
          <Barras linhas={faltas.slice(0, 8).map((f) => ({ chave: f.problema, rotulo: f.problema, fracao: f.vezes / f.de, valor: `${f.vezes} de ${f.de}` }))} />
        </Cartao>
      )}
      <ul className="space-y-2">
        {lista.map((d) => (
          <li key={d.id}>
            <Link to={`/discursivas/${d.id}`} className="block rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                {d.origem.tipo === 'autoral' && <Etiqueta forte>AUTORAL</Etiqueta>}
                <Etiqueta>{rotuloOrigem({ ...d.origem, tipo: 'oficial' })}</Etiqueta>
                {d.disciplinaId && <Etiqueta cor={cat.discPorId.get(d.disciplinaId)?.cor}>{cat.caminho(d.disciplinaId, d.assuntoId)}</Etiqueta>}
                <span className="ml-auto font-bold">{d.notaEstimada ?? '—'}<span className="text-xs font-normal text-slate-500">/10</span></span>
              </div>
              <p className="font-medium">{resumo(d.enunciado)}</p>
              {d.oQueFaltou && <p className="text-sm text-slate-500">Faltou: {resumo(d.oQueFaltou, 90)}</p>}
            </Link>
          </li>
        ))}
      </ul>
      {lista.length > 0 && <p className="mt-3 text-xs text-slate-500">Média geral: {pct(lista.filter((d) => d.notaEstimada != null).reduce((s, d) => s + d.notaEstimada!, 0) / Math.max(1, lista.filter((d) => d.notaEstimada != null).length) / 10)} da nota máxima.</p>}
    </>
  )
}
