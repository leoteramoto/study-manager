import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/banco'
import { garantirConfiguracoesPadrao } from '@/db/configuracoesRepositorio'
import { criarMateria } from '@/db/materiasRepositorio'
import { arquivarObjetivo, criarObjetivo } from '@/db/objetivosRepositorio'
import { PaginaMaterias } from './PaginaMaterias'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
})

afterEach(() => {
  db.close()
})

function abrir() {
  render(
    <MemoryRouter>
      <PaginaMaterias />
    </MemoryRouter>,
  )
}

/** Escolhe uma ação no menu "Mais ações" de um objetivo ou matéria. */
async function acao(usuario: UserEvent, nome: string, item: string) {
  await usuario.click(await screen.findByRole('button', { name: `Mais ações: ${nome}` }))
  return screen.findByRole('menuitem', { name: item })
}

async function cenario() {
  const pf = await criarObjetivo({ nome: 'Polícia Federal', sigla: 'PF' })
  const cf = await criarObjetivo({ nome: 'Carreira Fiscal', sigla: 'CF' })
  await criarMateria(pf.id, { nome: 'Matemática', descricao: '', cor: '#4f46e5' })
  await criarMateria(cf.id, { nome: 'Contabilidade', descricao: '', cor: '#2563eb' })
  return { pf, cf }
}

describe('objetivos e matérias', () => {
  it('mostra o estado vazio', async () => {
    abrir()
    expect(await screen.findByText(/Nenhum objetivo cadastrado/)).toBeInTheDocument()
  })

  it('lista objetivos e matérias com as matérias de cada um', async () => {
    await cenario()
    abrir()
    expect(await screen.findByText(/^Polícia Federal/)).toBeInTheDocument()
    const materiasDe = (nome: string) => screen.getByRole('list', { name: `Matérias de ${nome}` })
    expect(materiasDe('Polícia Federal')).toHaveTextContent('Matemática')
    expect(materiasDe('Carreira Fiscal')).toHaveTextContent('Contabilidade')
  })

  it('arquiva o objetivo após confirmar e o mostra com "Mostrar arquivados"', async () => {
    await cenario()
    const usuario = userEvent.setup()
    abrir()

    await usuario.click(await acao(usuario, 'Polícia Federal', 'Arquivar'))
    const confirmacao = await screen.findByRole('alertdialog')
    expect(confirmacao).toHaveTextContent(/matéria ativa deste objetivo também será arquivada/)
    await usuario.click(within(confirmacao).getByRole('button', { name: 'Arquivar' }))

    await waitFor(() => {
      expect(screen.queryByText(/^Polícia Federal/)).not.toBeInTheDocument()
    })

    await usuario.click(screen.getByLabelText('Mostrar arquivados'))
    expect(await screen.findByText(/^Polícia Federal/)).toBeInTheDocument()
    expect(screen.getByText('Arquivado')).toBeInTheDocument()
    expect(screen.getByText('Arquivada')).toBeInTheDocument()
  })

  it('reordena objetivos com os botões', async () => {
    await cenario()
    const usuario = userEvent.setup()
    abrir()

    await usuario.click(await acao(usuario, 'Carreira Fiscal', 'Mover para cima'))
    await waitFor(() => {
      const itens = within(screen.getByRole('list', { name: 'Objetivos' })).getAllByRole('listitem')
      expect(itens[0]).toHaveTextContent('Carreira Fiscal')
    })
    expect(await acao(usuario, 'Carreira Fiscal', 'Mover para cima')).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('mostra o erro ao desarquivar matéria de objetivo arquivado', async () => {
    const { pf } = await cenario()
    await arquivarObjetivo(pf.id)
    const usuario = userEvent.setup()
    abrir()

    await usuario.click(await screen.findByLabelText('Mostrar arquivados'))
    await usuario.click(await acao(usuario, 'Matemática', 'Desarquivar'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Desarquive o objetivo primeiro.')
  })

  it('matéria nova entra nas do mês, a não ser que desmarque (RN107)', async () => {
    await criarObjetivo({ nome: 'Polícia Federal', sigla: 'PF' })
    const usuario = userEvent.setup()
    abrir()
    for (const [nome, estudar] of [
      ['Direito', true],
      ['Redes', false],
    ] as const) {
      await usuario.click(await screen.findByRole('button', { name: 'Nova matéria' }))
      const dialogo = await screen.findByRole('dialog', { name: 'Nova matéria' })
      await usuario.type(within(dialogo).getByLabelText('Nome'), nome)
      if (!estudar) await usuario.click(within(dialogo).getByLabelText('Estudar neste mês'))
      await usuario.click(within(dialogo).getByRole('button', { name: 'Criar matéria' }))
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
    }
    const direito = await db.materias.where('codigo').equals('Direito-PF').first()
    expect((await db.planejamento.toArray()).map((i) => i.materiaId)).toEqual([direito?.id])
  })
})
