import { describe, expect, it } from 'vitest'
import initSqlJs from 'sql.js'
import { unzipSync, strFromU8 } from 'fflate'
import { gerarApkg, paraHtmlAnki } from './apkg'

describe('exportação .apkg', () => {
  it('converte Markdown e LaTeX para o HTML do Anki', () => {
    expect(paraHtmlAnki('**Lei** de $F = ma$\nlinha 2 <x>')).toBe('<b>Lei</b> de \\(F = ma\\)<br>linha 2 &lt;x&gt;')
    expect(paraHtmlAnki('$$\\frac{a}{b}$$')).toBe('\\[\\frac{a}{b}\\]')
    expect(paraHtmlAnki('- item\n- *outro*')).toBe('• item<br>• <i>outro</i>')
  })

  it('gera o zip com o banco do Anki, um baralho por disciplina e cartões novos', async () => {
    const SQL = await initSqlJs()
    const zip = await gerarApkg(SQL, [
      { id: 'a', frente: 'Organela da respiração?', verso: 'Mitocôndria', baralho: 'Biologia', tags: ['citologia', 'FUVEST 2024'] },
      { id: 'b', frente: 'pH neutro a 25 °C', verso: '7', baralho: 'Química', tags: [] },
      { id: 'c', frente: 'Ribossomo faz?', verso: 'Síntese de proteínas', baralho: 'Biologia', tags: [] },
    ], 1_800_000_000_000)
    const arquivos = unzipSync(zip)
    expect(Object.keys(arquivos).sort()).toEqual(['collection.anki2', 'media'])
    expect(strFromU8(arquivos.media)).toBe('{}')
    const db = new SQL.Database(arquivos['collection.anki2'])
    const notas = db.exec('SELECT guid, tags, flds, sfld FROM notes ORDER BY id')[0].values
    expect(notas).toHaveLength(3)
    expect(notas[0]).toEqual(['mt-a', ' citologia FUVEST_2024 ', 'Organela da respiração?\u001fMitocôndria', 'Organela da respiração?'])
    const cartoes = db.exec('SELECT did, type, queue, due FROM cards ORDER BY id')[0].values
    expect(cartoes.map((c) => [c[1], c[2], c[3]])).toEqual([[0, 0, 1], [0, 0, 2], [0, 0, 3]])
    expect(cartoes[0][0]).toBe(cartoes[2][0]) // mesma disciplina, mesmo baralho
    const decks = JSON.parse(db.exec('SELECT decks FROM col')[0].values[0][0] as string)
    const nomes = Object.values(decks).map((d) => (d as { name: string }).name).sort()
    expect(nomes).toEqual(['Default', 'MedTrack 2027', 'MedTrack 2027::Biologia', 'MedTrack 2027::Química'])
    db.close()
  })
})
