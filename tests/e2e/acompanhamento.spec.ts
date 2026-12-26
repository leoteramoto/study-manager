import { expect, test, type Page } from '@playwright/test'
import { concluirGuia } from './apoio/telas'

// Fase 10, entrega 1: o guia, o calendário e os três cenários (edital com data, tópicos próprios sem
// edital e só matérias) nos três ritmos.
test.use({ timezoneId: 'America/Sao_Paulo' })

// Segunda-feira, 8 de fevereiro de 2027: faltam 21 dias no mês.
const AGORA = new Date('2027-02-08T12:00:00.000Z')
const uuid = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`

const EDITAL = {
  app: 'study-manager',
  tipo: 'edital',
  versao: 1,
  objetivo: { nome: 'Concurso', sigla: 'CONC', dataProva: '2027-04-18', descontoPorErro: 1 },
  materias: [
    {
      nome: 'Direito',
      bloco: 'Conhecimentos específicos',
      topicos: [
        { id: uuid(1), codigo: '1.1', titulo: 'Princípios', prioridade: 'alta' },
        { id: uuid(2), codigo: '1.2', titulo: 'Sanções' },
      ],
    },
    { nome: 'Português', topicos: [{ id: uuid(3), titulo: 'Crase' }] },
    { nome: 'Redes', topicos: [{ id: uuid(4), titulo: 'TCP/IP' }] },
  ],
}
const MATERIAS = ['Direito', 'Português', 'Redes']

async function criarCadastro(page: Page) {
  await page.goto('./#/materias')
  await page.getByRole('button', { name: 'Novo objetivo' }).click()
  const objetivo = page.getByRole('dialog', { name: 'Novo objetivo' })
  await objetivo.getByLabel('Nome').fill('Concurso')
  await objetivo.getByLabel('Sigla').fill('CONC')
  await objetivo.getByRole('button', { name: 'Criar objetivo' }).click()
  await expect(objetivo).toBeHidden()
  for (const nome of MATERIAS) {
    await page.getByRole('button', { name: 'Nova matéria' }).click()
    const materia = page.getByRole('dialog', { name: 'Nova matéria' })
    await materia.getByLabel('Nome').fill(nome)
    await materia.getByRole('button', { name: 'Criar matéria' }).click()
    await expect(materia).toBeHidden()
  }
}

async function importar(page: Page, edital: object = EDITAL) {
  await page.goto('./#/materias/edital')
  await page.getByTestId('arquivo-edital').setInputFiles({
    name: 'edital.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(edital)),
  })
}

/** Meta de 12 h com pesos 2, 1 e 1: 6 h, 3 h e 3 h. */
async function planejar(page: Page) {
  await page.goto('./#/materias')
  await page.getByLabel('Peso de Direito-CONC').fill('2')
  await page.getByLabel('Peso de Direito-CONC').press('Enter')
  await expect(page.getByLabel('Peso de Direito-CONC')).toHaveValue('2')
  await concluirGuia(page, '12')
}

/** Confere as cotas e a primeira sugestão em cada ritmo. */
async function conferirRitmos(page: Page, primeiraSugestao: RegExp) {
  for (const [ritmo, cotas] of [
    ['Equilibrado', ['2h00', '1h00', '1h00']],
    ['Alternar sempre', ['2h00', '1h00', '1h00']],
    ['Uma matéria por vez', ['4h00']],
  ] as const) {
    await page.goto('./#/configuracoes')
    // O estado vem do banco: muda logo depois do clique.
    await page.getByRole('radio', { name: ritmo }).click()
    await expect(page.getByRole('radio', { name: ritmo })).toBeChecked()
    await page.goto('./#/')
    const itens = page.getByRole('list', { name: 'Estudos de hoje' }).getByRole('listitem')
    await expect(itens.first()).toContainText(primeiraSugestao)
    // Só entram matérias com parte nesta semana.
    await expect(itens).toHaveCount(cotas.length)
    for (const [i, cota] of cotas.entries()) {
      await expect(itens.nth(i)).toContainText(`Faltam ${cota} nesta semana`)
    }
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(AGORA)
})

test('edital com data: importar, estudar pela sugestão, marcar teoria e revisar', async ({
  page,
}) => {
  await importar(page)
  await page.getByRole('button', { name: 'Importar', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Edital importado' })
    .getByRole('button', { name: 'Concluir' })
    .click()
  await expect(page.getByText('0 de 4 tópicos vistos (0%) · Prova em 18/04/2027')).toBeVisible()
  await planejar(page)
  await conferirRitmos(page, /Direito.*Próximo tópico: Princípios/)

  await page.getByRole('button', { name: 'Marcar como visto: Princípios' }).click()
  await expect(page.getByText('Próximo tópico: Sanções')).toBeVisible()
  // No dia seguinte a revisão aparece primeiro, em qualquer ritmo.
  await page.clock.setFixedTime(new Date('2027-02-09T12:00:00.000Z'))
  await page.reload()
  await expect(page.getByText('Revisar: Princípios')).toBeVisible()
  await page.getByRole('button', { name: 'Revisei hoje: Princípios' }).click()
  await expect(page.getByText('Revisar: Princípios')).toBeHidden()

  // O cronômetro continua sem matéria escolhida até o clique (RN79).
  await expect(page.getByLabel('Matéria', { exact: true })).toHaveValue('')
  await page.getByRole('button', { name: /^Começar: Direito-CONC/ }).click()
  await expect(page.getByRole('table').getByText('Estudando')).toBeVisible()
})

test('tópicos próprios, sem edital: colar a lista e acompanhar', async ({ page }) => {
  await criarCadastro(page)
  await page.goto('./#/materias')
  await page.getByRole('button', { name: /^Direito/ }).click()
  await page.getByRole('button', { name: 'Colar lista' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Colar lista de tópicos' })
  await dialogo.getByLabel('Tópicos').fill('Princípios\n\nSanções\nprincipios')
  await dialogo.getByRole('button', { name: 'Adicionar 2 tópicos' }).click()
  await expect(dialogo).toBeHidden()
  await planejar(page)
  await conferirRitmos(page, /Direito.*Próximo tópico: Princípios/)
})

test('só por matéria: o plano funciona sem nenhum tópico', async ({ page }) => {
  await criarCadastro(page)
  await planejar(page)
  await conferirRitmos(page, /Direito.*nesta semana/)
  await expect(page.getByText(/Revisar:/)).toHaveCount(0)
})

test('quem já tem as matérias liga a de nome diferente e nada se perde', async ({ page }) => {
  await criarCadastro(page)
  const [direito, ...outras] = EDITAL.materias
  await importar(page, {
    ...EDITAL,
    materias: [{ ...direito, nome: 'Noções de Direito' }, ...outras],
  })
  const dialogo = page.getByRole('dialog', { name: 'Importar edital: Concurso' })
  await dialogo.getByLabel('Noções de Direito').selectOption({ label: 'É a minha matéria Direito' })
  await dialogo.getByRole('button', { name: 'Importar', exact: true }).click()
  await expect(page.getByText('Direito → Noções de Direito')).toBeVisible()
  await page.getByRole('button', { name: 'Concluir' }).click()
  await expect(page.getByRole('button', { name: /^Noções de Direito/ })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Matérias de Concurso' })).toBeVisible()
})

test('do zero: guia, calendário, dia perdido e folga', async ({ page }) => {
  await page.goto('./')
  await page.getByLabel('Concurso ou objetivo').fill('Concurso')
  await page.getByLabel('Sigla').fill('CONC')
  await page.getByLabel('Matérias, uma por linha').fill(MATERIAS.join('\n'))
  await page.getByRole('button', { name: 'Continuar' }).click()
  for (const dia of ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta']) {
    await page.getByLabel(dia).fill('2')
  }
  await page.getByLabel('Meta do mês (horas)').fill('30')
  await page.getByRole('button', { name: 'Começar a usar' }).click()
  await expect(page.getByText('Faltam 2h para fechar o dia.')).toBeVisible()

  await page.getByRole('link', { name: 'Calendário' }).first().click()
  const dia = (n: number) => page.getByRole('button', { name: new RegExp(`, ${n} de fevereiro`) })
  await expect(dia(8)).toHaveAccessibleName(/Previsto: Direito 1h, Português 1h/)
  await expect(dia(13)).toHaveAccessibleName(/Sem estudo/)

  // Segunda passou sem estudo: o que era dela aparece nos dias que restam.
  await page.clock.setFixedTime(new Date('2027-02-09T12:00:00.000Z'))
  await page.reload()
  await expect(dia(8)).toHaveAccessibleName(/Nada neste dia/)
  await expect(dia(9)).toHaveAccessibleName(/Previsto: Direito 1h, Português 1h/)
  await expect(page.getByText(/cabem 28h00 das 30h00 que faltam/)).toBeVisible()

  // Folga na quarta; estudar nela continua possível.
  await dia(10).click()
  await page.getByRole('button', { name: 'Marcar folga' }).click()
  const janela = page.getByRole('dialog')
  await janela.getByRole('button', { name: 'Desfazer folga' }).click()
  await expect(janela.getByText('Previsto', { exact: true })).toBeVisible()
  await janela.getByRole('button', { name: 'Marcar folga' }).click()
  await expect(janela.getByText('Folga marcada.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dia(10)).toHaveAccessibleName(/Folga/)
  await expect(page.getByText(/cabem 26h00 das 30h00 que faltam/)).toBeVisible()
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00.000Z'))
  await page.goto('./#/')
  await page.reload()
  await expect(page.getByText(/Hoje é folga no seu calendário/)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Começar: / }).first()).toBeEnabled()
})
