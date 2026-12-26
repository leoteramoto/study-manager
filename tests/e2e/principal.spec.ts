import { expect, test, type Page } from '@playwright/test'
import { concluirGuia } from './apoio/telas'

async function criarObjetivo(page: Page, nome: string, sigla: string) {
  await page.getByRole('button', { name: 'Novo objetivo' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Novo objetivo' })
  await dialogo.getByLabel('Nome').fill(nome)
  await dialogo.getByLabel('Sigla').fill(sigla)
  await dialogo.getByRole('button', { name: 'Criar objetivo' }).click()
  await expect(dialogo).toBeHidden()
}

async function criarMateria(page: Page, objetivo: string, nome: string) {
  const item = page.getByRole('listitem').filter({ hasText: objetivo })
  await item.getByRole('button', { name: 'Nova matéria' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Nova matéria' })
  await dialogo.getByLabel('Nome').fill(nome)
  await dialogo.getByRole('button', { name: 'Criar matéria' }).click()
  await expect(dialogo).toBeHidden()
}

function metaDaMateria(page: Page, codigo: string) {
  // Colunas: Matéria | % | Tempo | Meta | Restante | Ações
  return page
    .getByRole('row')
    .filter({ hasText: codigo.replace('-', ' ') })
    .getByRole('cell')
    .nth(3)
}

test('RF03: planejamento com pesos e meta mensal recalculando sem recarregar', async ({ page }) => {
  await page.goto('./#/materias')
  await criarObjetivo(page, 'Polícia Federal', 'PF')
  await criarObjetivo(page, 'Carreira Fiscal', 'CF')
  await criarMateria(page, 'Polícia Federal', 'Matemática')
  await criarMateria(page, 'Polícia Federal', 'Direito')
  await criarMateria(page, 'Carreira Fiscal', 'Português')

  // As matérias novas já entram nas do mês; uma sai e volta pelo diálogo.
  await concluirGuia(page, '100')
  // O seed de desenvolvimento não existe no build de produção.
  await expect(page.getByRole('button', { name: 'Popular dados de teste' })).toHaveCount(0)
  for (const marcada of [false, true]) {
    await page.getByRole('button', { name: 'Escolher matérias do mês' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Escolher matérias do mês' })
    await dialogo.getByLabel('Direito-PF').setChecked(marcada)
    await dialogo.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialogo).toBeHidden()
    await expect(metaDaMateria(page, 'Direito-PF')).toHaveCount(marcada ? 1 : 0)
  }

  const mudarPeso = async (valor: string) => {
    await page.goto('./#/materias')
    const peso = page.getByLabel('Peso de Matemática-PF')
    await peso.fill(valor)
    await peso.press('Enter')
    return peso
  }
  await mudarPeso('2')
  await page.goto('./#/')
  await expect(metaDaMateria(page, 'Matemática-PF')).toHaveText('50h00')
  await expect(metaDaMateria(page, 'Direito-PF')).toHaveText('25h00')
  await expect(metaDaMateria(page, 'Português-CF')).toHaveText('25h00')

  await page.getByRole('button', { name: 'Mudar meta' }).click()
  const meta = page.getByLabel('Meta do mês (horas)')
  await meta.fill('80')
  await meta.press('Enter')
  await expect(metaDaMateria(page, 'Matemática-PF')).toHaveText('40h00')
  await expect(metaDaMateria(page, 'Direito-PF')).toHaveText('20h00')

  // Peso com vírgula e mais de uma casa é arredondado para 0,1.
  await expect(await mudarPeso('1,25')).toHaveValue('1,3')

  // Recarregar mantém tudo (dados no IndexedDB).
  await page.reload()
  await expect(page.getByLabel('Peso de Matemática-PF')).toHaveValue('1,3')
  await page.goto('./#/')
  await expect(page.getByRole('region', { name: 'Resumo do mês' })).toContainText('de 80h00')
})
