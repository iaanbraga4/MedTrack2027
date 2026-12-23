// Ficha do aluno: um retrato do estudo montado a partir dos dados do app, mais os textos que o
// Ian escreve (meta, prioridades, rotina, dificuldades). Sai em Markdown (ficha_do_aluno.md)
// e num pacote de texto para colar numa conversa com um tutor de IA. Lógica pura, testada.
import type {
  Assunto, BlocoCronograma, Cartao, Discursiva, Disciplina, Erro, Questao, Redacao, RegistroRevisao,
  SessaoEstudo, Simulado, Tentativa, Vestibular,
} from '../db/types'
import { alertas, diasEstudados, mapaDominio, montarEventos, nivelDe, padroesDeErro, sequencia, MEIA_VIDA_DIAS, JANELA_DIAS, type Evento, type Nivel } from './estatisticas'
import { DIAS_SEMANA, tempoSemanaComSessoes } from './plano'
import { GRADES, mediaDiscursivas, mediaPorCriterio, nomeBanca, notaTotal, recorrentes } from './escrita'
import { resultadoSimulado } from './simulados'
import { rotuloOrigem } from './erros'
import { chaveDia, DIA, diasAte } from './tempo'

import type { Perfil } from './perfil'
export { PERFIL_VAZIO, type Perfil } from './perfil'

export interface DadosFicha {
  perfil: Perfil
  disciplinas: Disciplina[]
  assuntos: Assunto[]
  vestibulares: Vestibular[]
  cartoes: Cartao[]
  revisoes: RegistroRevisao[]
  erros: Erro[]
  questoes: Questao[]
  tentativas: Tentativa[]
  simulados: Simulado[]
  blocos: BlocoCronograma[]
  sessoes: SessaoEstudo[]
  redacoes: Redacao[]
  discursivas: Discursiva[]
}

export interface LinhaDisciplina {
  disciplinaId: string
  nome: string
  /** acerto recente ponderado (0 a 1), null sem respostas */
  nota: number | null
  respostas90: number
  nivel: Nivel
  /** média de minutos por semana nas últimas 4 semanas */
  minutosSemana: number
}

export interface Ficha {
  geradaEm: number
  perfil: Perfil
  provas: { nome: string; data: string | null; dias: number | null }[]
  disciplinas: LinhaDisciplina[]
  assuntos: { fracos: string[]; emProgresso: string[]; dominados: string[] }
  rotina: { horasSemana: number; diasEstudados30: number; sequencia: number; cronograma: string[] }
  erros: { total90: number; tipos: { tipo: string; n: number }[]; porDisciplina: { nome: string; total: number; principal: string }[] }
  alertas: string[]
  redacao: { banca: string; quantas: number; mediaUltimas: string; criterioFraco: string | null; problemas: string[] }[]
  discursivas: { nome: string; media: number; n: number }[]
  faltasDiscursivas: string[]
  simulados: { nome: string; data: string; aproveitamento: number; questoes: number }[]
  cartoes: { ativos: number; revisoes30: number; retencao30: number | null }
}

const pct = (x: number) => `${Math.round(x * 100)}%`
export const dataBr = (aaaammdd: string) => aaaammdd.split('-').reverse().join('/')

/** Acerto recente por disciplina, com o mesmo peso por idade do mapa de domínio. */
function dominioPorDisciplina(eventos: Evento[], agora: number) {
  const acc = new Map<string, { soma: number; peso: number; n: number }>()
  for (const e of eventos) {
    if (!e.disciplinaId) continue
    const idade = (agora - e.quando) / DIA
    if (idade > JANELA_DIAS || idade < 0) continue
    const w = Math.pow(0.5, idade / MEIA_VIDA_DIAS)
    const a = acc.get(e.disciplinaId) ?? { soma: 0, peso: 0, n: 0 }
    a.soma += w * e.valor
    a.peso += w
    a.n++
    acc.set(e.disciplinaId, a)
  }
  return acc
}

export function montarFicha(d: DadosFicha, agora: number): Ficha {
  const vivo = <T extends { excluidoEm: number | null }>(xs: T[]) => xs.filter((x) => x.excluidoEm == null)
  const disciplinas = vivo(d.disciplinas).sort((a, b) => a.ordem - b.ordem)
  const assuntos = vivo(d.assuntos)
  const mapaAssuntos = new Map(assuntos.map((a) => [a.id, a]))
  const nomeDisc = (id: string | null) => (id ? disciplinas.find((x) => x.id === id)?.nome ?? '?' : 'Sem disciplina')
  const caminho = (assuntoId: string) => {
    const a = mapaAssuntos.get(assuntoId)
    return a ? `${nomeDisc(a.disciplinaId)} › ${a.nome}` : '?'
  }
  const mq = new Map(d.questoes.map((q) => [q.id, q]))
  const mc = new Map(d.cartoes.map((c) => [c.id, c]))
  const eventos = montarEventos(d.tentativas, mq, d.revisoes, mc)
  const eventosTempo = montarEventos(d.tentativas, mq, d.revisoes, mc, { incluirCartaoNovo: true })

  // provas
  const provas = vivo(d.vestibulares)
    .filter((v) => v.ativo)
    .map((v) => ({ nome: v.nome, data: v.dataProva, dias: v.dataProva ? diasAte(v.dataProva, agora) : null }))
    .sort((a, b) => (a.dias ?? 1e9) - (b.dias ?? 1e9) || a.nome.localeCompare(b.nome))

  // tempo: média das últimas 4 semanas
  const minutos = new Map<string, number>()
  let totalMs = 0
  for (let s = 0; s < 4; s++) {
    for (const t of tempoSemanaComSessoes(eventosTempo, d.sessoes, agora - s * 7 * DIA)) {
      minutos.set(t.chave, (minutos.get(t.chave) ?? 0) + t.total)
      totalMs += t.total
    }
  }

  // disciplinas
  const dom = dominioPorDisciplina(eventos, agora)
  const linhas: LinhaDisciplina[] = disciplinas.map((x) => {
    const a = dom.get(x.id)
    const nota = a && a.peso ? a.soma / a.peso : null
    return {
      disciplinaId: x.id, nome: x.nome, nota, respostas90: a?.n ?? 0,
      nivel: a ? nivelDe(nota ?? 0, a.peso) : 'sem dados',
      minutosSemana: Math.round((minutos.get(x.id) ?? 0) / 4 / 60_000),
    }
  })

  // assuntos
  const mapa = [...mapaDominio(eventos, mapaAssuntos, agora).values()]
  const porNivel = (n: Nivel) => mapa.filter((m) => m.nivel === n).sort((a, b) => a.nota - b.nota).map((m) => `${caminho(m.assuntoId)} (${pct(m.nota)})`)

  // rotina
  const dias = diasEstudados(d.revisoes, d.tentativas)
  let dias30 = 0
  for (let i = 0; i < 30; i++) if (dias.has(chaveDia(agora - i * DIA))) dias30++
  const blocos = vivo(d.blocos).sort((a, b) => a.diaSemana - b.diaSemana || a.inicio.localeCompare(b.inicio))
  const cronograma = DIAS_SEMANA.map((nome, i) => {
    const doDia = blocos.filter((b) => b.diaSemana === i)
    if (!doDia.length) return null
    return `${nome}: ${doDia.map((b) => `${b.inicio} a ${b.fim} ${b.disciplinaId ? nomeDisc(b.disciplinaId) : 'livre'} (${b.atividade})`).join('; ')}`
  }).filter((x): x is string => !!x)

  // erros
  const p = padroesDeErro(d.erros, agora - 90 * DIA)
  const al = alertas({
    eventos,
    erros: d.erros,
    disciplinasComConteudo: new Set([...vivo(d.cartoes).map((c) => c.disciplinaId), ...vivo(d.questoes).map((q) => q.disciplinaId)].filter((x): x is string => !!x)),
    nomeDisciplina: nomeDisc,
    agora,
  }).map((a) => a.texto)

  // redação
  const redacoes = vivo(d.redacoes)
  const bancas = [...new Set(redacoes.map((r) => nomeBanca(r)))].sort()
  const redacao = bancas.map((b) => {
    const rs = redacoes.filter((r) => nomeBanca(r) === b).sort((x, y) => x.data.localeCompare(y.data))
    const ult = rs.slice(-3).map((r) => notaTotal(r))
    const max = ult[ult.length - 1]?.maximo ?? 0
    const media = ult.reduce((s, t) => s + t.pontos, 0) / (ult.length || 1)
    const banca = rs[0].banca
    let fraco: string | null = null
    if (banca !== 'OUTRA' && GRADES[banca].criterios.length > 1) {
      const m = mediaPorCriterio(redacoes, banca).filter((x) => x.fracao != null).sort((a, b) => a.fracao! - b.fracao!)
      if (m[0]) fraco = `${m[0].criterio.nome} (média ${Number(m[0].media!.toFixed(1))} de ${m[0].criterio.max})`
    }
    return {
      banca: b, quantas: rs.length,
      mediaUltimas: `${Number(media.toFixed(1))} de ${max}`,
      criterioFraco: fraco,
      problemas: recorrentes(rs.map((r) => r.problemas)).filter((x) => x.vezes >= 2).slice(0, 5).map((x) => `${x.problema} (${x.vezes} de ${x.de})`),
    }
  })

  // discursivas
  const discs = vivo(d.discursivas).sort((a, b) => a.data.localeCompare(b.data))
  const discursivas = mediaDiscursivas(discs).map((x) => ({ nome: nomeDisc(x.disciplinaId), media: x.media, n: x.n }))
  const faltasDiscursivas = recorrentes(discs.map((x) => x.faltas)).filter((x) => x.vezes >= 2).slice(0, 5).map((x) => `${x.problema} (${x.vezes} de ${x.de})`)

  // simulados
  const simulados = vivo(d.simulados)
    .filter((s) => s.finalizadoEm != null)
    .sort((a, b) => b.finalizadoEm! - a.finalizadoEm!)
    .slice(0, 5)
    .map((s) => {
      const r = resultadoSimulado(s, d.questoes, d.tentativas)
      return { nome: s.nome, data: chaveDia(s.finalizadoEm!), aproveitamento: r.aproveitamento, questoes: r.total }
    })

  // cartões
  const mes = agora - 30 * DIA
  const rev30 = d.revisoes.filter((r) => r.excluidoEm == null && r.itemTipo === 'cartao' && r.revisadoEm >= mes)
  const maduras = rev30.filter((r) => r.estadoAntes !== 0)
  const cartoes = {
    ativos: vivo(d.cartoes).filter((c) => !c.suspenso).length,
    revisoes30: rev30.length,
    retencao30: maduras.length ? maduras.filter((r) => r.nota !== 1).length / maduras.length : null,
  }

  return {
    geradaEm: agora,
    perfil: d.perfil,
    provas,
    disciplinas: linhas,
    assuntos: { fracos: porNivel('fraco').slice(0, 10), emProgresso: porNivel('em progresso').slice(0, 10), dominados: porNivel('dominado').reverse().slice(0, 10) },
    rotina: { horasSemana: totalMs / 4 / 3_600_000, diasEstudados30: dias30, sequencia: sequencia(dias, agora).dias, cronograma },
    erros: {
      total90: p.total,
      tipos: p.geral.slice(0, 5),
      porDisciplina: p.porDisciplina.slice(0, 6).map((x) => ({ nome: x.disciplinaId === 'sem' ? 'Sem disciplina' : nomeDisc(x.disciplinaId), total: x.total, principal: x.tipos[0]?.tipo ?? '' })),
    },
    alertas: al,
    redacao,
    discursivas,
    faltasDiscursivas,
    simulados,
    cartoes,
  }
}

// ---------- Markdown ----------

const celula = (s: string) => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ')
const texto = (s: string) => s.trim() || '_(não preenchido)_'
const horas = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(1).replace('.', ',')} h`)
const NIVEL: Record<Nivel, string> = { 'sem dados': 'sem dados', fraco: 'fraco', 'em progresso': 'em progresso', dominado: 'dominado' }

export function fichaMarkdown(f: Ficha): string {
  const L: string[] = []
  const lista = (xs: string[], vazio: string) => (xs.length ? xs.forEach((x) => L.push(`- ${x}`)) : L.push(vazio))
  L.push('# Ficha do aluno', '')
  L.push(`Gerada pelo MedTrack 2027 em ${dataBr(chaveDia(f.geradaEm))}. Os números vêm do que registrei no app; acertos e notas são estimativas, não notas oficiais.`, '')

  L.push('## Objetivo', '', texto(f.perfil.meta), '')
  L.push('### Provas-alvo', '')
  lista(f.provas.map((p) => `${p.nome}: ${p.data ? `${dataBr(p.data)} (${p.dias! >= 0 ? `faltam ${p.dias} dias` : 'já passou'})` : 'data não preenchida'}`), '_(nenhuma prova ativa)_')
  L.push('')

  L.push('## Prioridades', '', texto(f.perfil.prioridades), '')

  L.push('## Nível por disciplina', '')
  L.push('Acerto recente (últimos 90 dias, o mais recente pesa mais), em questões e cartões.', '')
  L.push('| Disciplina | Acerto recente | Respostas (90 dias) | Nível | Tempo por semana |', '|---|---|---|---|---|')
  for (const d of f.disciplinas) {
    L.push(`| ${celula(d.nome)} | ${d.nota == null ? '-' : pct(d.nota)} | ${d.respostas90} | ${NIVEL[d.nivel]} | ${d.minutosSemana ? horas(d.minutosSemana / 60) : '-'} |`)
  }
  L.push('')

  L.push('## Assuntos', '')
  L.push('**Fracos:**', '')
  lista(f.assuntos.fracos, '_(nenhum com dados suficientes)_')
  L.push('', '**Em progresso:**', '')
  lista(f.assuntos.emProgresso, '_(nenhum com dados suficientes)_')
  L.push('', '**Dominados:**', '')
  lista(f.assuntos.dominados, '_(nenhum com dados suficientes)_')
  L.push('')

  L.push('## Rotina', '', texto(f.perfil.rotina), '')
  L.push(`- Tempo de estudo registrado: ${horas(f.rotina.horasSemana)} por semana (média das últimas 4 semanas)`)
  L.push(`- Dias com estudo nos últimos 30: ${f.rotina.diasEstudados30}`)
  L.push(`- Sequência atual: ${f.rotina.sequencia} ${f.rotina.sequencia === 1 ? 'dia' : 'dias'}`)
  L.push('', '**Cronograma da semana:**', '')
  lista(f.rotina.cronograma, '_(cronograma vazio)_')
  L.push('')

  L.push('## Dificuldades', '', texto(f.perfil.dificuldades), '')

  L.push('## Padrões de erro (últimos 90 dias)', '')
  L.push(`Erros registrados no caderno: ${f.erros.total90}.`, '')
  if (f.erros.tipos.length) {
    L.push('**Tipos mais frequentes:**', '')
    f.erros.tipos.forEach((t) => L.push(`- ${t.tipo}: ${t.n}`))
    L.push('', '**Por disciplina:**', '')
    f.erros.porDisciplina.forEach((x) => L.push(`- ${x.nome}: ${x.total} ${x.total === 1 ? 'erro' : 'erros'}, mais comum: ${x.principal}`))
    L.push('')
  }
  if (f.alertas.length) {
    L.push('**Alertas do app:**', '')
    f.alertas.forEach((a) => L.push(`- ${a}`))
    L.push('')
  }

  L.push('## Redação', '')
  if (!f.redacao.length) L.push('_(nenhuma redação registrada)_')
  for (const r of f.redacao) {
    L.push(`- **${r.banca}:** ${r.quantas} ${r.quantas === 1 ? 'redação' : 'redações'}, média das últimas ${Math.min(3, r.quantas)}: ${r.mediaUltimas}.` +
      (r.criterioFraco ? ` Critério mais fraco: ${r.criterioFraco}.` : '') +
      (r.problemas.length ? ` Problemas recorrentes: ${r.problemas.join('; ')}.` : ''))
  }
  L.push('')

  L.push('## Discursivas', '')
  if (!f.discursivas.length) L.push('_(nenhuma discursiva com nota)_')
  f.discursivas.forEach((x) => L.push(`- ${x.nome}: nota média estimada ${x.media.toFixed(1).replace('.', ',')} de 10 (${x.n})`))
  if (f.faltasDiscursivas.length) L.push(`- O que mais falta: ${f.faltasDiscursivas.join('; ')}`)
  L.push('')

  L.push('## Simulados recentes', '')
  if (!f.simulados.length) L.push('_(nenhum simulado finalizado)_')
  f.simulados.forEach((s) => L.push(`- ${s.nome} (${dataBr(s.data)}): aproveitamento estimado ${pct(s.aproveitamento)} em ${s.questoes} questões`))
  L.push('')

  L.push('## Flashcards', '')
  L.push(`- Cartões ativos: ${f.cartoes.ativos}`)
  L.push(`- Revisões nos últimos 30 dias: ${f.cartoes.revisoes30}`)
  if (f.cartoes.retencao30 != null) L.push(`- Lembrei (cartões já vistos antes): ${pct(f.cartoes.retencao30)}`)
  L.push('')

  L.push('## Observações', '', texto(f.perfil.observacoes), '')
  return L.join('\n')
}

// ---------- pacote para colar numa conversa com IA ----------

export function erroEmTexto(e: Erro, caminho: string, questao?: Questao): string {
  const L: string[] = []
  L.push(`### ${caminho || 'Sem disciplina'} (${e.tipoErro})`)
  L.push(`- Origem: ${rotuloOrigem(e.origem)}`)
  L.push(`- Data: ${dataBr(chaveDia(e.criadoEm))}`)
  if (questao) {
    L.push('', 'Questão:', '', questao.enunciado.trim())
    if (questao.imagens.length) L.push('', `_(a questão tem ${questao.imagens.length} ${questao.imagens.length === 1 ? 'imagem' : 'imagens'}, que não vão no texto)_`)
    if (questao.alternativas.length) L.push('', ...questao.alternativas.map((a) => `${a.letra}) ${a.texto}`))
    if (questao.gabarito) L.push('', `Gabarito: ${questao.gabarito}`)
  }
  if (e.raciocinioIncorreto.trim()) L.push('', `Meu raciocínio: ${e.raciocinioIncorreto.trim()}`)
  if (e.raciocinioCorreto.trim()) L.push('', `Raciocínio correto: ${e.raciocinioCorreto.trim()}`)
  if (e.estrategia.trim()) L.push('', `Estratégia para não repetir: ${e.estrategia.trim()}`)
  return L.join('\n')
}

export function pacoteParaIA(f: Ficha, erros: Erro[], questoes: Questao[], caminho: (e: Erro) => string, n = 10): string {
  const mq = new Map(questoes.map((q) => [q.id, q]))
  const recentes = erros.filter((e) => e.excluidoEm == null).sort((a, b) => b.criadoEm - a.criadoEm).slice(0, n)
  const L: string[] = []
  L.push('Estou me preparando para os vestibulares de Medicina de 2027. Abaixo estão a minha ficha de estudos e os meus erros mais recentes, exportados do meu app de estudos (MedTrack 2027).', '')
  L.push(fichaMarkdown(f), '')
  L.push(`## Erros recentes (${recentes.length})`, '')
  if (!recentes.length) L.push('_(nenhum erro registrado)_')
  for (const e of recentes) L.push(erroEmTexto(e, caminho(e), e.questaoId ? mq.get(e.questaoId) : undefined), '')
  return L.join('\n')
}

