// @vitest-environment jsdom
// Teste de fumaça das telas: percorre o fluxo diário como o Ian faria.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { db } from '../db/db'

beforeAll(async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  window.scrollTo = () => {}
  await db.open()
})
afterAll(() => vi.restoreAllMocks())
afterEach(() => cleanup())

async function irPara(user: ReturnType<typeof userEvent.setup>, rotulo: string) {
  const nav = screen.getByRole('navigation')
  await user.click(within(nav).getByText(rotulo))
}

describe('fluxo diário', () => {
  it('cria cartão, revisa, registra erro, importa do Anki e vê ajustes', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/'
    render(<App />)

    // Hoje, sem nada ainda
    expect(await screen.findByText(/Crie seus primeiros cartões/)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Ian/)

    // Novo cartão
    await user.click(screen.getByText('+ Cartão'))
    await user.type(await screen.findByLabelText(/Pergunta/), 'Qual organela produz ATP')
    await user.type(screen.getByLabelText(/Resposta/), 'Mitocôndria')
    await waitFor(() => expect(screen.getAllByRole('option', { name: 'Biologia' }).length).toBeGreaterThan(0))
    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Biologia')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('1 cartão(ões)')).toBeTruthy()
    expect(screen.getByText('Qual organela produz ATP')).toBeTruthy()
    expect(await screen.findByText('novo')).toBeTruthy()

    // Revisão a partir da tela Hoje
    await irPara(user, 'Hoje')
    await user.click(await screen.findByText('Começar revisão (1)'))
    expect(await screen.findByText('Qual organela produz ATP')).toBeTruthy()
    expect(screen.queryByText('Mitocôndria')).toBeNull()
    await user.click(screen.getByText('Mostrar resposta'))
    expect(screen.getByText('Mitocôndria')).toBeTruthy()
    await user.click(screen.getByText('Fácil'))
    expect(await screen.findByText('Revisão concluída')).toBeTruthy()
    expect(screen.getByText(/Você fez 1 revisão/)).toBeTruthy()

    // Caderno de erros: origem obrigatória
    await irPara(user, 'Erros')
    await user.click(await screen.findByText('+ Registrar'))
    await waitFor(() => expect(screen.getAllByRole('option', { name: 'Química' }).length).toBeGreaterThan(0))
    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Química')
    await user.type(screen.getByLabelText('Raciocínio correto'), 'pH igual a menos log de H+')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText(/Informe a origem/)).toBeTruthy()
    await user.type(screen.getByLabelText('Banca'), 'FUVEST')
    await user.type(screen.getByLabelText('Ano'), '2025')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('FUVEST · 2025')).toBeTruthy()

    // Gerar flashcard a partir do erro
    await user.click(screen.getByText('FUVEST · 2025'))
    await user.click(await screen.findByText('Salvar e gerar flashcard'))
    expect(await screen.findByText('Editar cartão')).toBeTruthy()
    await waitFor(() => expect((screen.getByLabelText(/Resposta/) as HTMLTextAreaElement).value).toContain('pH igual a menos log de H+'))

    // Importar do Anki
    await irPara(user, 'Cartões')
    await user.click(await screen.findByText('Anki: importar/exportar'))
    const area = await screen.findByPlaceholderText(/Qual organela/)
    await user.click(area)
    await user.paste('Função do ribossomo\nSíntese de proteínas\n\nOrganela da fotossíntese\nCloroplasto')
    expect(await screen.findByText('2')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Importar 2/ }))
    expect(await screen.findByText(/2 cartão\(ões\) importado/)).toBeTruthy()
    await irPara(user, 'Cartões')
    expect(await screen.findByText('4 cartão(ões)')).toBeTruthy()

    // Assuntos (dentro de Ajustes): criar um assunto em Biologia
    await irPara(user, 'Ajustes')
    await user.click(await screen.findByText('Disciplinas, assuntos e vestibulares'))
    await user.click(await screen.findByText('Biologia'))
    await user.type(screen.getByPlaceholderText('Novo assunto de Biologia'), 'Citologia')
    await user.click(screen.getAllByRole('button', { name: 'Adicionar' })[0])
    expect(await screen.findByText('Citologia')).toBeTruthy()

    // Ajustes
    await irPara(user, 'Ajustes')
    expect(await screen.findByText('Exportar backup (JSON)')).toBeTruthy()
    expect(screen.getByText('Fonte 100%')).toBeTruthy()
    await user.click(screen.getByLabelText('Aumentar fonte'))
    expect(await screen.findByText('Fonte 105%')).toBeTruthy()
  })
})

describe('fase 2: questões', () => {
  it('cadastra questão, resolve errando (vai para o caderno) e faz um simulado', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/questoes'
    sessionStorage.clear()
    render(<App />)

    await user.click(await screen.findByText('+ Nova'))
    await user.type(await screen.findByLabelText(/^Enunciado/), 'Qual gás é produzido na fotossíntese?')
    await user.type(screen.getByLabelText('Alternativa A'), 'Gás carbônico')
    await user.type(screen.getByLabelText('Alternativa B'), 'Oxigênio')
    await user.type(screen.getByLabelText('Alternativa C'), 'Nitrogênio')
    await user.click(screen.getByLabelText('Gabarito B'))
    await user.type(screen.getByLabelText('Banca'), 'ENEM')
    await user.type(screen.getByLabelText('Ano'), '2023')
    await waitFor(() => expect(screen.getAllByRole('option', { name: 'Biologia' }).length).toBeGreaterThan(0))
    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Biologia')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('1 questão(ões)')).toBeTruthy()
    expect(screen.getByText('inédita')).toBeTruthy()

    // Resolver errando
    await user.click(screen.getByText('Resolver 10'))
    expect(await screen.findByText('Questão 1 de 1')).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: /Gás carbônico/ }))
    await user.click(screen.getByText('Tenho certeza'))
    await user.click(screen.getByRole('button', { name: 'Responder' }))
    expect(await screen.findByText(/^Errou/)).toBeTruthy()
    expect(screen.getByText('Gabarito: B')).toBeTruthy()
    expect(screen.getByText(/Foi para o caderno de erros/)).toBeTruthy()
    await user.click(screen.getByText('Ver resultado do bloco'))
    expect(await screen.findByText('Bloco concluído')).toBeTruthy()
    expect(screen.getByText('0/1')).toBeTruthy()

    // Erro aparece no caderno com a origem da questão
    await irPara(user, 'Erros')
    expect(await screen.findByText('ENEM · 2023')).toBeTruthy()

    // Simulado
    await irPara(user, 'Questões')
    await user.click(await screen.findByText('Simulados'))
    await user.click(await screen.findByText('+ Novo simulado'))
    await user.click(await screen.findByText('Sem limite'))
    await waitFor(() => expect(screen.getByRole('button', { name: /Começar simulado \(1\)/ })).toBeTruthy())
    await user.click(screen.getByRole('button', { name: /Começar simulado/ }))
    expect(await screen.findByText('0/1 respondidas')).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: /Oxigênio/ }))
    expect(await screen.findByText('1/1 respondidas')).toBeTruthy()
    await user.click(screen.getByText('Entregar simulado'))
    expect(await screen.findByText('1/1')).toBeTruthy()
    expect(screen.getByText('aproveitamento (estimativa)')).toBeTruthy()
    expect(screen.getByText('100%')).toBeTruthy()
  })
})

describe('fase 3: estatísticas e painel', () => {
  it('mostra a semana na tela Hoje e as estatísticas com o histórico dos testes anteriores', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/'
    render(<App />)
    expect(await screen.findByText('Sua semana')).toBeTruthy()
    expect(screen.getByText(/dias? seguidos?/)).toBeTruthy()

    await user.click(screen.getByText('Ver estatísticas'))
    expect(await screen.findByText('Evolução por semana')).toBeTruthy()
    expect(screen.getByText('Mapa de domínio')).toBeTruthy()
    expect(screen.getByText('Por banca')).toBeTruthy()
    // questões dos testes anteriores: ENEM errada e depois certa no simulado
    expect(await screen.findByText('ENEM')).toBeTruthy()
    expect(screen.getByText('Padrões de erro')).toBeTruthy()
    await user.click(screen.getByText('Tudo'))
    expect(screen.getByText(/registro\(s\) no caderno no total/)).toBeTruthy()

    // minutos por questão no vestibular liga a comparação de tempo
    window.location.hash = '#/assuntos'
    await user.click(await screen.findByText('Vestibulares'))
    const campo = await screen.findByLabelText('Minutos por questão ENEM (SiSU)')
    await user.type(campo, '3')
    window.location.hash = '#/estatisticas'
    expect(await screen.findByText('ENEM (SiSU)')).toBeTruthy()
  })
})

describe('fase 4: plano, timer e revisões', () => {
  it('cria bloco para hoje, estuda com o timer e agenda as revisões 24h/7d/30d', async () => {
    const { definirTimer } = await import('../ui/timerStore')
    const { iniciarTimer } = await import('../domain/timer')
    const { diaSemanaDeEstudo } = await import('../domain/plano')
    const user = userEvent.setup()
    window.location.hash = '#/plano'
    render(<App />)

    // bloco de hoje
    await user.click(await screen.findByText('+ Bloco'))
    await waitFor(() => expect(screen.getAllByRole('option', { name: 'Física' }).length).toBeGreaterThan(0))
    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Física')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText(/08:00–09:00/)).toBeTruthy()
    expect(diaSemanaDeEstudo(Date.now())).toBeGreaterThanOrEqual(0)

    // aparece em Hoje com Começar
    await irPara(user, 'Hoje')
    expect(await screen.findByText('Cronograma de hoje')).toBeTruthy()
    await user.click(screen.getAllByRole('link', { name: 'Começar' })[0])
    expect(await screen.findByText('Timer de estudo')).toBeTruthy()
    await user.click(screen.getByText('Estudo livre'))
    await user.click(screen.getByRole('button', { name: 'Começar' }))
    expect(await screen.findByText('Estudando')).toBeTruthy()

    // simula 40 minutos de estudo (o timer conta pelos horários)
    const fisica = (await db.disciplinas.toArray()).find((d) => d.nome === 'Física')!
    definirTimer(iniciarTimer({ modo: 'livre', focoMin: 25, pausaMin: 5, disciplinaId: fisica.id, assuntoId: null, atividade: 'teoria', blocoId: null }, Date.now() - 40 * 60_000))
    await user.click(await screen.findByText('Encerrar sessão'))
    expect(await screen.findByText(/Tempo de estudo:/)).toBeTruthy()
    await user.click(screen.getByText('Salvar sessão'))
    expect(await screen.findByText(/revisões de 24 horas, 7 dias e 30 dias foram agendadas/)).toBeTruthy()
    expect(await db.revisoesAssunto.count()).toBe(3)
    expect(await db.sessoes.count()).toBe(1)

    // revisões ficam na aba Revisões do Plano
    window.location.hash = '#/plano?aba=revisoes'
    expect(await screen.findByText('Próximas')).toBeTruthy()
    expect(screen.getAllByText(/Revisão de (24 horas|7 dias|30 dias)/).length).toBe(3)

    // distribuição sugerida mostra as disciplinas com peso
    window.location.hash = '#/plano?aba=distribuicao'
    expect(await screen.findByLabelText('Peso de Física')).toBeTruthy()
  })
})

describe('fase 5: redação e discursivas', () => {
  it('registra redação do ENEM por competência e uma discursiva, e mostra a evolução', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/questoes?aba=redacao'
    render(<App />)

    await user.click(await screen.findByText('+ Registrar redação corrigida'))
    await user.type(await screen.findByLabelText('Tema'), 'Desafios da saúde mental')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Dê a nota de "Competência 1".')).toBeTruthy()
    for (const [comp, nota] of [['Competência 1', '160'], ['Competência 2', '200'], ['Competência 3', '160'], ['Competência 4', '120'], ['Competência 5', '200']]) {
      await user.click(within(screen.getByRole('radiogroup', { name: comp })).getByRole('radio', { name: nota }))
    }
    expect(screen.getByText('840 / 1000')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'coesão e conectivos' }))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Evolução das notas')).toBeTruthy()
    expect(screen.getByText('Desafios da saúde mental')).toBeTruthy()
    expect(screen.getByText('Problemas recorrentes')).toBeTruthy()

    // FUVEST usa níveis 1 a 4 com pesos
    await user.click(screen.getByText('+ Registrar redação corrigida'))
    await user.type(await screen.findByLabelText('Tema'), 'Tema FUVEST')
    await user.click(screen.getByRole('button', { name: 'FUVEST' }))
    expect(screen.getByText(/pesos \(3, 2, 3, 2\)/)).toBeTruthy()
    for (const crit of ['Tema, coletânea e autoria', 'Tipo e gênero', 'Coesão, coerência e progressão', 'Correção e vocabulário']) {
      await user.click(within(screen.getByRole('radiogroup', { name: crit })).getByRole('radio', { name: '3' }))
    }
    expect(screen.getByText('30 / 40')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.getAllByText('Tema FUVEST').some((el) => el.tagName === 'P')).toBe(true))

    // discursiva
    await user.click(screen.getByRole('button', { name: 'Discursivas' }))
    await user.click(await screen.findByText('+ Registrar discursiva'))
    await user.type(await screen.findByLabelText('Enunciado (ou um resumo)'), 'Explique a osmose em células vegetais')
    await user.type(screen.getByLabelText('Banca'), 'UNICAMP')
    await waitFor(() => expect(screen.getAllByRole('option', { name: 'Biologia' }).length).toBeGreaterThan(0))
    await user.selectOptions(screen.getByLabelText('Disciplina'), 'Biologia')
    await user.click(within(screen.getByRole('radiogroup', { name: 'Nota estimada' })).getByRole('radio', { name: '6' }))
    await user.type(screen.getByLabelText('O que faltou'), 'citar a membrana semipermeável')
    await user.click(screen.getByRole('button', { name: 'faltou conceito-chave' }))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Nota estimada por disciplina')).toBeTruthy()
    expect(screen.getByText('Explique a osmose em células vegetais')).toBeTruthy()
    expect(screen.getByText('O que mais falta')).toBeTruthy()
  })
})

describe('fase 6: ficha, IA e exportações', () => {
  it('monta a ficha com os dados dos testes anteriores, salva o perfil e guarda a chave só no aparelho', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/'
    render(<App />)
    await irPara(user, 'Ajustes')
    await user.click(await screen.findByText('Ficha do aluno e pacote para IA'))
    expect(await screen.findByRole('heading', { name: 'Nível por disciplina' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Redação' })).toBeTruthy()
    await user.type(screen.getByLabelText(/^Dificuldades/), 'Estequiometria')
    await user.click(screen.getByRole('button', { name: 'Salvar textos' }))
    expect(await screen.findByText('Textos salvos.')).toBeTruthy()
    await waitFor(async () => expect((await db.ajustes.get('perfil'))?.valor).toMatchObject({ dificuldades: 'Estequiometria' }))
    expect(screen.getAllByText('Estequiometria').length).toBeGreaterThan(0)

    // chave da IA: fica no localStorage, nunca no banco (e por isso fora do backup)
    await irPara(user, 'Ajustes')
    await user.type(await screen.findByLabelText(/^Chave da API do Claude/), 'sk-ant-teste')
    await user.click(screen.getByRole('button', { name: 'Salvar a chave' }))
    expect(await screen.findByRole('button', { name: 'Testar a chave' })).toBeTruthy()
    expect(localStorage.getItem('medtrack-chave-ia')).toBe('sk-ant-teste')
    const noBanco = JSON.stringify(await db.ajustes.toArray())
    expect(noBanco).not.toContain('sk-ant-teste')
    await user.click(screen.getByRole('button', { name: 'Apagar a chave' }))
    expect(localStorage.getItem('medtrack-chave-ia')).toBeNull()

    // Anki: botão do .apkg aparece
    await user.click(screen.getByText('Anki: importar e exportar (.apkg)'))
    expect(await screen.findByRole('button', { name: 'Baixar pacote do Anki (.apkg)' })).toBeTruthy()
  })
})

describe('fase 6: sincronização', () => {
  it('liga a sincronização com repositório e chave guardados só no aparelho', async () => {
    const user = userEvent.setup()
    const f = vi.fn(async () => new Response('{}', { status: 401 }))
    vi.stubGlobal('fetch', f)
    window.location.hash = '#/ajustes'
    render(<App />)
    await user.type(await screen.findByLabelText(/^Repositório/), 'medtrack-dados')
    await user.type(screen.getByLabelText(/^Chave de acesso do GitHub/), 'github_pat_x')
    await user.click(screen.getByRole('button', { name: 'Ligar a sincronização' }))
    expect(await screen.findByText(/dono\/nome/, { selector: 'p' })).toBeTruthy()
    await user.clear(screen.getByLabelText(/^Repositório/))
    await user.type(screen.getByLabelText(/^Repositório/), 'https://github.com/iaanbraga4/medtrack-dados')
    await user.click(screen.getByRole('button', { name: 'Ligar a sincronização' }))
    expect(await screen.findByText('iaanbraga4/medtrack-dados')).toBeTruthy()
    expect(await screen.findByText(/recusou a chave/)).toBeTruthy()
    expect(JSON.stringify(await db.ajustes.toArray())).not.toContain('github_pat_x')
    expect(String((f.mock.calls[0] as unknown as [string])[0])).toBe('https://api.github.com/repos/iaanbraga4/medtrack-dados/contents/medtrack-dados.json')
    await user.click(screen.getByRole('button', { name: 'Desligar neste aparelho' }))
    expect(localStorage.getItem('medtrack-sync')).toBeNull()
    vi.unstubAllGlobals()
  })
})
