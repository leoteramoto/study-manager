import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const T = '2026-12-20T12:00:00.000Z'
const OBJETIVO = '11111111-1111-4111-8111-111111111111'
const MATERIA = '22222222-2222-4222-8222-222222222222'
const REGISTRO = '33333333-3333-4333-8333-333333333333'

/** Banco como a versão anterior do app o deixava (formato 1; o Dexie grava versão × 10). */
async function criarBancoAntigo(page: Page) {
  // Página da mesma origem que não abre o banco.
  await page.goto('./tema.js')
  await page.evaluate(
    async ({ T, OBJETIVO, MATERIA, REGISTRO }) => {
      await new Promise<void>((resolve, reject) => {
        const pedido = indexedDB.open('study-manager', 10)
        pedido.onerror = () => {
          reject(new Error('não abriu'))
        }
        pedido.onupgradeneeded = () => {
          const banco = pedido.result
          const objetivos = banco.createObjectStore('objetivos', { keyPath: 'id' })
          objetivos.createIndex('sigla', 'sigla', { unique: true })
          objetivos.createIndex('ordem', 'ordem')
          const materias = banco.createObjectStore('materias', { keyPath: 'id' })
          materias.createIndex('codigo', 'codigo', { unique: true })
          materias.createIndex('objetivoId', 'objetivoId')
          materias.createIndex('[objetivoId+ordem]', ['objetivoId', 'ordem'])
          const planejamento = banco.createObjectStore('planejamento', { keyPath: 'materiaId' })
          const registros = banco.createObjectStore('registros', { keyPath: 'id' })
          registros.createIndex('data', 'data')
          registros.createIndex('materiaId', 'materiaId')
          registros.createIndex('[materiaId+data]', ['materiaId', 'data'])
          banco.createObjectStore('sessaoAtiva', { keyPath: 'id' })
          const configuracoes = banco.createObjectStore('configuracoes', { keyPath: 'id' })
          const datas = { criadoEm: T, atualizadoEm: T }
          objetivos.add({
            id: OBJETIVO,
            nome: 'ANPD',
            sigla: 'ANPD',
            ordem: 1,
            ativo: true,
            ...datas,
          })
          materias.add({
            id: MATERIA,
            objetivoId: OBJETIVO,
            nome: 'Português',
            codigo: 'Português-ANPD',
            descricao: null,
            cor: '#4f46e5',
            ordem: 1,
            ativo: true,
            ...datas,
          })
          planejamento.add({ materiaId: MATERIA, peso: 1, adicionadoEm: T })
          registros.add({
            id: REGISTRO,
            materiaId: MATERIA,
            objetivoId: OBJETIVO,
            data: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(),
            inicio: null,
            fim: null,
            duracaoSeg: 5400,
            duracaoPlanejadaMin: null,
            origem: 'manual',
            tipoEncerramento: 'manual',
            excluidoEm: null,
            ...datas,
          })
          configuracoes.add({
            id: 'app',
            metaMensalHoras: 10,
            fusoHorario: 'America/Sao_Paulo',
            somAtivo: true,
            somId: 'sino',
            volume: 0.7,
            notificacoesAtivas: false,
            ultimoBackupEm: null,
            schemaVersion: 1,
          })
        }
        pedido.onsuccess = () => {
          pedido.result.close()
          resolve()
        }
      })
    },
    { T, OBJETIVO, MATERIA, REGISTRO },
  )
}

const versaoDoBanco = (page: Page) =>
  page.evaluate(
    async () => (await indexedDB.databases()).find((b) => b.name === 'study-manager')?.version,
  )

test('RN97: pede a cópia antes de converter e mantém os dados', async ({ page, context }) => {
  await criarBancoAntigo(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { name: /guarde uma cópia/ })).toBeVisible()
  const atualizar = page.getByRole('button', { name: 'Atualizar dados' })
  await expect(atualizar).toBeDisabled()
  expect(await versaoDoBanco(page)).toBe(10)

  // Outra aba, também esperando a conversão, recarrega sozinha depois dela.
  const outra = await context.newPage()
  await outra.goto('./')
  await expect(outra.getByRole('button', { name: 'Atualizar dados' })).toBeVisible()

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Baixar cópia dos dados atuais' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^study-manager-antes-da-atualizacao-.*\.json$/)
  const copia = JSON.parse(await readFile(await download.path(), 'utf8')) as object
  expect(copia).toMatchObject({ schemaVersion: 1, dados: { registros: [{ id: REGISTRO }] } })

  await atualizar.click()
  const linha = page.getByRole('row').filter({ hasText: 'Português ANPD' })
  await expect(linha).toContainText('1h30')
  await expect(linha).toContainText('10h00')
  expect(await versaoDoBanco(page)).toBe(20)
  await expect(outra.getByRole('heading', { level: 1, name: 'Principal' })).toBeVisible()

  // Na próxima abertura, o app abre direto.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Principal' })).toBeVisible()
})
