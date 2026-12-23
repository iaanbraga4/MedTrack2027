import { beforeEach, describe, expect, it } from 'vitest'
import { MedTrackDB, VERSAO_ESQUEMA } from '../db/db'
import type { Questao, Tentativa } from '../db/types'
import { salvarAjuste } from './ajustes'
import { montarBackup, validarBackup } from './backup/backup'
import {
  aleatorio, corrigirObjetiva, criarQuestao, erroDaQuestao, escolherQuestoes, filtrarQuestoes, formatarTempo,
  historicoPorQuestao, limparQuestao, questaoVazia, registrarTentativa, relabelar, validarQuestao, type DadosQuestao,
} from './questoes'
import { criarSimulado, finalizarSimulado, resultadoSimulado, salvarResposta, tempoRestanteMs } from './simulados'

let n = 0
let db: MedTrackDB
beforeEach(async () => {
  n++
  db = new MedTrackDB(`teste-q-${n}`)
  await db.open()
})

async function disciplina(nome: string) {
  return (await db.disciplinas.toArray()).find((d) => d.nome === nome)!.id
}

function objetiva(disc: string, extra: Partial<DadosQuestao> = {}): DadosQuestao {
  const q = questaoVazia()
  return {
    ...q,
    enunciado: 'Qual é a organela da respiração celular?',
    alternativas: [{ letra: 'A', texto: 'Ribossomo' }, { letra: 'B', texto: 'Mitocôndria' }, { letra: 'C', texto: 'Lisossomo' }, { letra: 'D', texto: '' }, { letra: 'E', texto: '' }],
    gabarito: 'B',
    resolucao: 'A mitocôndria faz a respiração aeróbica.',
    origem: { tipo: 'oficial', banca: 'FUVEST', instituicao: 'USP', ano: '2024', referencia: '1ª fase Q10' },
    disciplinaId: disc,
    ...extra,
  }
}

describe('cadastro de questões', () => {
  it('exige enunciado, origem, disciplina, alternativas e gabarito', () => {
    const q = questaoVazia()
    expect(validarQuestao(q)).toMatch(/enunciado/)
    expect(validarQuestao({ ...q, enunciado: 'x' })).toMatch(/origem/)
    const comOrigem = { ...q, enunciado: 'x', origem: { ...q.origem, banca: 'ENEM' } }
    expect(validarQuestao(comOrigem)).toMatch(/disciplina/)
    expect(validarQuestao({ ...comOrigem, disciplinaId: 'd' })).toMatch(/duas alternativas/)
    const alts = [{ letra: 'A', texto: 'a' }, { letra: 'B', texto: 'b' }]
    expect(validarQuestao({ ...comOrigem, disciplinaId: 'd', alternativas: alts })).toMatch(/gabarito/)
    expect(validarQuestao({ ...comOrigem, disciplinaId: 'd', alternativas: alts, gabarito: 'B' })).toBeNull()
    expect(validarQuestao({ ...comOrigem, disciplinaId: 'd', tipo: 'discursiva' })).toBeNull()
  })

  it('aceita só imagem no enunciado', () => {
    const q = { ...questaoVazia('discursiva'), imagens: ['data:image/png;base64,xx'], origem: { ...questaoVazia().origem, banca: 'UERJ' }, disciplinaId: 'd' }
    expect(validarQuestao(q)).toBeNull()
  })

  it('tira alternativas vazias e reordena as letras mantendo o gabarito', () => {
    const r = relabelar([{ letra: 'A', texto: 'x' }, { letra: 'C', texto: 'y' }], 'C')
    expect(r).toEqual({ alternativas: [{ letra: 'A', texto: 'x' }, { letra: 'B', texto: 'y' }], gabarito: 'B' })
    const limpa = limparQuestao({ ...objetiva('d'), alternativas: [{ letra: 'A', texto: '' }, { letra: 'B', texto: ' Mitocôndria ' }, { letra: 'C', texto: 'Núcleo' }], gabarito: 'B' })
    expect(limpa.alternativas).toEqual([{ letra: 'A', texto: 'Mitocôndria' }, { letra: 'B', texto: 'Núcleo' }])
    expect(limpa.gabarito).toBe('A')
  })
})

describe('resolução', () => {
  it('corrige a objetiva e trata em branco como errada', async () => {
    const q = await criarQuestao(db, objetiva(await disciplina('Biologia')))
    expect(corrigirObjetiva(q, 'B')).toBe('certa')
    expect(corrigirObjetiva(q, 'A')).toBe('errada')
    expect(corrigirObjetiva(q, '')).toBe('errada')
  })

  it('errar cria registro pré-preenchido no caderno de erros', async () => {
    const q = await criarQuestao(db, objetiva(await disciplina('Biologia')))
    const r = await registrarTentativa(db, { questao: q, resposta: 'A', resultado: 'errada', tempoMs: 42_000, confianca: 3 })
    expect(r.erro).not.toBeNull()
    expect(r.tentativa.erroId).toBe(r.erro!.id)
    expect(r.erro!.questaoId).toBe(q.id)
    expect(r.erro!.origem.banca).toBe('FUVEST')
    expect(r.erro!.raciocinioIncorreto).toBe('Marquei A) Ribossomo')
    expect(r.erro!.raciocinioCorreto).toContain('Gabarito: B) Mitocôndria')
    expect(r.erro!.raciocinioCorreto).toContain('respiração aeróbica')
    expect(await db.agenda.get(`erro:${r.erro!.id}`)).toBeTruthy()
  })

  it('acertar não cria erro; com o ajuste desligado, errar também não', async () => {
    const q = await criarQuestao(db, objetiva(await disciplina('Biologia')))
    expect((await registrarTentativa(db, { questao: q, resposta: 'B', resultado: 'certa', tempoMs: 1, confianca: 2 })).erro).toBeNull()
    await salvarAjuste(db, 'erroAutomatico', false)
    expect((await registrarTentativa(db, { questao: q, resposta: 'A', resultado: 'errada', tempoMs: 1, confianca: 2 })).erro).toBeNull()
    expect(await db.erros.count()).toBe(0)
  })

  it('discursiva parcial também vai para o caderno', () => {
    const q = { ...objetiva('d'), id: 'q1', tipo: 'discursiva', respostaEsperada: 'Citar ATP e NADH' } as Questao
    const e = erroDaQuestao(q, 'Falei só de ATP', 'parcial')
    expect(e.raciocinioIncorreto).toBe('Resposta incompleta: Falei só de ATP')
    expect(e.raciocinioCorreto).toContain('Citar ATP e NADH')
  })
})

describe('filtros e escolha de questões', () => {
  const base = { id: '', criadoEm: 0, atualizadoEm: 0, excluidoEm: null }
  const mk = (id: string, extra: Partial<Questao> = {}): Questao => ({ ...base, ...questaoVazia(), ...objetiva('bio'), id, ...extra }) as Questao
  const t = (questaoId: string, resultado: Tentativa['resultado'], quando: number): Tentativa => ({
    ...base, id: questaoId + quando, questaoId, simuladoId: null, resposta: 'A', resultado, tempoMs: 0, confianca: null, respondidaEm: quando, erroId: null,
  })

  it('filtra por banca sem ligar para acento e maiúsculas, dificuldade e situação', () => {
    const qs = [mk('1'), mk('2', { origem: { tipo: 'oficial', banca: 'VUNESP', instituicao: 'UNESP', ano: '', referencia: '' }, dificuldade: 3 }), mk('3', { dificuldade: 1 })]
    const hist = historicoPorQuestao([t('1', 'errada', 1), t('1', 'certa', 2), t('3', 'errada', 5)])
    expect(filtrarQuestoes(qs, { banca: 'vunesp' }, [], hist).map((q) => q.id)).toEqual(['2'])
    expect(filtrarQuestoes(qs, { dificuldade: 1 }, [], hist).map((q) => q.id)).toEqual(['3'])
    expect(filtrarQuestoes(qs, { situacao: 'ineditas' }, [], hist).map((q) => q.id)).toEqual(['2'])
    expect(filtrarQuestoes(qs, { situacao: 'erradas' }, [], hist).map((q) => q.id)).toEqual(['3'])
    expect(filtrarQuestoes(qs, { busca: 'ORGANELA' }, [], hist)).toHaveLength(3)
  })

  it('prioriza inéditas, depois erradas, depois as já acertadas', () => {
    const qs = ['a', 'b', 'c', 'd', 'e'].map((id) => mk(id))
    const hist = historicoPorQuestao([t('a', 'certa', 1), t('b', 'errada', 1), t('c', 'certa', 1)])
    const escolha = escolherQuestoes(qs, 4, hist, aleatorio(7)).map((q) => q.id)
    expect(new Set(escolha.slice(0, 2))).toEqual(new Set(['d', 'e']))
    expect(escolha[2]).toBe('b')
    expect(['a', 'c']).toContain(escolha[3])
    expect(escolherQuestoes(qs, 99, hist)).toHaveLength(5)
  })

  it('formata o cronômetro', () => {
    expect(formatarTempo(0)).toBe('0:00')
    expect(formatarTempo(65_000)).toBe('1:05')
    expect(formatarTempo(3_725_000)).toBe('1:02:05')
  })
})

describe('simulado', () => {
  it('guarda respostas, entrega, corrige e calcula o desempenho', async () => {
    const bio = await disciplina('Biologia')
    const qui = await disciplina('Química')
    const q1 = await criarQuestao(db, objetiva(bio))
    const q2 = await criarQuestao(db, objetiva(qui, { gabarito: 'A' }))
    const q3 = await criarQuestao(db, { ...objetiva(qui), tipo: 'discursiva', respostaEsperada: 'pH 7' })
    const t0 = Date.parse('2027-05-01T14:00:00-03:00')
    const s = await criarSimulado(db, 'Treino FUVEST', [q1, q2, q3], 30, t0)
    expect(tempoRestanteMs(s, t0 + 10 * 60_000)).toBe(20 * 60_000)

    await salvarResposta(db, s.id, q1.id, { resposta: 'B', confianca: 3, tempoMs: 60_000 }, 1)
    await salvarResposta(db, s.id, q2.id, { resposta: 'C', confianca: 1, tempoMs: 120_000 }, 2)
    await salvarResposta(db, s.id, q3.id, { resposta: 'É neutro', confianca: 2, tempoMs: 180_000 })
    expect((await db.simulados.get(s.id))!.atual).toBe(2)

    await finalizarSimulado(db, s.id, { [q3.id]: 'parcial' }, t0 + 20 * 60_000)
    await finalizarSimulado(db, s.id) // segunda entrega não duplica nada
    const fim = (await db.simulados.get(s.id))!
    expect(fim.finalizadoEm).toBe(t0 + 20 * 60_000)
    const tentativas = await db.tentativas.toArray()
    expect(tentativas).toHaveLength(3)
    expect(await db.erros.count()).toBe(2) // q2 errada e q3 parcial

    const r = resultadoSimulado(fim, [q1, q2, q3], tentativas)
    expect(r).toMatchObject({ total: 3, certas: 1, parciais: 1, erradas: 1, emBranco: 0, tempoTotalMs: 360_000, tempoMedioMs: 120_000, tempoDisponivelPorQuestaoMs: 600_000 })
    expect(r.aproveitamento).toBeCloseTo(0.5)
    expect(r.porDisciplina.find((l) => l.chave === qui)).toEqual({ chave: qui, total: 2, certas: 0, parciais: 1 })
  })

  it('questão sem resposta no simulado conta como em branco e errada', async () => {
    const q1 = await criarQuestao(db, objetiva(await disciplina('Biologia')))
    const s = await criarSimulado(db, '', [q1], null)
    expect(tempoRestanteMs(s, Date.now())).toBeNull()
    await finalizarSimulado(db, s.id)
    const r = resultadoSimulado((await db.simulados.get(s.id))!, [q1], await db.tentativas.toArray())
    expect(r).toMatchObject({ total: 1, erradas: 1, emBranco: 1, tempoDisponivelPorQuestaoMs: null })
  })
})

describe('backup com questões', () => {
  it('backup antigo (esquema 1, sem questões) ainda é aceito', async () => {
    const b = await montarBackup(db)
    const antigo = { ...b, versaoEsquema: 1, tabelas: { ...b.tabelas } } as Record<string, unknown> & { tabelas: Record<string, unknown> }
    delete antigo.tabelas.questoes
    delete antigo.tabelas.tentativas
    delete antigo.tabelas.simulados
    delete antigo.tabelas.blocos
    delete antigo.tabelas.sessoes
    delete antigo.tabelas.revisoesAssunto
    const v = validarBackup(JSON.stringify(antigo))
    expect(v.ok).toBe(true)
    if (v.ok) {
      expect(v.dados.tabelas.questoes).toEqual([])
      expect(v.dados.versaoEsquema).toBe(VERSAO_ESQUEMA)
      expect(v.dados.tabelas.blocos).toEqual([])
    }
  })

  it('o backup leva questões, tentativas e simulados', async () => {
    const q = await criarQuestao(db, objetiva(await disciplina('Biologia'), { imagens: ['data:image/png;base64,AAA'] }))
    await registrarTentativa(db, { questao: q, resposta: 'B', resultado: 'certa', tempoMs: 5, confianca: 3 })
    await criarSimulado(db, 'S', [q], 10)
    const b = await montarBackup(db)
    expect(b.tabelas.questoes).toHaveLength(1)
    expect((b.tabelas.questoes[0] as unknown as Questao).imagens[0]).toContain('base64')
    expect(b.tabelas.tentativas).toHaveLength(1)
    expect(b.tabelas.simulados).toHaveLength(1)
  })
})
