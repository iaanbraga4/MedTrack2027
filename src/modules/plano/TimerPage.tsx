import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { db } from '../../db/db'
import { ATIVIDADES, type Atividade } from '../../db/types'
import { agendaPorPadrao, salvarSessao } from '../../domain/plano'
import { formatarTempo } from '../../domain/questoes'
import { comecarFoco, comecarPausa, decorridoFase, focoEfetivo, iniciarTimer, pausar, restanteFase, retomar, rodando } from '../../domain/timer'
import { useCatalogo } from '../../ui/catalogo'
import { Botao, Cartao, Entrada, Pagina, Rotulo, Selecao } from '../../ui/componentes'
import { SeletorAssunto } from '../../ui/SeletorAssunto'
import { useAgora } from '../../ui/tempo'
import { definirTimer, liberarAudio, useTimer } from '../../ui/timerStore'

function Configurar() {
  const [sp] = useSearchParams()
  const [alvo, setAlvo] = useState({ disciplinaId: sp.get('disciplina'), assuntoId: sp.get('assunto') })
  const [atividade, setAtividade] = useState<Atividade>((sp.get('atividade') as Atividade) || 'teoria')
  const [modo, setModo] = useState<'pomodoro' | 'livre'>('pomodoro')
  const [focoMin, setFocoMin] = useState(25)
  const [pausaMin, setPausaMin] = useState(5)
  return (
    <Pagina titulo="Timer de estudo">
      <SeletorAssunto disciplinaId={alvo.disciplinaId} assuntoId={alvo.assuntoId} onChange={setAlvo} />
      <Rotulo texto="Atividade">
        <Selecao value={atividade} onChange={(e) => setAtividade(e.target.value as Atividade)}>
          {ATIVIDADES.map((a) => <option key={a} value={a}>{a}</option>)}
        </Selecao>
      </Rotulo>
      <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
        {(['pomodoro', 'livre'] as const).map((m) => (
          <button key={m} type="button" onClick={() => setModo(m)} className={`min-h-11 rounded-lg font-semibold ${modo === m ? 'bg-white shadow dark:bg-slate-950' : ''}`}>
            {m === 'pomodoro' ? 'Pomodoro' : 'Estudo livre'}
          </button>
        ))}
      </div>
      {modo === 'pomodoro' && (
        <div className="grid grid-cols-2 gap-x-3">
          <Rotulo texto="Foco (min)"><Entrada type="number" min={5} max={120} inputMode="numeric" value={focoMin} onChange={(e) => setFocoMin(Math.max(1, Number(e.target.value) || 25))} /></Rotulo>
          <Rotulo texto="Pausa (min)"><Entrada type="number" min={1} max={60} inputMode="numeric" value={pausaMin} onChange={(e) => setPausaMin(Math.max(1, Number(e.target.value) || 5))} /></Rotulo>
        </div>
      )}
      <Botao
        className="min-h-16 w-full text-lg"
        disabled={!alvo.disciplinaId && atividade !== 'outro'}
        onClick={() => { liberarAudio(); definirTimer(iniciarTimer({ modo, focoMin, pausaMin, ...alvo, atividade, blocoId: sp.get('bloco') }, Date.now())) }}
      >
        Começar
      </Botao>
      {!alvo.disciplinaId && atividade !== 'outro' && <p className="mt-2 text-center text-xs text-slate-500">Escolha a disciplina para o tempo entrar nas estatísticas.</p>}
    </Pagina>
  )
}

export function TimerPage() {
  const t = useTimer()
  const cat = useCatalogo()
  const nav = useNavigate()
  const agora = useAgora(500, !!t)
  const [encerrando, setEncerrando] = useState<{ agenda: boolean } | null>(null)
  const [aviso, setAviso] = useState('')

  if (!t) {
    return aviso ? (
      <Pagina titulo="Sessão salva">
        <Cartao className="mb-4">{aviso}</Cartao>
        <div className="grid gap-2 sm:grid-cols-2">
          <Botao onClick={() => setAviso('')}>Nova sessão</Botao>
          <Botao variante="secundario" onClick={() => nav('/')}>Ir para Hoje</Botao>
        </div>
      </Pagina>
    ) : <Configurar />
  }

  const titulo = [t.disciplinaId ? cat.caminho(t.disciplinaId, t.assuntoId) : 'Sem disciplina', t.atividade].join(' · ')
  const resta = restanteFase(t, agora)
  const grande = resta != null ? formatarTempo(resta) : formatarTempo(decorridoFase(t, agora))
  const rotuloFase = t.modo === 'livre' ? (rodando(t) ? 'Estudando' : 'Pausado')
    : t.fase === 'foco' ? (rodando(t) ? 'Foco' : 'Foco pausado')
    : t.fase === 'pausa' ? (rodando(t) ? 'Pausa' : 'Pausa parada')
    : t.fase === 'fimFoco' ? 'Foco concluído' : 'Pausa concluída'

  async function salvar(agenda: boolean) {
    const r = await salvarSessao(db, t!, Date.now(), agenda)
    definirTimer(null)
    setEncerrando(null)
    setAviso(r
      ? `Você estudou ${formatarTempo(r.sessao.duracaoMs)}.${r.revisoes ? ' As revisões de 24 horas, 7 dias e 30 dias foram agendadas.' : ''}`
      : 'Menos de 1 minuto de estudo: a sessão não foi salva.')
  }

  if (encerrando) {
    return (
      <Pagina titulo="Encerrar sessão">
        <Cartao className="mb-4">
          <p className="text-lg">Tempo de estudo: <strong>{formatarTempo(focoEfetivo(t, agora))}</strong></p>
          <p className="text-sm text-slate-500">{titulo}{t.modo === 'pomodoro' ? ` · ${t.ciclos} ciclo(s)` : ''}. Pausas não contam.</p>
        </Cartao>
        <label className="mb-4 flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-teal-600" checked={encerrando.agenda} onChange={(e) => setEncerrando({ agenda: e.target.checked })} />
          Agendar revisões de 24 horas, 7 dias e 30 dias deste assunto
        </label>
        <div className="grid gap-2 sm:grid-cols-3">
          <Botao onClick={() => salvar(encerrando.agenda)}>Salvar sessão</Botao>
          <Botao variante="secundario" onClick={() => setEncerrando(null)}>Voltar ao timer</Botao>
          <Botao variante="perigo" onClick={() => { if (window.confirm('Descartar esta sessão sem salvar o tempo?')) definirTimer(null) }}>Descartar</Botao>
        </div>
      </Pagina>
    )
  }

  return (
    <Pagina titulo="Timer de estudo">
      <Cartao className="mb-4 text-center">
        <p className="mb-1 text-sm text-slate-500">{titulo}</p>
        <p className={`text-sm font-semibold ${t.fase === 'pausa' ? 'text-sky-600 dark:text-sky-400' : 'text-teal-700 dark:text-teal-300'}`}>{rotuloFase}</p>
        <p className="my-4 text-7xl font-bold tabular-nums" aria-live="polite">{grande}</p>
        <p className="text-sm text-slate-500">Estudo efetivo: {formatarTempo(focoEfetivo(t, agora))}{t.modo === 'pomodoro' ? ` · ${t.ciclos} ciclo(s)` : ''}</p>
      </Cartao>
      <div className="mb-3 grid gap-2">
        {t.fase === 'fimFoco' && <Botao className="min-h-14 text-lg" onClick={() => { liberarAudio(); definirTimer(comecarPausa(t, Date.now())) }}>Começar pausa de {t.pausaMin} min</Botao>}
        {(t.fase === 'fimPausa' || t.fase === 'fimFoco') && <Botao className="min-h-14 text-lg" variante={t.fase === 'fimFoco' ? 'secundario' : 'primario'} onClick={() => { liberarAudio(); definirTimer(comecarFoco(t, Date.now())) }}>Começar outro foco de {t.focoMin} min</Botao>}
        {(t.fase === 'foco' || t.fase === 'pausa') && (rodando(t)
          ? <Botao className="min-h-14 text-lg" variante="secundario" onClick={() => definirTimer(pausar(t, Date.now()))}>Pausar</Botao>
          : <Botao className="min-h-14 text-lg" onClick={() => { liberarAudio(); definirTimer(retomar(t, Date.now())) }}>Continuar</Botao>)}
        <Botao variante="perigo" onClick={() => setEncerrando({ agenda: agendaPorPadrao(t.atividade) })}>Encerrar sessão</Botao>
      </div>
      <p className="text-center text-xs text-slate-500">Pode sair desta tela ou fechar o app: o tempo continua sendo contado. O bipe de fim de foco só toca com o app aberto. <Link to="/" className="underline">Ir para Hoje</Link></p>
    </Pagina>
  )
}
