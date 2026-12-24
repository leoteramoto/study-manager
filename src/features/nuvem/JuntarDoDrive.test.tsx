// "Juntar com outro aparelho" (RN54 a RN61), com o destino falso do Drive.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/db/banco'
import { dbNuvem } from '@/db/bancoNuvem'
import { gerarBackupValidado } from '@/db/backupRepositorio'
import { garantirConfiguracoesPadrao } from '@/db/configuracoesRepositorio'
import {
  garantirAparelho,
  obterEstadoNuvem,
  registrarConexaoNuvem,
  registrarSuspensaoNuvem,
} from '@/db/nuvemRepositorio'
import { popularDadosDeTeste } from '@/db/seedDesenvolvimento'
import {
  type Aparelho,
  appPropertiesDoBackup,
  MENSAGEM_SUSPENSAO,
  nomeArquivoNuvem,
} from '@/domain/backupNuvem'
import { TEXTO_JUNTAR_NO_OUTRO } from '@/features/backup/textosRestauracao'
import { avisarRestauracao } from '@/lib/canalRestauracao'
import { baixarArquivo } from '@/lib/download'
import { OUTRO_APARELHO } from '@/test/aparelho'
import { ComNuvem } from '@/test/ComNuvem'
import { criarNuvemFalsa } from '@/test/nuvemFalsa'
import type { OrquestradorNuvem } from './orquestrador'
import { SecaoGoogleDrive } from './SecaoGoogleDrive'

vi.mock('@/lib/download', () => ({ baixarArquivo: vi.fn() }))
vi.mock('@/lib/canalRestauracao', () => ({ avisarRestauracao: vi.fn() }))

const AGORA = new Date('2026-11-22T15:00:00.000Z')
const RESUMO = {
  exportadoEm: AGORA.toISOString(),
  objetivos: 2,
  materias: 5,
  registros: 9,
  registrosExcluidos: 1,
}

let orquestrador: OrquestradorNuvem | null = null
let conteudoDoOutro = ''
let registrosAntes = 0

beforeEach(async () => {
  vi.clearAllMocks()
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
  await db.configuracoes.update('app', { fusoHorario: 'America/Sao_Paulo' })
  await popularDadosDeTeste(AGORA)
  registrosAntes = await db.registros.count()
  // O outro aparelho tem os mesmos dados e um estudo a mais.
  const [algum] = await db.registros.toArray()
  if (!algum) throw new Error('seed sem registros')
  const id = crypto.randomUUID()
  await db.registros.add({ ...algum, id, excluidoEm: null })
  conteudoDoOutro = (await gerarBackupValidado(AGORA)).arquivo.conteudo
  await db.registros.delete(id)
  await dbNuvem.delete()
  await dbNuvem.open()
})

afterEach(async () => {
  orquestrador?.encerrar()
  await orquestrador?.concluirPendentes()
  orquestrador = null
  db.close()
  dbNuvem.close()
})

/** Conectado, com token, com backups dos aparelhos informados no Drive. */
async function montar(aparelhos: readonly Aparelho[] = [OUTRO_APARELHO]) {
  const nuvem = criarNuvemFalsa()
  orquestrador = nuvem.orquestrador
  nuvem.destino.definirToken(true)
  const pasta = await nuvem.destino.garantirPasta(null)
  const este = await garantirAparelho()
  for (const aparelho of [...aparelhos, este]) {
    nuvem.destino.semear(
      pasta,
      nomeArquivoNuvem('2026-11-22', aparelho),
      appPropertiesDoBackup('2026-11-22', RESUMO, aparelho),
      conteudoDoOutro,
    )
  }
  await registrarConexaoNuvem({ email: 'pessoa@example.com', pastaId: pasta, referenciaDrive: 50 })
  await registrarSuspensaoNuvem()
  render(
    <ComNuvem orquestrador={nuvem.orquestrador}>
      <SecaoGoogleDrive />
    </ComNuvem>,
  )
  await screen.findByText(MENSAGEM_SUSPENSAO)
  return { ...nuvem, pasta, este }
}

async function abrirLista() {
  await userEvent.click(screen.getByRole('button', { name: 'Juntar com outro aparelho' }))
  return screen.findByRole('dialog', { name: 'Juntar com outro aparelho' })
}

async function escolherTrabalho() {
  const lista = await abrirLista()
  await userEvent.click(within(lista).getByRole('button', { name: /^Juntar com Trabalho/ }))
}

it('mostra só os outros aparelhos, pelo nome', async () => {
  await montar([OUTRO_APARELHO, { id: 'cccccccc-3333-4333-8333-333333333333', nome: null }])
  const itens = within(await abrirLista()).getAllByRole('listitem')
  expect(itens).toHaveLength(2)
  expect(itens.map((item) => item.textContent).join()).toContain('Trabalho')
  expect(itens.map((item) => item.textContent).join()).toContain('Aparelho sem nome')
})

it('sem outro aparelho, explica o que fazer', async () => {
  await montar([])
  expect(await abrirLista()).toHaveTextContent('Nenhum outro aparelho enviou backups')
})

it('junta: prévia, cópia obrigatória, soma, sem recarregar, e envia só o arquivo daqui', async () => {
  const { destino, pasta, este } = await montar()
  await escolherTrabalho()

  const dialogo = await screen.findByRole('alertdialog', { name: 'Juntar com este backup?' })
  expect(dialogo).toHaveTextContent('Registros novos1')
  expect(dialogo).not.toHaveTextContent('Matérias novas')
  const juntar = within(dialogo).getByRole('button', { name: 'Juntar dados' })
  expect(juntar).toBeDisabled()
  await userEvent.click(
    within(dialogo).getByRole('button', { name: 'Baixar cópia dos dados atuais' }),
  )
  await waitFor(() => {
    expect(juntar).toBeEnabled()
  })
  expect(vi.mocked(baixarArquivo).mock.calls[0]?.[0]).toMatch(/^study-manager-antes-da-juncao-/)
  expect(await db.registros.count()).toBe(registrosAntes)
  await userEvent.click(juntar)

  const sucesso = await screen.findByRole('alertdialog', { name: 'Dados juntados' })
  expect(sucesso).toHaveTextContent(TEXTO_JUNTAR_NO_OUTRO)
  expect(await db.registros.count()).toBe(registrosAntes + 1)
  expect(avisarRestauracao).not.toHaveBeenCalled()

  // A suspensão saiu e o resultado foi enviado, sem tocar no arquivo do outro.
  await waitFor(async () => {
    expect(await obterEstadoNuvem()).toMatchObject({
      situacao: 'ok',
      motivoErro: null,
      registrosUltimoEnvio: registrosAntes + 1,
    })
  })
  const conteudos = (id: string) =>
    destino
      .doApp(pasta)
      .filter((a) => a.meta.appProperties?.aparelho === id)
      .map((a) => a.conteudo)
  expect(conteudos(OUTRO_APARELHO.id)).toEqual([conteudoDoOutro])
  expect(conteudos(este.id).at(-1)).not.toBe(conteudoDoOutro)

  await userEvent.click(within(sucesso).getByRole('button', { name: 'Concluir' }))
  await waitFor(() => {
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  // De novo, com o mesmo backup: nada a fazer.
  await escolherTrabalho()
  const nada = await screen.findByRole('alertdialog', { name: 'Nada novo para juntar' })
  await userEvent.click(within(nada).getByRole('button', { name: 'Fechar' }))
  expect(await db.registros.count()).toBe(registrosAntes + 1)
})

it('cancelar não muda nada', async () => {
  await montar()
  await escolherTrabalho()
  const dialogo = await screen.findByRole('alertdialog', { name: 'Juntar com este backup?' })
  await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
  expect(await db.registros.count()).toBe(registrosAntes)
  expect((await obterEstadoNuvem()).motivoErro).toBe('suspenso')
})

it('nome do aparelho: grava ao sair do campo; Esc desfaz', async () => {
  await montar()
  const campo = screen.getByLabelText('Nome deste aparelho')
  await userEvent.type(campo, 'Casa{Enter}')
  await waitFor(async () => {
    expect((await obterEstadoNuvem()).nomeAparelho).toBe('Casa')
  })
  await waitFor(() => {
    expect(campo).toHaveValue('Casa')
  })
  await userEvent.type(campo, ' nova{Escape}')
  expect(campo).toHaveValue('Casa')
  await userEvent.tab()
  expect((await obterEstadoNuvem()).nomeAparelho).toBe('Casa')
})
