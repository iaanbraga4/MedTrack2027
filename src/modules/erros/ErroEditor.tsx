import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import { TIPOS_ERRO, type TipoErro } from '../../db/types'
import { atualizarErro, criarErro, excluirErro, gerarFlashcardDoErro, validarErro, type DadosErro } from '../../domain/erros'
import { AreaTexto, Botao, Entrada, Pagina, Rotulo, Selecao } from '../../ui/componentes'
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

  useEffect(() => {
    if (existente) {
      const { disciplinaId, assuntoId, origem, tipoErro, raciocinioIncorreto, raciocinioCorreto, estrategia } = existente
      setD({ disciplinaId, assuntoId, origem, tipoErro, raciocinioIncorreto, raciocinioCorreto, estrategia })
    }
  }, [existente?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const o = d.origem
  const setO = (p: Partial<DadosErro['origem']>) => setD({ ...d, origem: { ...o, ...p } })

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

      <fieldset className="mb-3 rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
        <legend className="px-1 text-sm font-semibold">Origem da questão (obrigatória)</legend>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {(['oficial', 'autoral'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setO({ tipo: t })}
              className={`min-h-11 rounded-xl border font-semibold ${o.tipo === t ? (t === 'autoral' ? 'border-amber-500 bg-amber-400 text-black' : 'border-teal-600 bg-teal-600 text-white') : 'border-slate-300 dark:border-slate-700'}`}>
              {t === 'oficial' ? 'Prova oficial' : 'AUTORAL'}
            </button>
          ))}
        </div>
        {o.tipo === 'autoral' && <p className="mb-2 text-xs text-amber-600 dark:text-amber-400">Questão criada por você, professor ou IA. Fica marcada como AUTORAL e nunca é tratada como oficial.</p>}
        <div className="grid grid-cols-2 gap-x-3">
          <Rotulo texto="Banca"><Entrada value={o.banca} onChange={(e) => setO({ banca: e.target.value })} placeholder="FUVEST, VUNESP…" /></Rotulo>
          <Rotulo texto="Instituição"><Entrada value={o.instituicao} onChange={(e) => setO({ instituicao: e.target.value })} placeholder="USP, UNESP…" /></Rotulo>
          <Rotulo texto="Ano"><Entrada inputMode="numeric" value={o.ano} onChange={(e) => setO({ ano: e.target.value })} placeholder="2025" /></Rotulo>
          <Rotulo texto="Referência"><Entrada value={o.referencia} onChange={(e) => setO({ referencia: e.target.value })} placeholder="1ª fase, Q37" /></Rotulo>
        </div>
      </fieldset>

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
