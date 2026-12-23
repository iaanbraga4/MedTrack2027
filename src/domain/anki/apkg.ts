// Exportação .apkg: um zip com o banco interno do Anki (collection.anki2, formato SQLite
// "esquema 11", o que o Anki importa desde a 2.1) e o arquivo de mídia vazio.
// Os cartões entram como novos, num baralho "MedTrack 2027" com um subbaralho por disciplina.
// O identificador de cada nota vem do id do cartão: exportar de novo e importar no Anki
// atualiza as notas em vez de duplicar.
import type { SqlJsStatic } from 'sql.js'
import { zipSync, strToU8 } from 'fflate'

export interface CartaoApkg {
  id: string
  frente: string
  verso: string
  baralho: string
  tags: string[]
}

const BARALHO_RAIZ = 'MedTrack 2027'
const ID_MODELO = 1735000000001 // fixo: o mesmo tipo de nota a cada exportação

/** Markdown simples + LaTeX ($…$, $$…$$) do app → HTML que o Anki mostra (MathJax com \( \) e \[ \]). */
export function paraHtmlAnki(md: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  // separa as fórmulas antes de mexer no resto
  const formulas: string[] = []
  let s = md.replace(/\$\$([\s\S]+?)\$\$/g, (_, f) => `\u0000${formulas.push(`\\[${esc(f)}\\]`) - 1}\u0000`)
  s = s.replace(/\$([^$\n]+?)\$/g, (_, f) => `\u0000${formulas.push(`\\(${esc(f)}\\)`) - 1}\u0000`)
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+?)\*/g, '$1<i>$2</i>')
    .replace(/`([^`\n]+?)`/g, '<code>$1</code>')
    .replace(/^[-*] (.*)$/gm, '• $1')
    .replace(/\n/g, '<br>')
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => formulas[Number(i)])
}

/** Texto sem HTML, como o Anki usa no campo de ordenação e na soma de verificação. */
function semHtml(html: string) {
  return html.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

async function sha1Hex(s: string) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Nome válido de baralho: sem "::" vindo do nome da disciplina e sem aspas. */
const nomeBaralho = (s: string) => s.replace(/::/g, ':').replace(/"/g, '').trim() || 'Geral'

const ESQUEMA = `
CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, type integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, ease integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn);
CREATE INDEX ix_cards_usn on cards (usn);
CREATE INDEX ix_revlog_usn on revlog (usn);
CREATE INDEX ix_cards_nid on cards (nid);
CREATE INDEX ix_cards_sched on cards (did, queue, due);
CREATE INDEX ix_revlog_cid on revlog (cid);
CREATE INDEX ix_notes_csum on notes (csum);
`

function baralho(id: number, nome: string, mod: number) {
  return {
    id, name: nome, mod, usn: -1, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0],
    collapsed: false, browserCollapsed: false, desc: '', dyn: 0, conf: 1, extendNew: 0, extendRev: 0,
  }
}

const CONF_BARALHO = {
  1: {
    id: 1, name: 'Default', mod: 0, usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, dyn: false,
    new: { bury: false, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 0], order: 1, perDay: 20 },
    lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0 },
    rev: { bury: false, ease4: 1.3, ivlFct: 1, maxIvl: 36500, perDay: 200, hardFactor: 1.2 },
  },
}

export async function gerarApkg(SQL: SqlJsStatic, cartoes: CartaoApkg[], agora = Date.now()): Promise<Uint8Array> {
  const seg = Math.floor(agora / 1000)
  const db = new SQL.Database()
  try {
    db.run(ESQUEMA)

    // baralhos: raiz + um por disciplina (ids estáveis pelo nome)
    const idsBaralho = new Map<string, number>()
    const decks: Record<string, unknown> = { 1: baralho(1, 'Default', seg) }
    const idRaiz = 1735000000100
    decks[idRaiz] = baralho(idRaiz, BARALHO_RAIZ, seg)
    let proximo = idRaiz + 1
    for (const c of cartoes) {
      const nome = `${BARALHO_RAIZ}::${nomeBaralho(c.baralho)}`
      if (!idsBaralho.has(nome)) {
        idsBaralho.set(nome, proximo)
        decks[proximo] = baralho(proximo, nome, seg)
        proximo++
      }
    }

    const modelo = {
      id: ID_MODELO, name: 'MedTrack 2027 (Básico)', type: 0, mod: seg, usn: -1, sortf: 0, did: idRaiz,
      tmpls: [{ name: 'Cartão 1', ord: 0, qfmt: '{{Frente}}', afmt: '{{FrontSide}}<hr id="answer">{{Verso}}', did: null, bqfmt: '', bafmt: '' }],
      flds: [
        { name: 'Frente', ord: 0, sticky: false, rtl: false, font: 'Arial', size: 20, media: [] },
        { name: 'Verso', ord: 1, sticky: false, rtl: false, font: 'Arial', size: 20, media: [] },
      ],
      css: '.card { font-family: arial; font-size: 20px; text-align: left; color: black; background-color: white; }',
      latexPre: '\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n',
      latexPost: '\\end{document}', latexsvg: false, req: [[0, 'any', [0]]], tags: [], vers: [],
    }
    const conf = {
      activeDecks: [1], curDeck: 1, newSpread: 0, collapseTime: 1200, timeLim: 0, estTimes: true, dueCounts: true,
      curModel: String(ID_MODELO), nextPos: cartoes.length + 1, sortType: 'noteFld', sortBackwards: false, addToCur: true,
    }
    db.run('INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, ?)', [
      seg, agora, agora, JSON.stringify(conf), JSON.stringify({ [ID_MODELO]: modelo }), JSON.stringify(decks), JSON.stringify(CONF_BARALHO), '{}',
    ])

    const nota = db.prepare('INSERT INTO notes VALUES (?, ?, ?, ?, -1, ?, ?, ?, ?, 0, \'\')')
    const cartao = db.prepare('INSERT INTO cards VALUES (?, ?, ?, 0, ?, -1, 0, 0, ?, 0, 0, 0, 0, 0, 0, 0, 0, \'\')')
    let i = 0
    for (const c of cartoes) {
      const frente = paraHtmlAnki(c.frente)
      const verso = paraHtmlAnki(c.verso)
      const sfld = semHtml(frente)
      const csum = parseInt((await sha1Hex(sfld)).slice(0, 8), 16)
      const tags = c.tags.map((t) => t.trim().replace(/\s+/g, '_')).filter(Boolean)
      const id = agora + i // ids únicos em milissegundos, como o Anki faz
      nota.run([id, `mt-${c.id}`, ID_MODELO, seg, tags.length ? ` ${tags.join(' ')} ` : '', `${frente}\u001f${verso}`, sfld, csum])
      cartao.run([id, id, idsBaralho.get(`${BARALHO_RAIZ}::${nomeBaralho(c.baralho)}`)!, seg, i + 1])
      i++
    }
    nota.free()
    cartao.free()

    const banco = db.export()
    return zipSync({ 'collection.anki2': banco, media: strToU8('{}') })
  } finally {
    db.close()
  }
}
