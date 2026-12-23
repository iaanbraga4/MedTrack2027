import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../../db/db'
import { escreverCsvAnki, escreverTextoAnki, lerTextoAnki } from '../../domain/anki/anki'
import { importarCartoes } from '../../domain/cartoes'
import { idsDoAssunto, passaFiltro } from '../../domain/revisao'
import { chaveDia } from '../../domain/tempo'
import { baixarArquivo, baixarBytes } from '../../ui/arquivos'
import { montarApkg } from '../../ui/apkg'
import { useCatalogo } from '../../ui/catalogo'
import { AreaTexto, Botao, Cartao, Pagina } from '../../ui/componentes'
import { SeletorAssunto, SeletorVestibulares } from '../../ui/SeletorAssunto'

function Importar() {
  const [texto, setTexto] = useState('')
  const [alvo, setAlvo] = useState<{ disciplinaId: string | null; assuntoId: string | null }>({ disciplinaId: null, assuntoId: null })
  const [vest, setVest] = useState<string[]>([])
  const [msg, setMsg] = useState('')
  const leitura = useMemo(() => lerTextoAnki(texto), [texto])

  async function importar() {
    const n = await importarCartoes(db, leitura.cartoes, { ...alvo, vestibularIds: vest, tags: ['importado-anki'] })
    setMsg(`${n} cartão(ões) importado(s). Eles entram como novos, respeitando o limite diário.`)
    setTexto('')
  }

  return (
    <Cartao className="mb-4">
      <h2 className="mb-2 text-lg font-bold">Importar</h2>
      <p className="mb-2 text-sm text-slate-500">Cole o texto ou escolha um arquivo .txt: pergunta na primeira linha, resposta nas linhas seguintes, uma linha em branco entre cartões.</p>
      <input
        type="file"
        accept=".txt,text/plain"
        className="mb-2 block w-full text-sm"
        onChange={async (e) => { const f = e.target.files?.[0]; if (f) setTexto(await f.text()) }}
      />
      <AreaTexto rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={'Qual organela produz ATP\nMitocôndria\n\nFunção do ribossomo\nSíntese de proteínas'} />
      {texto.trim() && (
        <p className="my-2 text-sm">
          <strong>{leitura.cartoes.length}</strong> cartão(ões) encontrados
          {leitura.ignorados.length > 0 && <> · {leitura.ignorados.length} bloco(s) sem resposta ficarão de fora: {leitura.ignorados.slice(0, 3).join('; ')}{leitura.ignorados.length > 3 ? '…' : ''}</>}
        </p>
      )}
      <p className="mb-2 mt-3 text-sm font-semibold">Todos os cartões importados vão para:</p>
      <SeletorAssunto disciplinaId={alvo.disciplinaId} assuntoId={alvo.assuntoId} onChange={setAlvo} />
      <SeletorVestibulares valor={vest} onChange={setVest} />
      <Botao className="w-full" disabled={leitura.cartoes.length === 0} onClick={importar}>Importar {leitura.cartoes.length || ''} cartão(ões)</Botao>
      {msg && <p className="mt-2 text-sm text-teal-700 dark:text-teal-300">{msg}</p>}
    </Cartao>
  )
}

function Exportar() {
  const cat = useCatalogo()
  const [f, setF] = useState<{ disciplinaId: string | null; assuntoId: string | null }>({ disciplinaId: null, assuntoId: null })
  const [copiado, setCopiado] = useState(false)
  const [apkg, setApkg] = useState<'parado' | 'gerando' | string>('parado')
  const cartoes = useLiveQuery(() => db.cartoes.toArray(), []) ?? []
  const lista = useMemo(() => {
    const af = f.assuntoId ? idsDoAssunto(f.assuntoId, cat.assuntos) : null
    return cartoes.filter((c) => c.excluidoEm == null && passaFiltro(c, { tipo: 'cartoes', ...f }, af))
  }, [cartoes, f, cat.assuntos])
  const hoje = chaveDia(Date.now() + 4 * 3_600_000)
  const nomeBase = `medtrack-cartoes-${hoje}`
  const comTags = () => lista.map((c) => ({ ...c, tags: [cat.caminho(c.disciplinaId, c.assuntoId).replace(/ › /g, '::'), ...c.tags].filter(Boolean) }))

  return (
    <Cartao>
      <h2 className="mb-2 text-lg font-bold">Exportar</h2>
      <SeletorAssunto permitirTodas disciplinaId={f.disciplinaId} assuntoId={f.assuntoId} onChange={setF} />
      <p className="mb-2 text-sm">{lista.length} cartão(ões) selecionados</p>
      <Botao
        className="mb-2 w-full"
        disabled={!lista.length || apkg === 'gerando'}
        onClick={async () => {
          setApkg('gerando')
          try {
            const bytes = await montarApkg(comTags().map((c) => ({ id: c.id, frente: c.frente, verso: c.verso, tags: c.tags, baralho: c.disciplinaId ? cat.discPorId.get(c.disciplinaId)?.nome ?? 'Geral' : 'Geral' })))
            baixarBytes(`${nomeBase}.apkg`, bytes, 'application/apkg')
            setApkg('parado')
          } catch {
            setApkg('Não consegui gerar o arquivo .apkg. Tente de novo ou use o CSV.')
          }
        }}
      >
        {apkg === 'gerando' ? 'Gerando .apkg…' : 'Baixar pacote do Anki (.apkg)'}
      </Botao>
      {apkg !== 'parado' && apkg !== 'gerando' && <p className="mb-2 text-sm text-red-700 dark:text-red-300">{apkg}</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        <Botao variante="secundario" disabled={!lista.length} onClick={() => baixarArquivo(`${nomeBase}.txt`, escreverTextoAnki(lista))}>Baixar texto</Botao>
        <Botao variante="secundario" disabled={!lista.length} onClick={() => baixarArquivo(`${nomeBase}.csv`, escreverCsvAnki(comTags()), 'text/csv')}>Baixar CSV (Anki)</Botao>
        <Botao
          variante="secundario"
          disabled={!lista.length}
          onClick={async () => { await navigator.clipboard.writeText(escreverTextoAnki(lista)); setCopiado(true); setTimeout(() => setCopiado(false), 2000) }}
        >
          {copiado ? 'Copiado' : 'Copiar texto'}
        </Botao>
      </div>
      <p className="mt-2 text-xs text-slate-500">No Anki: Arquivo › Importar e escolha o .apkg (ou o CSV). O .apkg cria o baralho MedTrack 2027 com um subbaralho por disciplina; os cartões entram como novos e o assunto vira etiqueta. Exportar de novo atualiza os mesmos cartões no Anki, sem duplicar.</p>
    </Cartao>
  )
}

export function AnkiPage() {
  return (
    <Pagina titulo="Anki">
      <Importar />
      <Exportar />
    </Pagina>
  )
}
