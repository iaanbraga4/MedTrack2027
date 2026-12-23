// @vitest-environment jsdom
// Teste de fumaça das telas: percorre o fluxo diário como o Ian faria.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { db } from '../db/db'

beforeAll(async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  window.scrollTo = () => {}
  await db.open()
})
afterAll(() => vi.restoreAllMocks())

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
    expect((screen.getByLabelText(/Resposta/) as HTMLTextAreaElement).value).toContain('pH igual a menos log de H+')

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

    // Assuntos: criar um assunto em Biologia
    await irPara(user, 'Assuntos')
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
