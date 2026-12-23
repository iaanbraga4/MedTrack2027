import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { Discursiva } from '../../db/types'
import { FALTAS_DISCURSIVA, salvarDiscursiva, validarDiscursiva, type DadosDiscursiva } from '../../domain/escrita'
import { chaveDia } from '../../domain/tempo'
import { AreaTexto, Botao, Entrada, Pagina, Rotulo } from '../../ui/componentes'
import { OrigemCampos } from '../../ui/OrigemCampos'
import { SeletorAssunto } from '../../ui/SeletorAssunto'
import { Chips } from './Chips'

export const RASCUNHO_DISCURSIVA = 'medtrack-discursiva-rascunho'

function vazia(): DadosDiscursiva {
  return {
    questaoId: null, enunciado: '', disciplinaId: null, assuntoId: null, data: chaveDia(Date.now() + 4 * 3_600_000),
    origem: { tipo: 'oficial', banca: '', instituicao: '', ano: '', referencia: '' },
    minhaResposta: '', notaEstimada: null, oQueFaltou: '', respostaIdeal: '', faltas: [],
  }
}

export function DiscursivaEditor() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const existente = useLiveQuery(() => (id ? db.discursivas.get(id) : undefined), [id])
  const questaoId = sp.get('questao')
  const questao = useLiveQuery(() => (questaoId ? db.questoes.get(questaoId) : undefined), [questaoId])
  const [d, setD] = useState<DadosDiscursiva>(vazia)
  const [problema, setProblema] = useState('')

  useEffect(() => {
    if (existente) {
      const { id: _i, criadoEm: _c, atualizadoEm: _a, excluidoEm: _e, ...dados } = existente as Discursiva
      setD(dados)
    }
  }, [existente?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Vindo de uma questão discursiva: já preenche enunciado, origem, assunto, resposta esperada e a sua resposta.
  useEffect(() => {
    if (id || !questao) return
    let minha = ''
    try {
      const r = JSON.parse(sessionStorage.getItem(RASCUNHO_DISCURSIVA) ?? 'null') as { questaoId: string; resposta: string } | null
      if (r?.questaoId === questao.id) minha = r.resposta
    } catch { /* sem rascunho */ }
    setD((x) => ({
      ...x, questaoId: questao.id, enunciado: questao.enunciado || '(questão em imagem)', origem: { ...questao.origem },
      disciplinaId: questao.disciplinaId, assuntoId: questao.assuntoId, respostaIdeal: questao.respostaEsperada, minhaResposta: minha || x.minhaResposta,
    }))
  }, [questao?.id, id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    const p = validarDiscursiva(d)
    setProblema(p ?? '')
    if (p) return
    await salvarDiscursiva(db, d, id)
    sessionStorage.removeItem(RASCUNHO_DISCURSIVA)
    nav('/questoes?aba=discursivas')
  }

  if (id && existente === undefined) return <Pagina titulo="Discursiva">Carregando…</Pagina>
  if (id && (!existente || existente.excluidoEm)) return <Pagina titulo="Discursiva">Registro não encontrado. <Link to="/questoes?aba=discursivas" className="text-teal-600">Voltar</Link></Pagina>

  return (
    <Pagina titulo={id ? 'Editar discursiva' : 'Registrar discursiva'}>
      {d.questaoId && <p className="mb-3 text-sm"><Link className="text-teal-700 underline dark:text-teal-300" to={`/questoes/${d.questaoId}`}>Ver a questão no banco</Link></p>}
      <Rotulo texto="Enunciado (ou um resumo)"><AreaTexto rows={3} value={d.enunciado} onChange={(e) => setD({ ...d, enunciado: e.target.value })} /></Rotulo>
      <OrigemCampos valor={d.origem} onChange={(origem) => setD({ ...d, origem })} />
      <SeletorAssunto disciplinaId={d.disciplinaId} assuntoId={d.assuntoId} onChange={(v) => setD({ ...d, ...v })} />
      <Rotulo texto="Minha resposta"><AreaTexto rows={5} value={d.minhaResposta} onChange={(e) => setD({ ...d, minhaResposta: e.target.value })} /></Rotulo>
      <Rotulo texto="Resposta ideal"><AreaTexto rows={5} value={d.respostaIdeal} onChange={(e) => setD({ ...d, respostaIdeal: e.target.value })} placeholder="Padrão de resposta da banca, do professor ou da plataforma" /></Rotulo>
      <div className="mb-3">
        <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">Nota estimada (0 a 10)</span>
        <div className="grid grid-cols-11 gap-1" role="radiogroup" aria-label="Nota estimada">
          {Array.from({ length: 11 }, (_, n) => (
            <button key={n} type="button" role="radio" aria-checked={d.notaEstimada === n} onClick={() => setD({ ...d, notaEstimada: d.notaEstimada === n ? null : n })}
              className={`min-h-11 rounded-lg text-sm font-semibold ${d.notaEstimada === n ? 'bg-teal-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>{n}</button>
          ))}
        </div>
      </div>
      <Rotulo texto="O que faltou"><AreaTexto rows={3} value={d.oQueFaltou} onChange={(e) => setD({ ...d, oQueFaltou: e.target.value })} placeholder="O que a resposta ideal tem e a sua não tem" /></Rotulo>
      <Chips rotulo="Tipo de falha" opcoes={FALTAS_DISCURSIVA} valor={d.faltas} onChange={(faltas) => setD({ ...d, faltas })} />
      <Rotulo texto="Data"><Entrada type="date" value={d.data} onChange={(e) => setD({ ...d, data: e.target.value })} /></Rotulo>
      {problema && <p className="mb-3 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{problema}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Botao onClick={salvar}>Salvar</Botao>
        {id && (
          <Botao variante="perigo" onClick={async () => { if (window.confirm('Excluir este registro?')) { await db.discursivas.update(id, { excluidoEm: Date.now(), atualizadoEm: Date.now() }); nav('/questoes?aba=discursivas') } }}>
            Excluir
          </Botao>
        )}
      </div>
    </Pagina>
  )
}
