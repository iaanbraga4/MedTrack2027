import { describe, expect, it } from 'vitest'
import type { Erro, Questao } from '../db/types'
import { mensagemErroIA, pedidoExplicarErro, pedidoExplicarQuestao, pedidoGerarQuestoes, questoesDaIA, esquemaQuestoesIA } from './ia'
import { validarQuestao } from './questoes'

const base = { criadoEm: Date.parse('2027-03-10T12:00:00-03:00'), atualizadoEm: 0, excluidoEm: null }
const erro: Erro = {
  ...base, id: 'e1', disciplinaId: 'qui', assuntoId: 'esteq', origem: { tipo: 'oficial', banca: 'VUNESP', instituicao: 'UNESP', ano: '2023', referencia: '' },
  questaoId: 'q1', tipoErro: 'cálculo', raciocinioIncorreto: 'Esqueci de balancear', raciocinioCorreto: '', estrategia: '', cartaoIds: [],
}
const questao: Questao = {
  ...base, id: 'q1', enunciado: 'Quantos mols de $O_2$?', imagens: ['data:image/jpeg;base64,AAAA'], tipo: 'objetiva',
  alternativas: [{ letra: 'A', texto: '1' }, { letra: 'B', texto: '2' }], gabarito: 'B', respostaEsperada: '', resolucao: '',
  origem: erro.origem, disciplinaId: 'qui', assuntoId: 'esteq', dificuldade: 2, tags: [],
}

describe('pedidos para a IA', () => {
  it('explicar um erro leva o erro, a questão e as imagens', () => {
    const p = pedidoExplicarErro(erro, 'Química › Estequiometria', questao)
    expect(p.texto).toContain('Química › Estequiometria (cálculo)')
    expect(p.texto).toContain('Quantos mols de $O_2$?')
    expect(p.texto).toContain('Meu raciocínio: Esqueci de balancear')
    expect(p.imagens).toEqual(questao.imagens)
  })

  it('explicar uma questão marca AUTORAL e inclui a minha resposta', () => {
    const p = pedidoExplicarQuestao({ ...questao, origem: { ...questao.origem, tipo: 'autoral' } }, 'Química', 'A')
    expect(p.texto).toContain('AUTORAL (não é questão oficial)')
    expect(p.texto).toContain('Gabarito: B')
    expect(p.texto).toContain('Minha resposta: A')
  })

  it('gerar questões pede o estilo da banca do erro', () => {
    expect(pedidoGerarQuestoes(erro, 'Química', questao, 3).texto).toMatch(/Crie 3 questões objetivas NOVAS e AUTORAIS .* no estilo de VUNESP \/ UNESP/)
  })
})

describe('questões geradas', () => {
  it('viram questões AUTORAL válidas e as quebradas são descartadas', () => {
    const r = esquemaQuestoesIA.parse({
      questoes: [
        { enunciado: 'Boa', alternativas: [{ letra: 'B', texto: 'b' }, { letra: 'A', texto: 'a' }, { letra: 'C', texto: 'c' }], gabarito: 'C', resolucao: 'Porque sim', dificuldade: 'difícil' },
        { enunciado: 'Gabarito inexistente', alternativas: [{ letra: 'A', texto: 'a' }, { letra: 'B', texto: 'b' }], gabarito: 'E', resolucao: '', dificuldade: 'média' },
        { enunciado: '', alternativas: [{ letra: 'A', texto: 'a' }, { letra: 'B', texto: 'b' }], gabarito: 'A', resolucao: '', dificuldade: 'fácil' },
      ],
    })
    const qs = questoesDaIA(r, erro, Date.parse('2027-03-17T12:00:00-03:00'))
    expect(qs).toHaveLength(1)
    const q = qs[0]
    expect(q.origem).toEqual({ tipo: 'autoral', banca: '', instituicao: '', ano: '2027', referencia: 'Gerada com IA (Claude) a partir do erro de 10/03/2027' })
    expect(q.alternativas.map((a) => a.letra)).toEqual(['A', 'B', 'C'])
    expect(q.gabarito).toBe('C')
    expect(q.dificuldade).toBe(3)
    expect(q.tags).toEqual(['IA'])
    expect([q.disciplinaId, q.assuntoId]).toEqual(['qui', 'esteq'])
    expect(validarQuestao(q)).toBeNull()
  })

  it('mensagens de erro em português', () => {
    expect(mensagemErroIA(401)).toMatch(/chave foi recusada/)
    expect(mensagemErroIA(undefined, 'conexao')).toMatch(/internet/)
  })
})
