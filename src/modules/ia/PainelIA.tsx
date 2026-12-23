import { useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../../db/db'
import type { Erro, Questao } from '../../db/types'
import { pedidoGerarQuestoes, questoesDaIA, type PedidoTexto } from '../../domain/ia'
import { criarQuestao, type DadosQuestao } from '../../domain/questoes'
import { useAjustes } from '../../ui/ajustes'
import { Botao, Cartao, Etiqueta, Selecao } from '../../ui/componentes'
import { gerarQuestoesComIA, lerChaveIA, explicarComIA } from '../../ui/ia'
import { Markdown } from '../../ui/Markdown'

const nomeModelo = (id: string) => id.replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/^./, (c) => c.toUpperCase())

function SemChave() {
  return (
    <p className="text-sm text-slate-500">
      Para usar a IA, cadastre a sua chave da API do Claude em{' '}
      <Link to="/ajustes#ia" className="font-semibold text-teal-700 underline dark:text-teal-300">Ajustes › Inteligência artificial</Link>.
    </p>
  )
}

/** Botão "Explicar com IA" com a resposta embaixo. */
export function ExplicarComIA({ pedido, aoGuardar, rotuloGuardar }: { pedido: () => PedidoTexto; aoGuardar?: (texto: string) => void; rotuloGuardar?: string }) {
  const a = useAjustes()
  const [estado, setEstado] = useState<'parado' | 'pensando' | 'pronto'>('parado')
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  if (!lerChaveIA()) return <SemChave />

  async function pedir() {
    setEstado('pensando'); setErro(''); setAviso('')
    try {
      setTexto(await explicarComIA(pedido(), a.modeloIA))
      setEstado('pronto')
    } catch (e) {
      setErro((e as Error).message)
      setEstado('parado')
    }
  }

  return (
    <div>
      {estado !== 'pronto' && (
        <Botao variante="secundario" className="w-full" disabled={estado === 'pensando'} onClick={pedir}>
          {estado === 'pensando' ? 'A IA está pensando…' : 'Explicar com IA'}
        </Botao>
      )}
      {erro && <p className="mt-2 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{erro}</p>}
      {estado === 'pronto' && (
        <Cartao className="mt-2">
          <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Explicação da IA ({nomeModelo(a.modeloIA)}) · confira antes de confiar</p>
          <Markdown texto={texto} />
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Botao variante="secundario" onClick={async () => { await navigator.clipboard.writeText(texto); setAviso('Copiado.') }}>Copiar</Botao>
            {aoGuardar && <Botao variante="secundario" onClick={() => { aoGuardar(texto); setAviso('Adicionado. Lembre de salvar.') }}>{rotuloGuardar ?? 'Guardar'}</Botao>}
            <Botao variante="fantasma" onClick={pedir}>Pedir outra</Botao>
          </div>
          {aviso && <p className="mt-2 text-sm text-teal-700 dark:text-teal-300">{aviso}</p>}
        </Cartao>
      )}
    </div>
  )
}

/** Gera questões AUTORAIS do assunto de um erro e deixa escolher quais vão para o banco. */
export function GerarQuestoesIA({ erro, questao, caminho }: { erro: Erro; questao?: Questao; caminho: string }) {
  const a = useAjustes()
  const [n, setN] = useState(3)
  const [pensando, setPensando] = useState(false)
  const [lista, setLista] = useState<DadosQuestao[]>([])
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set())
  const [msg, setMsg] = useState('')
  const [falha, setFalha] = useState('')
  if (!lerChaveIA()) return null

  async function gerar() {
    setPensando(true); setFalha(''); setMsg('')
    try {
      const r = await gerarQuestoesComIA(pedidoGerarQuestoes(erro, caminho, questao, n), a.modeloIA)
      const qs = questoesDaIA(r, erro, Date.now())
      if (!qs.length) throw new Error('A IA não devolveu questões aproveitáveis. Tente de novo.')
      setLista(qs)
      setMarcadas(new Set(qs.map((_, i) => i)))
    } catch (e) {
      setFalha((e as Error).message)
    } finally {
      setPensando(false)
    }
  }

  async function salvar() {
    const escolhidas = lista.filter((_, i) => marcadas.has(i))
    for (const q of escolhidas) await criarQuestao(db, q)
    setLista([])
    setMsg(`${escolhidas.length} ${escolhidas.length === 1 ? 'questão AUTORAL foi salva' : 'questões AUTORAIS foram salvas'} no banco, com a etiqueta IA.`)
  }

  return (
    <div className="mt-2">
      {!lista.length && (
        <div className="flex gap-2">
          <Selecao aria-label="Quantas questões" className="w-24" value={n} onChange={(e) => setN(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>{x}</option>)}
          </Selecao>
          <Botao variante="secundario" className="flex-1" disabled={pensando} onClick={gerar}>
            {pensando ? 'Gerando questões…' : 'Gerar questões autorais do assunto'}
          </Botao>
        </div>
      )}
      {falha && <p className="mt-2 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{falha}</p>}
      {msg && <p className="mt-2 text-sm text-teal-700 dark:text-teal-300">{msg} <Link to="/questoes" className="underline">Ver no banco</Link></p>}
      {lista.length > 0 && (
        <div className="mt-2 space-y-2">
          <p className="text-sm text-slate-500">Questões criadas pela IA, para treino. Confira o gabarito antes de usar; elas entram como AUTORAL e nunca como oficiais.</p>
          {lista.map((q, i) => (
            <Cartao key={i}>
              <label className="mb-2 flex min-h-11 items-center gap-2 font-semibold">
                <input type="checkbox" className="h-5 w-5" checked={marcadas.has(i)}
                  onChange={(e) => { const s = new Set(marcadas); if (e.target.checked) s.add(i); else s.delete(i); setMarcadas(s) }} />
                Questão {i + 1} <Etiqueta forte>AUTORAL</Etiqueta>
              </label>
              <Markdown texto={q.enunciado} />
              <ul className="mt-2 space-y-1">
                {q.alternativas.map((x) => <li key={x.letra} className={x.letra === q.gabarito ? 'font-semibold text-teal-700 dark:text-teal-300' : ''}><Markdown texto={`${x.letra}) ${x.texto}`} /></li>)}
              </ul>
              <details className="mt-2 text-sm"><summary className="min-h-11 cursor-pointer py-2 font-semibold">Resolução</summary><Markdown texto={q.resolucao} /></details>
            </Cartao>
          ))}
          <div className="grid gap-2 sm:grid-cols-2">
            <Botao disabled={!marcadas.size} onClick={salvar}>Salvar {marcadas.size} no banco</Botao>
            <Botao variante="secundario" onClick={() => setLista([])}>Descartar</Botao>
          </div>
        </div>
      )}
    </div>
  )
}
