import { useState } from 'react'
import { db } from '../../db/db'
import { novaBase } from '../../db/base'
import type { Assunto, Disciplina } from '../../db/types'
import { diasAte } from '../../domain/tempo'
import { useCatalogo } from '../../ui/catalogo'
import { Botao, Cartao, Entrada, Pagina } from '../../ui/componentes'

async function adicionarAssunto(disciplinaId: string, paiId: string | null, nome: string, ordem: number) {
  const a: Assunto = { ...novaBase(), disciplinaId, paiId, nome: nome.trim(), ordem }
  await db.assuntos.add(a)
}

async function renomear(tabela: 'assuntos' | 'disciplinas' | 'vestibulares', id: string, atual: string) {
  const nome = window.prompt('Novo nome:', atual)?.trim()
  if (nome) await db.table(tabela).update(id, { nome, atualizadoEm: Date.now() })
}

async function excluirAssunto(a: Assunto, filhos: Assunto[]) {
  const msg = filhos.length
    ? `Excluir "${a.nome}" e seus ${filhos.length} subassunto(s)? Cartões e erros continuam, só ficam sem assunto.`
    : `Excluir "${a.nome}"? Cartões e erros continuam, só ficam sem assunto.`
  if (!window.confirm(msg)) return
  const agora = Date.now()
  const ids = [a.id, ...filhos.map((f) => f.id)]
  await db.transaction('rw', db.assuntos, db.cartoes, db.erros, async () => {
    for (const id of ids) await db.assuntos.update(id, { excluidoEm: agora, atualizadoEm: agora })
    await db.cartoes.where('assuntoId').anyOf(ids).modify({ assuntoId: null, atualizadoEm: agora })
    await db.erros.where('assuntoId').anyOf(ids).modify({ assuntoId: null, atualizadoEm: agora })
  })
}

function NovoItem({ placeholder, onAdd }: { placeholder: string; onAdd: (nome: string) => void }) {
  const [nome, setNome] = useState('')
  return (
    <form
      className="mt-2 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (nome.trim()) { onAdd(nome); setNome('') }
      }}
    >
      <Entrada value={nome} onChange={(e) => setNome(e.target.value)} placeholder={placeholder} />
      <Botao type="submit" variante="secundario" disabled={!nome.trim()}>Adicionar</Botao>
    </form>
  )
}

function BlocoDisciplina({ d, assuntos }: { d: Disciplina; assuntos: Assunto[] }) {
  const [aberto, setAberto] = useState(false)
  const raiz = assuntos.filter((a) => a.disciplinaId === d.id && !a.paiId)
  const total = assuntos.filter((a) => a.disciplinaId === d.id).length
  return (
    <Cartao className="mb-3 p-0">
      <button type="button" className="flex min-h-14 w-full items-center gap-3 px-4 text-left" onClick={() => setAberto(!aberto)}>
        <span className="h-3 w-3 rounded-full" style={{ background: d.cor }} />
        <span className="flex-1 text-lg font-semibold">{d.nome}</span>
        <span className="text-sm text-slate-500">{total} assunto(s)</span>
        <span className="text-slate-400">{aberto ? '▲' : '▼'}</span>
      </button>
      {aberto && (
        <div className="border-t border-slate-200 px-4 pb-4 pt-2 dark:border-slate-800">
          {raiz.map((a) => {
            const filhos = assuntos.filter((s) => s.paiId === a.id)
            return (
              <div key={a.id} className="border-b border-slate-100 py-2 last:border-0 dark:border-slate-800">
                <LinhaAssunto a={a} onExcluir={() => excluirAssunto(a, filhos)} />
                <div className="ml-5">
                  {filhos.map((s) => <LinhaAssunto key={s.id} a={s} sub onExcluir={() => excluirAssunto(s, [])} />)}
                  <NovoItem placeholder={`Subassunto de ${a.nome}`} onAdd={(n) => adicionarAssunto(d.id, a.id, n, filhos.length)} />
                </div>
              </div>
            )
          })}
          <NovoItem placeholder={`Novo assunto de ${d.nome}`} onAdd={(n) => adicionarAssunto(d.id, null, n, raiz.length)} />
          <div className="mt-3 flex justify-end">
            <Botao variante="fantasma" onClick={() => renomear('disciplinas', d.id, d.nome)}>Renomear disciplina</Botao>
          </div>
        </div>
      )}
    </Cartao>
  )
}

function LinhaAssunto({ a, sub, onExcluir }: { a: Assunto; sub?: boolean; onExcluir: () => void }) {
  return (
    <div className="flex min-h-11 items-center gap-2">
      <span className={`flex-1 ${sub ? 'text-slate-600 dark:text-slate-300' : 'font-semibold'}`}>{sub ? '↳ ' : ''}{a.nome}</span>
      <button type="button" className="min-h-10 px-2 text-sm text-teal-700 dark:text-teal-300" onClick={() => renomear('assuntos', a.id, a.nome)}>Renomear</button>
      <button type="button" className="min-h-10 px-2 text-sm text-red-600" onClick={onExcluir}>Excluir</button>
    </div>
  )
}

function Vestibulares() {
  const { vestibulares } = useCatalogo()
  const agora = Date.now()
  return (
    <>
      <p className="mb-3 text-sm text-slate-500">Preencha a data de cada prova quando o edital sair; as provas com data aparecem na contagem regressiva da tela Hoje. Os minutos por questão (duração da prova dividida pelo número de questões) entram nas estatísticas de tempo.</p>
      {vestibulares.map((v) => (
        <Cartao key={v.id} className="mb-2">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="flex-1 text-left text-lg font-semibold" onClick={() => renomear('vestibulares', v.id, v.nome)}>{v.nome}</button>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-teal-600" checked={v.ativo} onChange={(e) => db.vestibulares.update(v.id, { ativo: e.target.checked, atualizadoEm: Date.now() })} />
              Vou prestar
            </label>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <Entrada
              type="date"
              aria-label={`Data da prova ${v.nome}`}
              value={v.dataProva ?? ''}
              onChange={(e) => db.vestibulares.update(v.id, { dataProva: e.target.value || null, atualizadoEm: Date.now() })}
            />
            {v.dataProva && <span className="whitespace-nowrap text-sm text-slate-500">{Math.max(0, diasAte(v.dataProva, agora))} dias</span>}
          </div>
          <label className="mt-2 flex items-center gap-3 text-sm">
            <span className="flex-1 text-slate-600 dark:text-slate-300">Minutos por questão na prova (pelo edital)</span>
            <Entrada
              type="number"
              step="0.1"
              min={0}
              inputMode="decimal"
              className="max-w-24"
              aria-label={`Minutos por questão ${v.nome}`}
              value={v.minutosPorQuestao ?? ''}
              onChange={(e) => db.vestibulares.update(v.id, { minutosPorQuestao: e.target.value ? Number(e.target.value) : null, atualizadoEm: Date.now() })}
            />
          </label>
        </Cartao>
      ))}
      <NovoItem placeholder="Outro vestibular" onAdd={(nome) => db.vestibulares.add({ ...novaBase(), nome: nome.trim(), dataProva: null, ativo: true })} />
    </>
  )
}

export function AssuntosPage() {
  const { disciplinas, assuntos } = useCatalogo()
  const [aba, setAba] = useState<'disciplinas' | 'vestibulares'>('disciplinas')
  return (
    <Pagina titulo="Assuntos">
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
        {(['disciplinas', 'vestibulares'] as const).map((a) => (
          <button key={a} type="button" onClick={() => setAba(a)} className={`min-h-11 rounded-lg font-semibold ${aba === a ? 'bg-white shadow dark:bg-slate-950' : ''}`}>
            {a === 'disciplinas' ? 'Disciplinas' : 'Vestibulares'}
          </button>
        ))}
      </div>
      {aba === 'disciplinas' ? (
        <>
          {disciplinas.map((d) => <BlocoDisciplina key={d.id} d={d} assuntos={assuntos} />)}
          <NovoItem
            placeholder="Nova disciplina"
            onAdd={(nome) => db.disciplinas.add({ ...novaBase(), nome: nome.trim(), cor: '#64748b', ordem: disciplinas.length })}
          />
        </>
      ) : (
        <Vestibulares />
      )}
    </Pagina>
  )
}
