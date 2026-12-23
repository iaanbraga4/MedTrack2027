import { describe, expect, it } from 'vitest'
import { escreverCsvAnki, escreverTextoAnki, lerTextoAnki } from './anki'

const exemplo = `Qual organela produz ATP
Mitocôndria
Respiração celular aeróbica

Função do ribossomo
Síntese de proteínas
`

describe('formato texto do Anki', () => {
  it('lê pergunta na primeira linha e resposta nas seguintes', () => {
    const r = lerTextoAnki(exemplo)
    expect(r.cartoes).toEqual([
      { frente: 'Qual organela produz ATP', verso: 'Mitocôndria\nRespiração celular aeróbica' },
      { frente: 'Função do ribossomo', verso: 'Síntese de proteínas' },
    ])
    expect(r.ignorados).toEqual([])
  })

  it('aceita quebras de linha do Windows e várias linhas em branco', () => {
    const r = lerTextoAnki('A\r\nB\r\n\r\n\r\n\r\nC\r\nD')
    expect(r.cartoes).toEqual([{ frente: 'A', verso: 'B' }, { frente: 'C', verso: 'D' }])
  })

  it('separa blocos sem resposta', () => {
    const r = lerTextoAnki('Pergunta sozinha\n\nA\nB')
    expect(r.cartoes).toHaveLength(1)
    expect(r.ignorados).toEqual(['Pergunta sozinha'])
  })

  it('exportar e importar de novo não perde nada', () => {
    const r = lerTextoAnki(exemplo)
    expect(lerTextoAnki(escreverTextoAnki(r.cartoes)).cartoes).toEqual(r.cartoes)
  })

  it('LaTeX passa intacto', () => {
    const r = lerTextoAnki('Fórmula de Bhaskara\n$x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$')
    expect(r.cartoes[0].verso).toBe('$x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$')
  })

  it('gera CSV com cabeçalho do Anki, HTML e etiquetas', () => {
    const csv = escreverCsvAnki([{ frente: 'A "x"', verso: 'B\nC <D>', tags: ['Biologia::Citologia'] }])
    expect(csv).toBe('#separator:comma\n#html:true\n#tags column:3\n"A ""x""","B<br>C &lt;D&gt;","Biologia::Citologia"\n')
  })
})
