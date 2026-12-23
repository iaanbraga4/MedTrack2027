import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, snapshotsDb, TABELAS } from '../../db/db'
import { salvarAjuste } from '../../domain/ajustes'
import { apagarTudo, importarBackup, montarBackup, nomeArquivoBackup, validarBackup, type ModoImportacao, type Validacao } from '../../domain/backup/backup'
import { useAjustes } from '../../ui/ajustes'
import { baixarArquivo } from '../../ui/arquivos'
import { Botao, BotaoLink, Cartao, Pagina, Rotulo, Selecao } from '../../ui/componentes'
import { AjustesIA } from './AjustesIA'
import { AjustesSync } from './AjustesSync'

const NOMES: Record<string, string> = {
  disciplinas: 'disciplinas', assuntos: 'assuntos', vestibulares: 'vestibulares', cartoes: 'cartões',
  agenda: 'itens na agenda', registrosRevisao: 'revisões feitas', erros: 'erros', ajustes: 'ajustes',
  questoes: 'questões', tentativas: 'respostas a questões', simulados: 'simulados',
  blocos: 'blocos do cronograma', sessoes: 'sessões de estudo', revisoesAssunto: 'revisões de assunto',
  redacoes: 'redações', discursivas: 'discursivas',
}

function dataHora(ms: number) {
  return new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
}

export function AjustesPage() {
  const a = useAjustes()
  const [validacao, setValidacao] = useState<Validacao | null>(null)
  const [msg, setMsg] = useState('')
  const [persistente, setPersistente] = useState<boolean | null>(null)
  const snapshots = useLiveQuery(() => snapshotsDb.snapshots.orderBy('data').reverse().toArray(), []) ?? []

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistente).catch(() => setPersistente(null))
  }, [])

  async function exportar() {
    const b = await montarBackup(db)
    baixarArquivo(nomeArquivoBackup(), JSON.stringify(b, null, 1), 'application/json')
    await salvarAjuste(db, 'ultimoExport', Date.now())
    setMsg('Backup baixado. Guarde o arquivo no Google Drive ou no PC.')
  }

  async function importar(modo: ModoImportacao) {
    if (!validacao?.ok) return
    const aviso = modo === 'substituir'
      ? 'Substituir TODOS os dados deste aparelho pelo conteúdo do arquivo?'
      : 'Mesclar o arquivo com os dados deste aparelho? Em cada registro vence a versão alterada por último.'
    if (!window.confirm(aviso)) return
    await importarBackup(db, validacao.dados, modo)
    setValidacao(null)
    setMsg(modo === 'substituir' ? 'Dados substituídos pelo backup.' : 'Backup mesclado.')
  }

  async function restaurar(conteudo: string, data: string) {
    const v = validarBackup(conteudo)
    if (!v.ok) { setMsg(v.erro); return }
    if (!window.confirm(`Voltar todos os dados para a cópia de ${data.split('-').reverse().join('/')}? O que foi feito depois dela será perdido.`)) return
    await importarBackup(db, v.dados, 'substituir')
    setMsg('Cópia restaurada.')
  }

  return (
    <Pagina titulo="Ajustes">
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <BotaoLink to="/assuntos" variante="secundario">Disciplinas, assuntos e vestibulares</BotaoLink>
        <BotaoLink to="/estatisticas" variante="secundario">Estatísticas</BotaoLink>
        <BotaoLink to="/ficha" variante="secundario">Ficha do aluno e pacote para IA</BotaoLink>
        <BotaoLink to="/cartoes/anki" variante="secundario">Anki: importar e exportar (.apkg)</BotaoLink>
      </div>
      <AjustesSync />
      <AjustesIA />
      <Cartao className="mb-4">
        <h2 className="mb-3 text-lg font-bold">Aparência</h2>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {(['escuro', 'claro'] as const).map((t) => (
            <Botao key={t} variante={a.tema === t ? 'primario' : 'secundario'} onClick={() => salvarAjuste(db, 'tema', t)}>{t === 'escuro' ? 'Modo escuro' : 'Modo claro'}</Botao>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Botao variante="secundario" aria-label="Diminuir fonte" onClick={() => salvarAjuste(db, 'fonte', Math.max(85, a.fonte - 5))}>A−</Botao>
          <span className="flex-1 text-center">Fonte {a.fonte}%</span>
          <Botao variante="secundario" aria-label="Aumentar fonte" onClick={() => salvarAjuste(db, 'fonte', Math.min(140, a.fonte + 5))}>A+</Botao>
        </div>
      </Cartao>

      <Cartao className="mb-4">
        <h2 className="mb-3 text-lg font-bold">Revisões</h2>
        <Rotulo texto="Retenção desejada" dica="Chance de lembrar na hora da revisão. Mais alta = mais revisões por dia.">
          <Selecao value={String(a.retencao)} onChange={(e) => salvarAjuste(db, 'retencao', Number(e.target.value))}>
            {[0.8, 0.85, 0.9, 0.93, 0.95].map((r) => <option key={r} value={r}>{Math.round(r * 100)}%</option>)}
          </Selecao>
        </Rotulo>
        <Rotulo texto="Cartões novos por dia">
          <Selecao value={String(a.novosPorDia)} onChange={(e) => salvarAjuste(db, 'novosPorDia', Number(e.target.value))}>
            {[5, 10, 15, 20, 30, 40, 50, 75, 100, 9999].map((n) => <option key={n} value={n}>{n === 9999 ? 'Sem limite' : n}</option>)}
          </Selecao>
        </Rotulo>
      </Cartao>

      <Cartao className="mb-4">
        <h2 className="mb-3 text-lg font-bold">Questões</h2>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-teal-600" checked={a.erroAutomatico} onChange={(e) => salvarAjuste(db, 'erroAutomatico', e.target.checked)} />
          Questão errada vai direto para o caderno de erros (pré-preenchida)
        </label>
      </Cartao>

      <Cartao className="mb-4">
        <h2 className="mb-1 text-lg font-bold">Backup</h2>
        <p className="mb-3 text-sm text-slate-500">
          {a.ultimoExport ? `Último backup exportado em ${dataHora(a.ultimoExport)}.` : 'Você ainda não exportou nenhum backup.'} Os dados ficam só neste aparelho; o arquivo é a sua garantia.
        </p>
        <Botao className="mb-3 w-full" onClick={exportar}>Exportar backup (JSON)</Botao>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">Importar backup</span>
          <input
            type="file"
            accept=".json,application/json"
            className="block w-full text-sm"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setValidacao(validarBackup(await f.text())); e.target.value = '' }}
          />
        </label>
        {validacao && !validacao.ok && <p className="mt-2 text-sm text-red-600">{validacao.erro}</p>}
        {validacao?.ok && (
          <div className="mt-3 rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
            <p className="mb-2 text-sm">
              Backup de {dataHora(Date.parse(validacao.dados.exportadoEm))}:{' '}
              {TABELAS.filter((t) => ['cartoes', 'erros', 'questoes', 'redacoes', 'assuntos', 'registrosRevisao'].includes(t)).map((t) => `${validacao.resumo[t]} ${NOMES[t]}`).join(', ')}.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Botao variante="perigo" onClick={() => importar('substituir')}>Substituir tudo</Botao>
              <Botao variante="secundario" onClick={() => importar('mesclar')}>Mesclar</Botao>
            </div>
          </div>
        )}
        {msg && <p className="mt-3 text-sm text-teal-700 dark:text-teal-300">{msg}</p>}
      </Cartao>

      <Cartao className="mb-4">
        <h2 className="mb-1 text-lg font-bold">Cópias automáticas</h2>
        <p className="mb-3 text-sm text-slate-500">Uma cópia por dia, ao abrir o app, guardada neste aparelho. Ficam as 7 últimas.</p>
        {snapshots.length === 0 && <p className="text-sm text-slate-500">Nenhuma cópia ainda. A primeira é feita quando houver cartões ou erros.</p>}
        <ul className="space-y-2">
          {snapshots.map((s) => (
            <li key={s.data} className="flex items-center justify-between gap-2">
              <span>{s.data.split('-').reverse().join('/')} · {dataHora(s.criadoEm).split(' ')[1]}</span>
              <span className="flex gap-1">
                <Botao variante="fantasma" onClick={() => baixarArquivo(`medtrack-copia-${s.data}.json`, s.conteudo, 'application/json')}>Baixar</Botao>
                <Botao variante="fantasma" onClick={() => restaurar(s.conteudo, s.data)}>Restaurar</Botao>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          Armazenamento protegido pelo navegador: {persistente === null ? 'não informado' : persistente ? 'sim' : 'não (instale o app para o navegador proteger os dados)'}
        </p>
      </Cartao>

      <Cartao className="mb-4 border-red-300 dark:border-red-900">
        <h2 className="mb-1 text-lg font-bold">Apagar dados</h2>
        <p className="mb-3 text-sm text-slate-500">Apaga cartões, questões, erros, assuntos e histórico deste aparelho. As cópias automáticas continuam. Com a sincronização ligada, os dados voltam do GitHub na próxima sincronização: desligue-a antes neste aparelho se quiser começar do zero.</p>
        <Botao
          variante="perigo"
          className="w-full"
          onClick={async () => {
            const r = window.prompt('Para apagar tudo, digite APAGAR')
            if (r?.trim().toUpperCase() === 'APAGAR') { await apagarTudo(db); setMsg('Dados apagados.') }
          }}
        >
          Apagar todos os dados
        </Botao>
      </Cartao>
      <p className="text-center text-xs text-slate-500">MedTrack 2027 · versão {__VERSAO__}</p>
    </Pagina>
  )
}
