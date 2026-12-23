import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import { TIPOS_ERRO, type TipoErro } from '../../db/types'
import { atualizarErro, criarErro, excluirErro, gerarFlashcardDoErro, validarErro, type DadosErro } from '../../domain/erros'
import { AreaTexto, Botao, Cartao, Pagina, Rotulo, Selecao } from '../../ui/componentes'
import { useCatalogo } from '../../ui/catalogo'
import { pedidoExplicarErro } from '../../domain/ia'
import { ExplicarComIA, GerarQuestoesIA } from '../ia/PainelIA'
import { OrigemCampos } from '../../ui/OrigemCampos'
import { SeletorAssunto } from '../../ui/SeletorAssunto'

const VAZIO: DadosErro = {
  disciplinaId: null,
  assuntoId: null,
  origem: { tipo: 'oficial', banca: '', instituicao: '', ano: '', referencia: '' },
  tipoErro: 'lacuna teórica',
  raciocinioIncorreto: '',
  raciocinioCorreto: '',
  estrategia: '',
}

export function ErroEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const existente = useLiveQuery(() => (id ? db.erros.get(id) : undefined), [id])
  const [d, setD] = useState<DadosErro>(VAZIO)
  const [problema, setProblema] = useState('')
  const cat = useCatalogo()
  const questao = useLiveQuery(() => (existente?.questaoId ? db.questoes.get(existente.questaoId) : undefined), [existente?.questaoId])

  useEffect(() => {
    if (existente) {
      const { disciplinaId, assuntoId, origem, tipoErro, raciocinioIncorreto, raciocinioCorreto, estrategia, questaoId } = existente
      setD({ disciplinaId, assuntoId, origem, tipoErro, raciocinioIncorreto, raciocinioCorreto, estrategia, questaoId })
    }
  }, [existente?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar(): Promise<string | null> {
    const p = validarErro(d)
    setProblema(p ?? '')
    if (p) return null
    if (id) { await atualizarErro(db, id, d); return id }
    return (await criarErro(db, d)).id
  }

  async function gerarCartao() {
    const erroId = await salvar()
    if (!erroId) return
    const cartaoId = await gerarFlashcardDoErro(db, erroId)
    nav(`/cartoes/${cartaoId}`)
  }

  if (id && existente === undefined) return <Pagina titulo="Erro">Carregando…</Pagina>
  if (id && (!existente || existente.excluidoEm)) return <Pagina titulo="Erro">Registro não encontrado. <Link to="/erros" className="text-teal-600">Voltar</Link></Pagina>

  return (
    <Pagina titulo={id ? 'Editar erro' : 'Registrar erro'}>
      <SeletorAssunto disciplinaId={d.disciplinaId} assuntoId={d.assuntoId} onChange={(v) => setD({ ...d, ...v })} />

      <OrigemCampos valor={d.origem} onChange={(origem) => setD({ ...d, origem })} />

      <Rotulo texto="Tipo de erro">
        <Selecao value={d.tipoErro} onChange={(e) => setD({ ...d, tipoErro: e.target.value as TipoErro })}>
          {TIPOS_ERRO.map((t) => <option key={t} value={t}>{t}</option>)}
        </Selecao>
      </Rotulo>
      <Rotulo texto="Meu raciocínio incorreto">
        <AreaTexto value={d.raciocinioIncorreto} onChange={(e) => setD({ ...d, raciocinioIncorreto: e.target.value })} placeholder="O que eu pensei na hora" />
      </Rotulo>
      <Rotulo texto="Raciocínio correto">
        <AreaTexto value={d.raciocinioCorreto} onChange={(e) => setD({ ...d, raciocinioCorreto: e.target.value })} placeholder="Como se resolve de verdade" />
      </Rotulo>
      <Rotulo texto="Estratégia para não repetir">
        <AreaTexto rows={3} value={d.estrategia} onChange={(e) => setD({ ...d, estrategia: e.target.value })} placeholder="O que vou fazer da próxima vez" />
      </Rotulo>

      {problema && <p className="mb-3 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{problema}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Botao onClick={async () => { if (await salvar()) nav('/erros') }}>Salvar</Botao>
        <Botao variante="secundario" onClick={gerarCartao}>Salvar e gerar flashcard</Botao>
        {id && (
          <Botao variante="perigo" onClick={async () => { if (window.confirm('Excluir este registro de erro?')) { await excluirErro(db, id); nav('/erros') } }}>
            Excluir
          </Botao>
        )}
      </div>
      {existente && (
        <Cartao className="mt-4">
          <h2 className="mb-2 text-lg font-bold">Inteligência artificial</h2>
          <ExplicarComIA
            pedido={() => pedidoExplicarErro({ ...existente, ...d }, cat.caminho(d.disciplinaId, d.assuntoId), questao)}
            rotuloGuardar="Pôr no raciocínio correto"
            aoGuardar={(t) => setD((x) => ({ ...x, raciocinioCorreto: x.raciocinioCorreto.trim() ? `${x.raciocinioCorreto.trim()}\n\n${t}` : t }))}
          />
          <GerarQuestoesIA erro={{ ...existente, ...d }} questao={questao} caminho={cat.caminho(d.disciplinaId, d.assuntoId)} />
        </Cartao>
      )}
      {existente?.questaoId && (
        <p className="mt-4 text-sm"><Link to={`/questoes/${existente.questaoId}`} className="text-teal-700 underline dark:text-teal-300">Ver a questão de origem</Link></p>
      )}
      {existente && existente.cartaoIds.length > 0 && (
        <p className="mt-4 text-sm">
          Flashcards gerados:{' '}
          {existente.cartaoIds.map((cid, i) => (
            <Link key={cid} to={`/cartoes/${cid}`} className="mr-2 text-teal-700 underline dark:text-teal-300">cartão {i + 1}</Link>
          ))}
        </p>
      )}
    </Pagina>
  )
}
