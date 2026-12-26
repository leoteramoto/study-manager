import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { db } from '@/db/banco'
import { garantirConfiguracoesPadrao, obterConfiguracoes } from '@/db/configuracoesRepositorio'
import { SecaoPlano } from './SecaoPlano'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
})

afterEach(() => {
  db.close()
})

it('troca o ritmo e os intervalos das revisões', async () => {
  const usuario = userEvent.setup()
  render(<SecaoPlano />)
  expect(await screen.findByRole('radio', { name: 'Equilibrado' })).toBeChecked()
  await usuario.click(screen.getByRole('radio', { name: 'Uma matéria por vez' }))
  await waitFor(() => {
    expect(screen.getByRole('radio', { name: 'Uma matéria por vez' })).toBeChecked()
  })

  const campo = screen.getByLabelText(/Revisões, em dias/)
  await usuario.clear(campo)
  await usuario.type(campo, '7, 1')
  await usuario.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('ordem crescente')
  await usuario.clear(campo)
  await usuario.type(campo, '1, 7, 15, 30')
  await usuario.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(async () => {
    expect(await obterConfiguracoes()).toMatchObject({
      ritmoEstudo: 'umaPorVez',
      intervalosRevisaoDias: [1, 7, 15, 30],
    })
  })
})
