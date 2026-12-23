import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import { atualizarCartao, criarCartao, excluirCartao, type DadosCartao } from '../../domain/cartoes'
import { AreaTexto, Botao, Cartao, Entrada, Pagina, Rotulo } from '../../ui/componentes'
import { Markdown } from '../../ui/Markdown'
import { SeletorAssunto, SeletorVestibulares } from '../../ui/SeletorAssunto'

const VAZIO: DadosCartao = { frente: '', verso: '', disciplinaId: null, assuntoId: null, vestibularIds: [], tags: [] }

export function CartaoEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const existente = useLiveQuery(() => (id ? db.cartoes.get(id) : undefined), [id])
  const [d, setD] = useState<DadosCartao>(VAZIO)
  const [tags, setTags] = useState('')
  const [suspenso, setSuspenso] = useState(false)
  const [previa, setPrevia] = useState(false)
  const [salvo, setSalvo] = useState('')

  useEffect(() => {
    if (existente) {
      setD({ frente: existente.frente, verso: existente.verso, disciplinaId: existente.disciplinaId, assuntoId: existente.assuntoId, vestibularIds: existente.vestibularIds, tags: existente.tags })
      setTags(existente.tags.join(', '))
      setSuspenso(existente.suspenso)
    }
  }, [existente?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const pronto = d.frente.trim() && d.verso.trim()
  const dados = (): DadosCartao => ({ ...d, frente: d.frente.trim(), verso: d.verso.trim(), tags: tags.split(',').map((t) => t.trim()).filter(Boolean) })

  async function salvar(outro: boolean) {
    if (!pronto) return
    if (id) {
      await atualizarCartao(db, id, { ...dados(), suspenso })
      nav('/cartoes')
    } else {
      await criarCartao(db, dados())
      if (outro) {
        // mantém disciplina, assunto e vestibulares para o próximo
        setD({ ...d, frente: '', verso: '' })
        setSalvo('Cartão salvo. Pode escrever o próximo.')
      } else nav('/cartoes')
    }
  }

  if (id && existente === undefined) return <Pagina titulo="Cartão">Carregando…</Pagina>
  if (id && (!existente || existente.excluidoEm)) return <Pagina titulo="Cartão">Cartão não encontrado. <Link to="/cartoes" className="text-teal-600">Voltar</Link></Pagina>

  return (
    <Pagina titulo={id ? 'Editar cartão' : 'Novo cartão'} acao={<Botao variante="fantasma" onClick={() => setPrevia(!previa)}>{previa ? 'Editar' : 'Prévia'}</Botao>}>
      {previa ? (
        <Cartao className="mb-4">
          <Markdown texto={d.frente || '*(frente vazia)*'} className="text-lg font-semibold" />
          <hr className="my-3 border-slate-200 dark:border-slate-800" />
          <Markdown texto={d.verso || '*(verso vazio)*'} />
        </Cartao>
      ) : (
        <>
          <Rotulo texto="Pergunta (frente)" dica="Markdown e LaTeX: $x^2$ na linha, $$...$$ em destaque.">
            <AreaTexto rows={3} value={d.frente} onChange={(e) => setD({ ...d, frente: e.target.value })} autoFocus={!id} />
          </Rotulo>
          <Rotulo texto="Resposta (verso)" dica="Uma informação por linha.">
            <AreaTexto rows={5} value={d.verso} onChange={(e) => setD({ ...d, verso: e.target.value })} />
          </Rotulo>
        </>
      )}
      <SeletorAssunto disciplinaId={d.disciplinaId} assuntoId={d.assuntoId} onChange={(v) => setD({ ...d, ...v })} />
      <SeletorVestibulares valor={d.vestibularIds} onChange={(v) => setD({ ...d, vestibularIds: v })} />
      <Rotulo texto="Etiquetas" dica="Separe por vírgula.">
        <Entrada value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ex.: decoreba, revisar antes da prova" />
      </Rotulo>
      {id && (
        <label className="mb-4 flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-teal-600" checked={suspenso} onChange={(e) => setSuspenso(e.target.checked)} />
          Suspenso (não aparece nas revisões)
        </label>
      )}
      {salvo && <p className="mb-3 text-sm text-teal-700 dark:text-teal-300">{salvo}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Botao disabled={!pronto} onClick={() => salvar(false)}>Salvar</Botao>
        {!id && <Botao variante="secundario" disabled={!pronto} onClick={() => salvar(true)}>Salvar e criar outro</Botao>}
        {id && (
          <Botao variante="perigo" onClick={async () => { if (window.confirm('Excluir este cartão?')) { await excluirCartao(db, id); nav('/cartoes') } }}>
            Excluir
          </Botao>
        )}
      </div>
      {existente?.erroId && <p className="mt-4 text-sm"><Link className="text-teal-700 underline dark:text-teal-300" to={`/erros/${existente.erroId}`}>Ver o erro de origem</Link></p>}
    </Pagina>
  )
}
