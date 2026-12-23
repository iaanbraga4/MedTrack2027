import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../../db/db'
import { TIPOS_ERRO } from '../../db/types'
import { rotuloOrigem } from '../../domain/erros'
import { idsDoAssunto, passaFiltro } from '../../domain/revisao'
import { useCatalogo } from '../../ui/catalogo'
import { BotaoLink, Etiqueta, Pagina, Rotulo, Selecao, Vazio } from '../../ui/componentes'
import { resumo } from '../../ui/Markdown'
import { SeletorAssunto } from '../../ui/SeletorAssunto'

export function ErrosPage() {
  const cat = useCatalogo()
  const [f, setF] = useState<{ disciplinaId: string | null; assuntoId: string | null }>({ disciplinaId: null, assuntoId: null })
  const [tipo, setTipo] = useState('')
  const erros = useLiveQuery(() => db.erros.toArray(), [])

  const lista = useMemo(() => {
    const af = f.assuntoId ? idsDoAssunto(f.assuntoId, cat.assuntos) : null
    return (erros ?? [])
      .filter((e) => e.excluidoEm == null && passaFiltro(e, { tipo: 'erros', ...f }, af) && (!tipo || e.tipoErro === tipo))
      .sort((a, b) => b.criadoEm - a.criadoEm)
  }, [erros, f, tipo, cat.assuntos])

  const params = new URLSearchParams({ tipo: 'erros' })
  if (f.disciplinaId) params.set('disciplina', f.disciplinaId)
  if (f.assuntoId) params.set('assunto', f.assuntoId)

  return (
    <Pagina titulo="Caderno de erros" acao={<BotaoLink to="/erros/novo">+ Registrar</BotaoLink>}>
      <BotaoLink to={`/revisar?${params}`} variante="secundario" className="mb-3 w-full">Revisar erros</BotaoLink>
      <details className="mb-3">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold text-teal-700 dark:text-teal-300">Filtros</summary>
        <SeletorAssunto permitirTodas disciplinaId={f.disciplinaId} assuntoId={f.assuntoId} onChange={setF} />
        <Rotulo texto="Tipo de erro">
          <Selecao value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option>
            {TIPOS_ERRO.map((t) => <option key={t} value={t}>{t}</option>)}
          </Selecao>
        </Rotulo>
      </details>
      <p className="mb-2 text-sm text-slate-500">{lista.length} erro(s)</p>
      {erros && lista.length === 0 && <Vazio>Nenhum erro registrado aqui. Cada erro anotado vira revisão programada.</Vazio>}
      <ul className="space-y-2">
        {lista.map((e) => (
          <li key={e.id}>
            <Link to={`/erros/${e.id}`} className="block rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-1 flex flex-wrap gap-2">
                <Etiqueta forte>{e.tipoErro}</Etiqueta>
                {e.disciplinaId && <Etiqueta cor={cat.discPorId.get(e.disciplinaId)?.cor}>{cat.caminho(e.disciplinaId, e.assuntoId)}</Etiqueta>}
              </div>
              <p className="text-sm text-slate-500">{rotuloOrigem(e.origem)}</p>
              <p className="font-medium">{resumo(e.raciocinioCorreto)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </Pagina>
  )
}
