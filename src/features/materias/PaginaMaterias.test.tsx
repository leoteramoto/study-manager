import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/banco'
import { garantirConfiguracoesPadrao, hojeNoFuso } from '@/db/configuracoesRepositorio'
import { criarMateria } from '@/db/materiasRepositorio'
import { criarObjetivo } from '@/db/objetivosRepositorio'
import { definirPlanejamento } from '@/db/planejamentoRepositorio'
import { criarTopico, marcarTeoria } from '@/db/topicosRepositorio'
import { formatarDataCurta, somarDias } from '@/domain/tempo'
import { baixarArquivo } from '@/lib/download'
import { PaginaMaterias } from './PaginaMaterias'

vi.mock('@/lib/download', () => ({ baixarArquivo: vi.fn() }))

let hoje = ''

beforeEach(async () => {
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
  hoje = await hojeNoFuso(new Date())
  vi.mocked(baixarArquivo).mockClear()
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
  return userEvent.setup()
}

async function cenario() {
  const objetivo = await criarObjetivo({ nome: 'ANPD', sigla: 'ANPD' })
  return criarMateria(objetivo.id, { nome: 'Português', descricao: '', cor: '#4f46e5' })
}

const topico = (titulo: string) => ({ titulo, codigo: '', prioridade: null })
const uuid = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`

function edital(materias: { nome: string; topicos: { id: string; titulo: string }[] }[]) {
  const objetivo = { nome: 'ANPD', sigla: 'ANPD', dataProva: '2099-04-18', descontoPorErro: 1 }
  const conteudo = { app: 'study-manager', tipo: 'edital', versao: 1, objetivo, materias }
  return new File([JSON.stringify(conteudo)], 'edital.json', { type: 'application/json' })
}

describe('tópicos', () => {
  it('cola uma lista, avisa dos repetidos e mostra a % vista', async () => {
    await cenario()
    const usuario = abrir()
    await usuario.click(await screen.findByRole('button', { name: /^Português/ }))
    await usuario.click(screen.getByRole('button', { name: 'Colar lista' }))
    const dialogo = screen.getByRole('dialog', { name: 'Colar lista de tópicos' })
    expect(within(dialogo).getByRole('button', { name: 'Adicionar' })).toBeDisabled()
    await usuario.type(
      within(dialogo).getByLabelText('Tópicos'),
      'Crase{Enter}Regência{Enter}crase',
    )
    expect(within(dialogo).getByRole('status')).toHaveTextContent('1 tópico já existe ou se repete')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Adicionar 2 tópicos' }))

    await usuario.click(await screen.findByRole('button', { name: 'Marcar como visto: Crase' }))
    expect(await screen.findByText(/próxima revisão em/)).toHaveTextContent(
      `Visto em ${formatarDataCurta(hoje)} · próxima revisão em ${formatarDataCurta(somarDias(hoje, 1))}`,
    )
    expect(screen.getAllByText(/1 de 2 tópicos vistos \(50%\)/)).toHaveLength(2)
  })

  it('revisa um tópico atrasado e desfaz', async () => {
    const materia = await cenario()
    const { id } = await criarTopico(materia.id, topico('Crase'))
    await marcarTeoria(id, somarDias(hoje, -5))
    const usuario = abrir()
    await usuario.click(await screen.findByRole('button', { name: /^Português/ }))
    expect(screen.getByText(/revisão atrasada desde/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Revisei hoje: Crase' }))
    expect(await screen.findByText(/1 revisão feita/)).toHaveTextContent(
      formatarDataCurta(somarDias(hoje, 6)),
    )
    await usuario.click(screen.getByRole('button', { name: 'Mais ações: Crase' }))
    await usuario.click(screen.getByRole('menuitem', { name: 'Voltar para não visto' }))
    expect(await screen.findByText('Ainda não visto')).toBeInTheDocument()
  })

  it('edita e arquiva; o arquivado sai da conta', async () => {
    const materia = await cenario()
    await criarTopico(materia.id, topico('Crase'))
    const usuario = abrir()
    await usuario.click(await screen.findByRole('button', { name: /^Português/ }))
    await usuario.click(screen.getByRole('button', { name: 'Mais ações: Crase' }))
    await usuario.click(screen.getByRole('menuitem', { name: 'Editar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar tópico' })
    await usuario.clear(within(dialogo).getByLabelText('Título'))
    await usuario.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Informe o título.')
    await usuario.type(within(dialogo).getByLabelText('Título'), 'Uso da crase')
    await usuario.selectOptions(within(dialogo).getByLabelText(/Prioridade/), 'Alta')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Prioridade alta')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Mais ações: Uso da crase' }))
    await usuario.click(screen.getByRole('menuitem', { name: 'Arquivar' }))
    expect(await screen.findByText(/^Nenhum tópico nesta matéria\./)).toBeInTheDocument()
    await usuario.click(screen.getByLabelText('Mostrar arquivados'))
    expect(screen.getByText('Arquivado')).toBeInTheDocument()
  })
})

describe('peso', () => {
  it('peso: arredonda 1,25 para 1,3; zero é rejeitado e vazio volta ao valor anterior', async () => {
    const mat = await cenario()
    await definirPlanejamento([mat.id])
    const usuario = abrir()

    const peso = await screen.findByLabelText('Peso de Português-ANPD')
    await usuario.clear(peso)
    await usuario.type(peso, '1,25{Enter}')
    await waitFor(() => {
      expect(peso).toHaveValue('1,3')
    })

    await usuario.clear(peso)
    await usuario.type(peso, '0{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('O peso deve ser no mínimo 0,1.')
    expect(peso).toHaveValue('1,3')

    await usuario.clear(peso)
    await usuario.tab()
    expect(peso).toHaveValue('1,3')

    await usuario.clear(peso)
    await usuario.type(peso, '5{Escape}')
    expect(peso).toHaveValue('1,3')
    expect((await db.planejamento.get(mat.id))?.peso).toBe(1.3)
  })

  it('fora das matérias do mês, não tem peso', async () => {
    await cenario()
    abrir()
    expect(await screen.findByText('Fora do mês')).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Peso/)).not.toBeInTheDocument()
  })
})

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
