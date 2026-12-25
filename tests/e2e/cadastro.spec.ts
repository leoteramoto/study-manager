import { expect, test, type Page } from '@playwright/test'
import { escolherAcao } from './apoio/telas'

async function abrirCadastro(page: Page) {
  await page.goto('./#/materias')
  await expect(page.getByRole('heading', { level: 1, name: 'Matérias' })).toBeVisible()
}

async function criarObjetivo(page: Page, nome: string, sigla: string) {
  await page.getByRole('button', { name: 'Novo objetivo' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Novo objetivo' })
  await dialogo.getByLabel('Nome').fill(nome)
  await dialogo.getByLabel('Sigla').fill(sigla)
  await dialogo.getByRole('button', { name: 'Criar objetivo' }).click()
  return dialogo
}

async function criarMateria(page: Page, objetivo: string, nome: string) {
  const item = page.getByRole('listitem').filter({ hasText: objetivo })
  await item.getByRole('button', { name: 'Nova matéria' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Nova matéria' })
  await dialogo.getByLabel('Nome').fill(nome)
  await dialogo.getByRole('button', { name: 'Criar matéria' }).click()
  await expect(dialogo).toBeHidden()
}

test('RF01: cria, bloqueia sigla repetida, renomeia, reordena e arquiva objetivos', async ({
  page,
}) => {
  await abrirCadastro(page)

  await expect(await criarObjetivo(page, 'Polícia Federal', 'pf')).toBeHidden()
  await expect(await criarObjetivo(page, 'Carreira Fiscal', 'CF')).toBeHidden()

  const repetido = await criarObjetivo(page, 'Outro', 'PF')
  await expect(repetido.getByRole('alert')).toHaveText('Já existe um objetivo com a sigla PF.')
  await repetido.getByRole('button', { name: 'Cancelar' }).click()

  await escolherAcao(page, 'Polícia Federal', 'Editar nome e data da prova')
  const edicao = page.getByRole('dialog', { name: 'Editar objetivo' })
  await expect(edicao.getByLabel('Sigla')).toBeDisabled()
  await edicao.getByLabel('Nome').fill('Polícia Federal 2026')
  await edicao.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Polícia Federal 2026')).toBeVisible()

  await escolherAcao(page, 'Carreira Fiscal', 'Mover para cima')
  const objetivos = page.getByRole('list', { name: 'Objetivos' }).locator(':scope > li')
  await expect(objetivos.first()).toContainText('Carreira Fiscal')

  await escolherAcao(page, 'Carreira Fiscal', 'Arquivar')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arquivar' }).click()
  await expect(page.getByText('Carreira Fiscal')).toBeHidden()

  await page.getByLabel('Mostrar arquivados').click()
  await escolherAcao(page, 'Carreira Fiscal', 'Desarquivar')
  await page.getByLabel('Mostrar arquivados').click()
  await expect(page.getByText('Carreira Fiscal')).toBeVisible()
})

test('RF02: gera o código, recalcula ao renomear e bloqueia código repetido', async ({ page }) => {
  await abrirCadastro(page)
  await expect(await criarObjetivo(page, 'Polícia Federal', 'PF')).toBeHidden()

  await criarMateria(page, 'Polícia Federal', 'Matemática')
  await criarMateria(page, 'Polícia Federal', 'Português')
  await expect(page.getByLabel('Peso de Matemática-PF')).toBeVisible()

  await escolherAcao(page, 'Matemática', 'Editar nome, descrição e cor')
  const edicao = page.getByRole('dialog', { name: 'Editar matéria' })
  await edicao.getByLabel('Nome').fill('Matemática Básica')
  await expect(edicao.getByText('Matemática Básica-PF')).toBeVisible()
  await edicao.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByLabel('Peso de Matemática Básica-PF')).toBeVisible()

  await escolherAcao(page, 'Português', 'Editar nome, descrição e cor')
  const conflito = page.getByRole('dialog', { name: 'Editar matéria' })
  await conflito.getByLabel('Nome').fill('matemática básica')
  await conflito.getByRole('button', { name: 'Salvar' }).click()
  await expect(conflito.getByRole('alert')).toContainText('Já existe uma matéria com o código')
  await conflito.getByRole('button', { name: 'Cancelar' }).click()

  await escolherAcao(page, 'Português', 'Arquivar')
  await expect(page.getByRole('button', { name: /^Português/ })).toBeHidden()
})
