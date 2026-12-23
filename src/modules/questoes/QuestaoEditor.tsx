import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import type { Dificuldade } from '../../db/types'
import { atualizarQuestao, criarQuestao, excluirQuestao, historicoPorQuestao, LETRAS, questaoVazia, relabelar, validarQuestao, type DadosQuestao } from '../../domain/questoes'
import { AreaTexto, Botao, BotaoLink, Cartao, Entrada, Pagina, Rotulo } from '../../ui/componentes'
import { imagemParaDataUrl } from '../../ui/imagens'
import { OrigemCampos } from '../../ui/OrigemCampos'
import { SeletorAssunto } from '../../ui/SeletorAssunto'
import { filtrosParaUrl } from './filtros'

export function QuestaoEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const existente = useLiveQuery(() => (id ? db.questoes.get(id) : undefined), [id])
  const tentativas = useLiveQuery(() => (id ? db.tentativas.where('questaoId').equals(id).toArray() : []), [id]) ?? []
  const [d, setD] = useState<DadosQuestao>(questaoVazia())
  const [tags, setTags] = useState('')
  const [problema, setProblema] = useState('')
  const [salvo, setSalvo] = useState('')
  const [lendoImagem, setLendoImagem] = useState(false)

  useEffect(() => {
    if (existente) {
      const { id: _i, criadoEm: _c, atualizadoEm: _a, excluidoEm: _e, ...dados } = existente
      // garante 5 campos para editar alternativas com folga
      const alts = dados.tipo === 'objetiva' && dados.alternativas.length < 5
        ? [...dados.alternativas, ...LETRAS.slice(dados.alternativas.length, 5).map((letra) => ({ letra, texto: '' }))]
        : dados.alternativas
      setD({ ...dados, alternativas: alts })
      setTags(dados.tags.join(', '))
    }
  }, [existente?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const dados = (): DadosQuestao => ({ ...d, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) })

  async function salvar(outra: boolean) {
    const p = validarQuestao(dados())
    setProblema(p ?? '')
    if (p) return
    if (id) {
      await atualizarQuestao(db, id, dados())
      nav('/questoes')
    } else {
      await criarQuestao(db, dados())
      if (outra) {
        // mantém origem, disciplina e assunto para cadastrar a prova inteira em sequência
        const ref = d.origem.referencia.replace(/(\d+)(?!.*\d)/, (m) => String(Number(m) + 1))
        setD({ ...questaoVazia(d.tipo), origem: { ...d.origem, referencia: ref }, disciplinaId: d.disciplinaId, assuntoId: d.assuntoId, dificuldade: d.dificuldade })
        setSalvo('Questão salva. Pode cadastrar a próxima.')
        window.scrollTo(0, 0)
      } else nav('/questoes')
    }
  }

  async function adicionarImagens(arquivos: FileList | null) {
    if (!arquivos?.length) return
    setLendoImagem(true)
    try {
      const novas: string[] = []
      for (const a of Array.from(arquivos)) novas.push(await imagemParaDataUrl(a))
      setD((x) => ({ ...x, imagens: [...x.imagens, ...novas] }))
    } catch {
      setProblema('Não consegui ler essa imagem. Tente uma foto JPG ou PNG.')
    } finally {
      setLendoImagem(false)
    }
  }

  function setAlt(i: number, texto: string) {
    setD({ ...d, alternativas: d.alternativas.map((a, j) => (j === i ? { ...a, texto } : a)) })
  }
  function tirarAlt(i: number) {
    setD({ ...d, ...relabelar(d.alternativas.filter((_, j) => j !== i), d.gabarito) })
  }

  if (id && existente === undefined) return <Pagina titulo="Questão">Carregando…</Pagina>
  if (id && (!existente || existente.excluidoEm)) return <Pagina titulo="Questão">Questão não encontrada. <Link to="/questoes" className="text-teal-600">Voltar</Link></Pagina>
  const hist = id ? historicoPorQuestao(tentativas).get(id) : undefined

  return (
    <Pagina titulo={id ? 'Editar questão' : 'Nova questão'}>
      {id && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          <BotaoLink to={`/questoes/resolver?${filtrosParaUrl({}, { ids: id })}`}>Resolver esta</BotaoLink>
          <p className="self-center text-sm text-slate-500">{hist ? `Resolvida ${hist.tentativas}x · última: ${hist.ultima?.resultado}` : 'Nunca resolvida'}</p>
        </div>
      )}
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
        {(['objetiva', 'discursiva'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setD({ ...d, tipo: t, alternativas: t === 'objetiva' && d.alternativas.length === 0 ? questaoVazia().alternativas : d.alternativas })}
            className={`min-h-11 rounded-lg font-semibold ${d.tipo === t ? 'bg-white shadow dark:bg-slate-950' : ''}`}>
            {t === 'objetiva' ? 'Objetiva' : 'Discursiva'}
          </button>
        ))}
      </div>

      <Rotulo texto="Enunciado" dica="Markdown e LaTeX. Pode deixar só a imagem, se preferir.">
        <AreaTexto rows={6} value={d.enunciado} onChange={(e) => setD({ ...d, enunciado: e.target.value })} />
      </Rotulo>
      <div className="mb-3">
        <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">Imagens do enunciado</span>
        <div className="mb-2 flex flex-wrap gap-2">
          {d.imagens.map((src, i) => (
            <div key={i} className="relative">
              <img src={src} alt={`Imagem ${i + 1}`} className="h-24 w-24 rounded-lg bg-white object-cover" />
              <button type="button" aria-label={`Remover imagem ${i + 1}`} className="absolute -right-2 -top-2 h-8 w-8 rounded-full bg-red-600 font-bold text-white"
                onClick={() => setD({ ...d, imagens: d.imagens.filter((_, j) => j !== i) })}>×</button>
            </div>
          ))}
        </div>
        <input type="file" accept="image/*" multiple className="block w-full text-sm" onChange={(e) => { adicionarImagens(e.target.files); e.target.value = '' }} />
        {lendoImagem && <p className="mt-1 text-sm text-slate-500">Lendo imagem…</p>}
      </div>

      {d.tipo === 'objetiva' ? (
        <Cartao className="mb-3">
          <p className="mb-2 text-sm font-semibold">Alternativas · toque na letra para marcar o gabarito</p>
          {d.alternativas.map((a, i) => (
            <div key={a.letra} className="mb-2 flex items-center gap-2">
              <button type="button" aria-label={`Gabarito ${a.letra}`} aria-pressed={d.gabarito === a.letra} onClick={() => setD({ ...d, gabarito: a.letra })}
                className={`h-11 w-11 shrink-0 rounded-full font-bold ${d.gabarito === a.letra ? 'bg-green-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>{a.letra}</button>
              <Entrada aria-label={`Alternativa ${a.letra}`} value={a.texto} onChange={(e) => setAlt(i, e.target.value)} />
              {d.alternativas.length > 2 && (
                <button type="button" aria-label={`Tirar alternativa ${a.letra}`} className="h-11 w-11 shrink-0 text-xl text-slate-400" onClick={() => tirarAlt(i)}>×</button>
              )}
            </div>
          ))}
          {d.alternativas.length < LETRAS.length && (
            <Botao variante="fantasma" onClick={() => setD({ ...d, alternativas: [...d.alternativas, { letra: LETRAS[d.alternativas.length], texto: '' }] })}>+ alternativa</Botao>
          )}
        </Cartao>
      ) : (
        <Rotulo texto="Resposta esperada">
          <AreaTexto rows={4} value={d.respostaEsperada} onChange={(e) => setD({ ...d, respostaEsperada: e.target.value })} />
        </Rotulo>
      )}

      <Rotulo texto="Resolução">
        <AreaTexto rows={4} value={d.resolucao} onChange={(e) => setD({ ...d, resolucao: e.target.value })} placeholder="Como se resolve (aparece depois de responder)" />
      </Rotulo>

      <OrigemCampos valor={d.origem} onChange={(origem) => setD({ ...d, origem })} />
      <SeletorAssunto disciplinaId={d.disciplinaId} assuntoId={d.assuntoId} onChange={(v) => setD({ ...d, ...v })} />

      <div className="mb-3">
        <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">Dificuldade</span>
        <div className="grid grid-cols-3 gap-2">
          {([1, 2, 3] as Dificuldade[]).map((n) => (
            <button key={n} type="button" onClick={() => setD({ ...d, dificuldade: n })}
              className={`min-h-11 rounded-xl border font-semibold ${d.dificuldade === n ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 dark:border-slate-700'}`}>
              {n === 1 ? 'Fácil' : n === 2 ? 'Média' : 'Difícil'}
            </button>
          ))}
        </div>
      </div>
      <Rotulo texto="Etiquetas" dica="Separe por vírgula.">
        <Entrada value={tags} onChange={(e) => setTags(e.target.value)} />
      </Rotulo>

      {problema && <p className="mb-3 rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{problema}</p>}
      {salvo && <p className="mb-3 text-sm text-teal-700 dark:text-teal-300">{salvo}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Botao onClick={() => salvar(false)}>Salvar</Botao>
        {!id && <Botao variante="secundario" onClick={() => salvar(true)}>Salvar e cadastrar outra</Botao>}
        {id && (
          <Botao variante="perigo" onClick={async () => { if (window.confirm('Excluir esta questão? O histórico de respostas continua nas estatísticas.')) { await excluirQuestao(db, id); nav('/questoes') } }}>
            Excluir
          </Botao>
        )}
      </div>
    </Pagina>
  )
}
