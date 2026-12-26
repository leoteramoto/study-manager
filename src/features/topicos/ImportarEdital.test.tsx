import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/banco'
import { garantirConfiguracoesPadrao } from '@/db/configuracoesRepositorio'
import { criarMateria } from '@/db/materiasRepositorio'
import { criarObjetivo } from '@/db/objetivosRepositorio'
import { baixarArquivo } from '@/lib/download'
import { PaginaMaterias } from '@/features/materias/PaginaMaterias'
import { ImportarEdital } from './ImportarEdital'

vi.mock('@/lib/download', () => ({ baixarArquivo: vi.fn() }))

beforeEach(async () => {
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
  vi.mocked(baixarArquivo).mockClear()
})

afterEach(() => {
  db.close()
})

function abrir() {
  render(
    <MemoryRouter>
      <ImportarEdital />
      <PaginaMaterias />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

async function cenario() {
  const objetivo = await criarObjetivo({ nome: 'ANPD', sigla: 'ANPD' })
  return criarMateria(objetivo.id, { nome: 'Português', descricao: '', cor: '#4f46e5' })
}

const uuid = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`

function edital(materias: { nome: string; topicos: { id: string; titulo: string }[] }[]) {
  const objetivo = { nome: 'ANPD', sigla: 'ANPD', dataProva: '2099-04-18', descontoPorErro: 1 }
  const conteudo = { app: 'study-manager', tipo: 'edital', versao: 1, objetivo, materias }
  return new File([JSON.stringify(conteudo)], 'edital.json', { type: 'application/json' })
}

describe('importar edital', () => {
  it('app vazio: cria tudo; importar de novo pede a cópia e não muda nada', async () => {
    const usuario = abrir()
    await screen.findByText(/Nenhum objetivo cadastrado/)
    const arquivo = edital([{ nome: 'Português', topicos: [{ id: uuid(1), titulo: 'Crase' }] }])
    await usuario.upload(screen.getByTestId('arquivo-edital'), arquivo)
    let dialogo = await screen.findByRole('dialog', { name: 'Importar edital: ANPD' })
    expect(await db.objetivos.count()).toBe(0)
    await usuario.click(within(dialogo).getByRole('button', { name: 'Importar' }))
    dialogo = await screen.findByRole('dialog', { name: 'Edital importado' })
    expect(dialogo).toHaveTextContent('As matérias novas já estão nas matérias do mês')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Concluir' }))
    expect(await screen.findByText(/Prova em 18\/04\/2099/)).toBeInTheDocument()
    expect(await db.planejamento.count()).toBe(1)

    await usuario.upload(screen.getByTestId('arquivo-edital'), arquivo)
    dialogo = await screen.findByRole('dialog', { name: 'Importar edital: ANPD' })
    expect(within(dialogo).getByRole('button', { name: 'Importar' })).toBeDisabled()
    await usuario.click(
      within(dialogo).getByRole('button', { name: 'Baixar cópia dos dados atuais' }),
    )
    await within(dialogo).findByText('Cópia baixada.')
    expect(vi.mocked(baixarArquivo).mock.calls[0]?.[0]).toMatch(/antes-do-edital/)
    await usuario.click(within(dialogo).getByRole('button', { name: 'Importar' }))
    expect(await screen.findByRole('dialog', { name: 'Nada novo neste edital' })).toBeVisible()
  })

  it('liga à matéria que já existe e só muda a data se for aceita', async () => {
    const materia = await cenario()
    const usuario = abrir()
    await usuario.upload(
      await screen.findByTestId('arquivo-edital'),
      edital([{ nome: 'Língua Portuguesa', topicos: [{ id: uuid(1), titulo: 'Crase' }] }]),
    )
    const dialogo = await screen.findByRole('dialog', { name: 'Importar edital: ANPD' })
    expect(dialogo).toHaveTextContent('sem data → 18/04/2099')
    expect(within(dialogo).getByLabelText('Estudar as matérias novas neste mês')).toBeChecked()
    await usuario.click(within(dialogo).getByRole('checkbox', { name: /dados do concurso/ }))
    await usuario.selectOptions(within(dialogo).getByLabelText('Língua Portuguesa'), materia.id)
    await usuario.click(within(dialogo).getByRole('button', { name: 'Importar' }))
    expect(await screen.findByText('Português → Língua Portuguesa')).toBeInTheDocument()
    expect(await db.materias.toArray()).toMatchObject([
      { id: materia.id, codigo: 'Língua Portuguesa-ANPD' },
    ])
    expect((await db.objetivos.toArray())[0]?.dataProva).toBeNull()
    expect(await db.planejamento.count()).toBe(0)
  })

  it('arquivo inválido: mostra onde está o erro e não abre a importação', async () => {
    const usuario = abrir()
    await usuario.upload(
      await screen.findByTestId('arquivo-edital'),
      edital([{ nome: 'Português', topicos: [{ id: 'x', titulo: 'Crase' }] }]),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('matéria 1, tópico 1, campo "id"')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
