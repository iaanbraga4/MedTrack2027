// Formato texto do Anki usado pelo Ian:
//   pergunta numa linha
//   resposta nas linhas seguintes (uma informação por linha)
//   uma linha em branco entre cartões

export interface FrenteVerso {
  frente: string
  verso: string
}

export interface LeituraAnki {
  cartoes: FrenteVerso[]
  /** blocos sem resposta, que não viraram cartão */
  ignorados: string[]
}

export function lerTextoAnki(texto: string): LeituraAnki {
  const linhas = texto.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '').split('\n')
  const blocos: string[][] = []
  let atual: string[] = []
  for (const linha of linhas) {
    if (linha.trim() === '') {
      if (atual.length) blocos.push(atual)
      atual = []
    } else {
      atual.push(linha.trimEnd())
    }
  }
  if (atual.length) blocos.push(atual)

  const cartoes: FrenteVerso[] = []
  const ignorados: string[] = []
  for (const b of blocos) {
    const [frente, ...resto] = b
    if (resto.length === 0) ignorados.push(frente.trim())
    else cartoes.push({ frente: frente.trim(), verso: resto.map((l) => l.trim()).join('\n') })
  }
  return { cartoes, ignorados }
}

export function escreverTextoAnki(cartoes: FrenteVerso[]): string {
  return cartoes
    .map((c) => {
      const frente = c.frente.replace(/\s*\n\s*/g, ' ').trim()
      const verso = c.verso.split('\n').map((l) => l.trim()).filter((l) => l !== '').join('\n')
      return `${frente}\n${verso}`
    })
    .join('\n\n') + '\n'
}

function campoCsv(v: string) {
  return `"${v.replace(/"/g, '""')}"`
}

function paraHtml(v: string) {
  return v
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .split('\n').join('<br>')
}

/** CSV que o Anki importa direto (Arquivo > Importar), com etiquetas na 3ª coluna. */
export function escreverCsvAnki(cartoes: (FrenteVerso & { tags: string[] })[]): string {
  const cabecalho = ['#separator:comma', '#html:true', '#tags column:3']
  const linhas = cartoes.map((c) =>
    [campoCsv(paraHtml(c.frente)), campoCsv(paraHtml(c.verso)), campoCsv(c.tags.map((t) => t.replace(/\s+/g, '_')).join(' '))].join(','),
  )
  return [...cabecalho, ...linhas].join('\n') + '\n'
}
