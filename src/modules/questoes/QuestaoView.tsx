import type { Questao } from '../../db/types'
import { rotuloOrigem } from '../../domain/erros'
import { ROTULO_DIFICULDADE } from '../../domain/questoes'
import { useCatalogo } from '../../ui/catalogo'
import { AreaTexto, Etiqueta } from '../../ui/componentes'
import { Markdown } from '../../ui/Markdown'

export function CabecalhoQuestao({ q }: { q: Questao }) {
  const cat = useCatalogo()
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {q.origem.tipo === 'autoral' && <Etiqueta forte>AUTORAL</Etiqueta>}
      <Etiqueta>{rotuloOrigem({ ...q.origem, tipo: 'oficial' })}</Etiqueta>
      {q.disciplinaId && <Etiqueta cor={cat.discPorId.get(q.disciplinaId)?.cor}>{cat.caminho(q.disciplinaId, q.assuntoId)}</Etiqueta>}
      <Etiqueta>{ROTULO_DIFICULDADE[q.dificuldade]}</Etiqueta>
    </div>
  )
}

export function Enunciado({ q }: { q: Questao }) {
  return (
    <>
      {q.enunciado.trim() && <Markdown texto={q.enunciado} className="mb-3 text-lg" />}
      {q.imagens.map((src, i) => (
        <img key={i} src={src} alt={`Imagem ${i + 1} do enunciado`} className="mb-3 max-h-[70vh] w-full rounded-xl bg-white object-contain" />
      ))}
    </>
  )
}

interface Props {
  q: Questao
  resposta: string
  onResposta?: (r: string) => void
  /** mostra gabarito e cores de certo/errado */
  corrigida?: boolean
}

/** Alternativas grandes (objetiva) ou campo de texto (discursiva). */
export function AreaResposta({ q, resposta, onResposta, corrigida }: Props) {
  if (q.tipo === 'discursiva') {
    return (
      <AreaTexto
        rows={5}
        aria-label="Sua resposta"
        placeholder="Escreva sua resposta"
        value={resposta}
        readOnly={corrigida || !onResposta}
        onChange={(e) => onResposta?.(e.target.value)}
      />
    )
  }
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Alternativas">
      {q.alternativas.map((a) => {
        const marcada = resposta === a.letra
        const certa = a.letra === q.gabarito
        let cor = 'border-slate-300 dark:border-slate-700'
        if (!corrigida && marcada) cor = 'border-teal-600 bg-teal-50 dark:bg-teal-950'
        if (corrigida && certa) cor = 'border-green-600 bg-green-50 dark:bg-green-950'
        if (corrigida && marcada && !certa) cor = 'border-red-600 bg-red-50 dark:bg-red-950'
        return (
          <button
            key={a.letra}
            type="button"
            role="radio"
            aria-checked={marcada}
            disabled={corrigida || !onResposta}
            onClick={() => onResposta?.(marcada ? '' : a.letra)}
            className={`flex min-h-14 w-full items-start gap-3 rounded-xl border-2 p-3 text-left ${cor}`}
          >
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold ${marcada ? 'bg-teal-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>{a.letra}</span>
            <Markdown texto={a.texto} className="flex-1 pt-1" />
          </button>
        )
      })}
    </div>
  )
}

export function Resolucao({ q }: { q: Questao }) {
  return (
    <div className="mt-4 rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
      {q.tipo === 'objetiva' && <p className="font-semibold">Gabarito: {q.gabarito}</p>}
      {q.tipo === 'discursiva' && q.respostaEsperada.trim() && (
        <>
          <p className="font-semibold">Resposta esperada</p>
          <Markdown texto={q.respostaEsperada} className="mb-2" />
        </>
      )}
      {q.resolucao.trim() ? (
        <>
          <p className="mt-2 font-semibold">Resolução</p>
          <Markdown texto={q.resolucao} />
        </>
      ) : (
        <p className="text-sm text-slate-500">Sem resolução cadastrada.</p>
      )}
    </div>
  )
}
