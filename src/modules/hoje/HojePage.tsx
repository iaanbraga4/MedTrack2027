import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { precisaLembreteBackup } from '../../domain/ajustes'
import { temDados } from '../../domain/backup/backup'
import { carregarFila } from '../../domain/revisao'
import { diasAte } from '../../domain/tempo'
import { useAjustes } from '../../ui/ajustes'
import { useCatalogo } from '../../ui/catalogo'
import { BotaoLink, Cartao, Pagina } from '../../ui/componentes'
import { PainelSemana } from './PainelSemana'
import { HojePlano } from './HojePlano'

function saudacao() {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export function HojePage() {
  const ajustes = useAjustes()
  const { vestibulares } = useCatalogo()
  const resumo = useLiveQuery(async () => {
    const { fila, ctx } = await carregarFila(db, { tipo: 'tudo' })
    const conta = (lista: typeof fila.vencidos, tipo: 'cartao' | 'erro') => lista.filter((i) => i.itemTipo === tipo).length
    return {
      cartoesVencidos: conta(fila.vencidos, 'cartao'),
      cartoesNovos: conta(fila.novos, 'cartao'),
      erros: conta(fila.vencidos, 'erro') + conta(fila.novos, 'erro'),
      total: fila.vencidos.length + fila.novos.length,
      vazio: ctx.cartoes.size + ctx.erros.size === 0,
      temDados: await temDados(db),
    }
  }, [])
  const agora = Date.now()
  const provas = vestibulares
    .filter((v) => v.ativo && v.dataProva && diasAte(v.dataProva, agora) >= 0)
    .map((v) => ({ ...v, dias: diasAte(v.dataProva!, agora) }))
    .sort((a, b) => a.dias - b.dias)
  const lembrete = resumo && precisaLembreteBackup(ajustes, resumo.temDados, agora)
  const emAndamento = useLiveQuery(async () => (await db.simulados.toArray()).find((s) => !s.finalizadoEm && s.excluidoEm == null), [])

  return (
    <Pagina titulo={`${saudacao()}, Ian`}>
      <Cartao className="mb-4">
        <h2 className="mb-1 text-lg font-bold">Revisões de hoje</h2>
        {!resumo ? (
          <p className="text-slate-500">Carregando…</p>
        ) : resumo.total === 0 ? (
          <p className="mb-1 text-slate-500">{resumo.vazio ? 'Crie seus primeiros cartões ou importe do Anki para começar.' : 'Tudo em dia. Bom trabalho.'}</p>
        ) : (
          <>
            <div className="my-3 grid grid-cols-3 gap-2 text-center">
              <div><p className="text-3xl font-bold">{resumo.cartoesVencidos}</p><p className="text-xs text-slate-500">cartões a revisar</p></div>
              <div><p className="text-3xl font-bold">{resumo.cartoesNovos}</p><p className="text-xs text-slate-500">cartões novos</p></div>
              <div><p className="text-3xl font-bold text-amber-500">{resumo.erros}</p><p className="text-xs text-slate-500">erros</p></div>
            </div>
            <BotaoLink to="/revisar" className="min-h-16 w-full text-lg">Começar revisão ({resumo.total})</BotaoLink>
          </>
        )}
      </Cartao>

      <HojePlano />

      {emAndamento && (
        <Cartao className="mb-4">
          <p className="mb-2 font-semibold">Simulado em andamento: {emAndamento.nome}</p>
          <BotaoLink to={`/simulados/${emAndamento.id}`} className="w-full">Continuar simulado</BotaoLink>
        </Cartao>
      )}

      {lembrete && (
        <Cartao className="mb-4 border-amber-400 dark:border-amber-600">
          <p className="mb-2 font-semibold">{ajustes.ultimoExport ? 'Faz mais de uma semana desde o último backup.' : 'Você ainda não exportou um backup.'}</p>
          <p className="mb-3 text-sm text-slate-500">Os dados ficam só neste aparelho. Exporte o arquivo e guarde no Drive ou no PC.</p>
          <BotaoLink to="/ajustes" variante="secundario" className="w-full">Fazer backup agora</BotaoLink>
        </Cartao>
      )}

      <PainelSemana />

      <Cartao className="mb-4">
        <h2 className="mb-2 text-lg font-bold">Contagem regressiva</h2>
        {provas.length === 0 ? (
          <p className="text-sm text-slate-500">Preencha as datas das provas em Ajustes › Disciplinas, assuntos e vestibulares quando os editais saírem.</p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {provas.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">
                <span className="font-medium">{p.nome}</span>
                <span className="font-semibold">{p.dias === 0 ? 'hoje' : `${p.dias} dia${p.dias === 1 ? '' : 's'}`}</span>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <div className="mb-2 grid grid-cols-2 gap-2">
        <BotaoLink to="/timer" variante="secundario">Timer de estudo</BotaoLink>
        <BotaoLink to="/questoes/resolver?n=10" variante="secundario">Resolver 10 questões</BotaoLink>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <BotaoLink to="/cartoes/novo" variante="secundario">+ Cartão</BotaoLink>
        <BotaoLink to="/questoes/nova" variante="secundario">+ Questão</BotaoLink>
        <BotaoLink to="/erros/novo" variante="secundario">+ Erro</BotaoLink>
      </div>
    </Pagina>
  )
}
