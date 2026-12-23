import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../../db/db'
import { idsDoAssunto, passaFiltro } from '../../domain/revisao'
import { formatarIntervalo } from '../../domain/srs/srs'
import { useCatalogo } from '../../ui/catalogo'
import { BotaoLink, Entrada, Etiqueta, Pagina, Rotulo, Selecao, Vazio } from '../../ui/componentes'
import { resumo } from '../../ui/Markdown'
import { SeletorAssunto } from '../../ui/SeletorAssunto'

export function CartoesPage() {
  const cat = useCatalogo()
  const [f, setF] = useState<{ disciplinaId: string | null; assuntoId: string | null; vestibularId: string | null }>({ disciplinaId: null, assuntoId: null, vestibularId: null })
  const [busca, setBusca] = useState('')
  const dados = useLiveQuery(async () => {
    const [cartoes, agenda] = await Promise.all([db.cartoes.toArray(), db.agenda.where('itemTipo').equals('cartao').toArray()])
    return { cartoes: cartoes.filter((c) => c.excluidoEm == null), agenda: new Map(agenda.map((a) => [a.itemId, a])) }
  }, [])

  const lista = useMemo(() => {
    if (!dados) return []
    const assuntosF = f.assuntoId ? idsDoAssunto(f.assuntoId, cat.assuntos) : null
    const b = busca.trim().toLowerCase()
    return dados.cartoes
      .filter((c) => passaFiltro(c, { tipo: 'cartoes', ...f }, assuntosF))
      .filter((c) => !b || c.frente.toLowerCase().includes(b) || c.verso.toLowerCase().includes(b))
      .sort((a, b2) => b2.criadoEm - a.criadoEm)
  }, [dados, f, busca, cat.assuntos])

  const params = new URLSearchParams({ tipo: 'cartoes' })
  if (f.disciplinaId) params.set('disciplina', f.disciplinaId)
  if (f.assuntoId) params.set('assunto', f.assuntoId)
  if (f.vestibularId) params.set('vestibular', f.vestibularId)
  const agora = Date.now()

  return (
    <Pagina titulo="Cartões" acao={<BotaoLink to="/cartoes/novo">+ Novo</BotaoLink>}>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <BotaoLink to={`/revisar?${params}`} variante="secundario">Revisar estes</BotaoLink>
        <BotaoLink to="/cartoes/anki" variante="secundario">Anki: importar/exportar</BotaoLink>
      </div>
      <details className="mb-3">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold text-teal-700 dark:text-teal-300">Filtros</summary>
        <SeletorAssunto permitirTodas disciplinaId={f.disciplinaId} assuntoId={f.assuntoId} onChange={(v) => setF({ ...f, ...v })} />
        <Rotulo texto="Vestibular">
          <Selecao value={f.vestibularId ?? ''} onChange={(e) => setF({ ...f, vestibularId: e.target.value || null })}>
            <option value="">Todos</option>
            {cat.vestibulares.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
          </Selecao>
        </Rotulo>
      </details>
      <Entrada className="mb-3" placeholder="Buscar no texto dos cartões" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <p className="mb-2 text-sm text-slate-500">{lista.length} cartão(ões)</p>
      {dados && lista.length === 0 && <Vazio>Nenhum cartão aqui ainda. Crie um ou importe do Anki.</Vazio>}
      <ul className="space-y-2">
        {lista.slice(0, 300).map((c) => {
          const ag = dados?.agenda.get(c.id)
          const quando = !ag ? '' : ag.fsrs.state === 0 ? 'novo' : ag.due <= agora ? 'vence hoje' : `em ${formatarIntervalo(ag.due - agora)}`
          return (
            <li key={c.id}>
              <Link to={`/cartoes/${c.id}`} className="block rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  {c.disciplinaId && <Etiqueta cor={cat.discPorId.get(c.disciplinaId)?.cor}>{cat.caminho(c.disciplinaId, c.assuntoId)}</Etiqueta>}
                  {c.suspenso && <Etiqueta>suspenso</Etiqueta>}
                  {c.origem === 'erro' && <Etiqueta>do caderno de erros</Etiqueta>}
                  <span className="ml-auto text-xs text-slate-500">{quando}</span>
                </div>
                <p className="font-medium">{resumo(c.frente)}</p>
              </Link>
            </li>
          )
        })}
      </ul>
      {lista.length > 300 && <p className="mt-2 text-center text-sm text-slate-500">Mostrando 300. Use os filtros ou a busca para achar os outros.</p>}
    </Pagina>
  )
}
