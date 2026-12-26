import { expect, test } from '@playwright/test'
import { arquivoPdf } from './apoio/pdf'

// Etapa 1 do cadastro pelo edital (RF19): o PDF de verdade passa pelo pdf.js,
// com o worker e a CSP do build de produção.
test.use({ timezoneId: 'America/Sao_Paulo' })

test('do PDF às matérias do mês, com os pesos do edital', async ({ page }) => {
  const problemas: string[] = []
  page.on('console', (mensagem) => {
    if (mensagem.type() === 'error') problemas.push(mensagem.text())
  })
  // O leitor de PDF só é baixado quando um arquivo é escolhido.
  const baixados: string[] = []
  page.on('request', (pedido) => {
    if (/\/pdf[-.]/.test(pedido.url())) baixados.push(pedido.url())
  })
  await page.goto('./#/materias')
  await page.getByRole('link', { name: 'Cadastrar pelo edital' }).click()
  await expect(page.getByRole('button', { name: 'Escolher PDF' })).toBeVisible()
  expect(baixados).toEqual([])

  await page.getByTestId('pdf-edital').setInputFiles(arquivoPdf())
  await page.getByRole('button', { name: 'CARGO 2: TÉCNICO' }).click()
  await expect(page.getByRole('checkbox', { name: 'Arquivologia' })).toBeVisible()
  await page.getByRole('button', { name: 'Trocar cargo' }).click()
  await page.getByRole('button', { name: 'CARGO 1: AUDITOR' }).click()
  await expect(page.getByLabel('Sigla')).toHaveValue('ORGEX')
  await expect(page.getByLabel('Data da prova')).toHaveValue('2027-04-18')
  await expect(page.getByLabel('Desconto por erro')).toHaveCount(0)
  await expect(page.getByText(/^3 matérias e 7 tópicos/)).toBeVisible()
  await expect(page.getByLabel('Peso', { exact: true })).toHaveCount(3)
  await expect(page.getByLabel('Peso', { exact: true }).nth(0)).toHaveValue('20')
  await expect(page.getByLabel('Peso', { exact: true }).nth(1)).toHaveValue('30')

  // Ajusta à mão antes de gravar.
  await page.getByRole('button', { name: 'Conferir tópicos de Contabilidade' }).click()
  await page.getByLabel('Tópicos, um por linha').fill('1 Balanço\n2 Custos\n3 Auditoria')
  await page.getByLabel('Nome da matéria').fill('Contabilidade Geral')
  await expect(page.getByText(/^3 matérias e 8 tópicos/)).toBeVisible()

  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Importar' }).click()
  await page.getByRole('button', { name: 'Concluir' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Matérias' })).toBeVisible()
  await expect(page.getByText(/Prova em 18\/04\/2027/)).toBeVisible()
  await expect(page.getByLabel('Peso de Contabilidade Geral-ORGEX')).toHaveValue('30')
  await page.getByRole('button', { name: /^Contabilidade Geral/ }).click()
  await expect(page.getByText('Auditoria')).toBeVisible()
  expect(problemas).toEqual([])
})

test('arquivo que não é PDF e PDF digitalizado: explica e deixa tentar de novo', async ({
  page,
}) => {
  await page.goto('./#/materias/edital')
  const entrada = page.getByTestId('pdf-edital')
  await entrada.setInputFiles({
    name: 'edital.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('não sou um PDF'),
  })
  await expect(page.getByRole('alert')).toContainText('Não consegui abrir este arquivo')
  await entrada.setInputFiles(arquivoPdf([[''], ['']]))
  await expect(page.getByRole('alert')).toContainText('imagem digitalizada')
  await entrada.setInputFiles(arquivoPdf())
  await expect(page.getByRole('heading', { name: 'Qual é o seu cargo?' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
