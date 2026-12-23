import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db } from '../../db/db'
import { salvarAjuste } from '../../domain/ajustes'
import { fichaMarkdown, montarFicha, pacoteParaIA, PERFIL_VAZIO, type Perfil } from '../../domain/ficha'
import { chaveDia } from '../../domain/tempo'
import { useAjustes } from '../../ui/ajustes'
import { baixarArquivo } from '../../ui/arquivos'
import { useCatalogo } from '../../ui/catalogo'
import { AreaTexto, Botao, Cartao, Pagina, Rotulo, Selecao } from '../../ui/componentes'
import { Markdown } from '../../ui/Markdown'

const CAMPOS: { chave: keyof Perfil; rotulo: string; dica: string }[] = [
  { chave: 'meta', rotulo: 'Objetivo', dica: 'Ex.: Medicina em 2027, de preferência numa pública; cidades que aceito' },
  { chave: 'prioridades', rotulo: 'Prioridades', dica: 'Quais provas e matérias vêm primeiro agora' },
  { chave: 'rotina', rotulo: 'Rotina', dica: 'Escola ou cursinho, horários livres, como você estuda' },
  { chave: 'dificuldades', rotulo: 'Dificuldades', dica: 'O que mais te trava (o app junta os padrões de erro sozinho)' },
  { chave: 'observacoes', rotulo: 'Observações para o tutor', dica: 'Como prefere que expliquem, o que já tentou' },
]

export function FichaPage() {
  const a = useAjustes()
  const cat = useCatalogo()
  const [perfil, setPerfil] = useState<Perfil>(PERFIL_VAZIO)
  const [editado, setEditado] = useState(false)
  const [nErros, setNErros] = useState(10)
  const [msg, setMsg] = useState('')
  useEffect(() => { if (!editado) setPerfil({ ...PERFIL_VAZIO, ...a.perfil }) }, [a.perfil, editado])

  const dados = useLiveQuery(async () => {
    const [disciplinas, assuntos, vestibulares, cartoes, revisoes, erros, questoes, tentativas, simulados, blocos, sessoes, redacoes, discursivas] = await Promise.all([
      db.disciplinas.toArray(), db.assuntos.toArray(), db.vestibulares.toArray(), db.cartoes.toArray(), db.registrosRevisao.toArray(),
      db.erros.toArray(), db.questoes.toArray(), db.tentativas.toArray(), db.simulados.toArray(), db.blocos.toArray(), db.sessoes.toArray(),
      db.redacoes.toArray(), db.discursivas.toArray(),
    ])
    return { disciplinas, assuntos, vestibulares, cartoes, revisoes, erros, questoes, tentativas, simulados, blocos, sessoes, redacoes, discursivas }
  }, [])

  const ficha = useMemo(() => (dados ? montarFicha({ ...dados, perfil }, Date.now()) : null), [dados, perfil])
  const md = useMemo(() => (ficha ? fichaMarkdown(ficha) : ''), [ficha])
  const pacote = () => (ficha && dados ? pacoteParaIA(ficha, dados.erros, dados.questoes, (e) => cat.caminho(e.disciplinaId, e.assuntoId), nErros) : '')

  async function salvarPerfil() {
    await salvarAjuste(db, 'perfil', perfil)
    setEditado(false)
    setMsg('Textos salvos.')
  }
  async function copiar(texto: string, aviso: string) {
    try { await navigator.clipboard.writeText(texto); setMsg(aviso) } catch { setMsg('Não consegui copiar. Use o botão de baixar.') }
  }
  const hoje = chaveDia(Date.now())

  return (
    <Pagina titulo="Ficha do aluno">
      <p className="mb-4 text-sm text-slate-500">
        A ficha junta o seu perfil (que você escreve) com o que o app mede: nível por disciplina, assuntos fracos, rotina, padrões de erro, redação e simulados.
        Leve para o seu tutor de IA em Markdown, ou copie o pacote com os erros recentes e cole direto na conversa.
      </p>

      <Cartao className="mb-4">
        <h2 className="mb-2 text-lg font-bold">Levar para a IA</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <Botao disabled={!md} onClick={() => copiar(pacote(), 'Pacote copiado. Cole numa conversa com o seu tutor de IA.')}>Copiar pacote (ficha + erros)</Botao>
          <Botao variante="secundario" disabled={!md} onClick={() => baixarArquivo(`pacote_ia_${hoje}.txt`, pacote())}>Baixar pacote (.txt)</Botao>
          <Botao variante="secundario" disabled={!md} onClick={() => baixarArquivo('ficha_do_aluno.md', md, 'text/markdown')}>Baixar ficha_do_aluno.md</Botao>
          <Botao variante="secundario" disabled={!md} onClick={() => copiar(md, 'Ficha copiada.')}>Copiar só a ficha</Botao>
        </div>
        <Rotulo texto="Erros recentes no pacote">
          <Selecao value={nErros} onChange={(e) => setNErros(Number(e.target.value))}>
            {[5, 10, 20, 30].map((n) => <option key={n} value={n}>Os {n} mais recentes</option>)}
          </Selecao>
        </Rotulo>
        {msg && <p className="text-sm text-teal-700 dark:text-teal-300">{msg}</p>}
      </Cartao>

      <Cartao className="mb-4">
        <h2 className="mb-2 text-lg font-bold">O que você escreve</h2>
        {CAMPOS.map((c) => (
          <Rotulo key={c.chave} texto={c.rotulo} dica={c.dica}>
            <AreaTexto rows={3} value={perfil[c.chave]} onChange={(e) => { setPerfil({ ...perfil, [c.chave]: e.target.value }); setEditado(true) }} />
          </Rotulo>
        ))}
        <Botao className="w-full" disabled={!editado} onClick={salvarPerfil}>{editado ? 'Salvar textos' : 'Textos salvos'}</Botao>
      </Cartao>

      <Cartao>
        <h2 className="mb-2 text-lg font-bold">Prévia</h2>
        {ficha ? <Markdown texto={md} /> : <p>Carregando…</p>}
      </Cartao>
    </Pagina>
  )
}
