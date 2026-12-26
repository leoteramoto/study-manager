// Passos comuns nas telas do app, usados por vários E2E.
import { expect, type Page } from '@playwright/test'

/** Com as matérias já criadas, conclui o guia da tela Hoje só com a meta do mês (RN106). */
export async function concluirGuia(page: Page, metaHoras: string) {
  await page.goto('./#/')
  await page.getByLabel('Meta do mês (horas)').fill(metaHoras)
  await page.getByRole('button', { name: 'Começar a usar' }).click()
  await expect(page.getByRole('table', { name: /Matérias do mês/ })).toBeVisible()
}

/** Escolhe uma ação no menu "Mais ações" de um objetivo ou matéria. */
export async function escolherAcao(page: Page, nome: string, acao: string) {
  await page.getByRole('button', { name: `Mais ações: ${nome}`, exact: true }).click()
  await page.getByRole('menuitem', { name: acao }).click()
}
