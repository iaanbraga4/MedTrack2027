import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import remarkBreaks from 'remark-breaks'
import remarkGfm from 'remark-gfm'
import rehypeKatex from 'rehype-katex'

/** Markdown + LaTeX ($...$ e $$...$$). Cada quebra de linha vira uma linha nova, como no Anki. */
export function Markdown({ texto, className = '' }: { texto: string; className?: string }) {
  return (
    <div className={`md break-words ${className}`}>
      <ReactMarkdown remarkPlugins={[[remarkGfm, { singleTilde: false }], remarkMath, remarkBreaks]} rehypePlugins={[rehypeKatex]}>
        {texto}
      </ReactMarkdown>
    </div>
  )
}

/** Versão curta em texto simples, para listas. */
export function resumo(texto: string, max = 120) {
  const t = texto.replace(/\$\$?([^$]*)\$\$?/g, '$1').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 1) + '…' : t
}
