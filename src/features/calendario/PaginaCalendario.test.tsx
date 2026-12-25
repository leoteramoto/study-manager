import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/banco'
import {
  definirMetaMensal,
  definirMinutosPorDia,
  garantirConfiguracoesPadrao,
} from '@/db/configuracoesRepositorio'
import { criarMateria } from '@/db/materiasRepositorio'
import { criarObjetivo } from '@/db/objetivosRepositorio'
import { lancarManual } from '@/db/registrosRepositorio'
import { criarTopico, marcarTeoria } from '@/db/topicosRepositorio'
import { renderizarComCronometro } from '@/test/comCronometro'
import { PaginaCalendario } from './PaginaCalendario'

// Quarta-feira, 24 de fevereiro de 2027: a última semana do mês, de 22 a 28.
const AGORA = new Date('2027-02-24T12:00:00.000Z')

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: AGORA })
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
  await db.configuracoes.update('app', { fusoHorario: 'America/Sao_Paulo' })
})

afterEach(() => {
  vi.useRealTimers()
  db.close()
})

async function cenario(meta = 6) {
  const pf = await criarObjetivo(
    { nome: 'Polícia Federal', sigla: 'PF' },
    { dataProva: '2027-03-14', descontoPorErro: null },
  )
  const criar = async (nome: string) =>
    (await criarMateria(pf.id, { nome, descricao: '', cor: '#4f46e5' }, true)).id
  const [direito, redes] = [await criar('Direito'), await criar('Redes')]
  await definirMetaMensal(meta)
  await definirMinutosPorDia([120, 120, 120, 120, 120, 0, 0])
  return { direito, redes }
}

const dia = (nome: RegExp) => screen.findByRole('button', { name: nome })

describe('calendário (RN99 a RN104)', () => {
  it('sem horas, explica e monta a partir delas', async () => {
    await cenario()
    await definirMinutosPorDia(null)
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaCalendario />)
    await usuario.click(await screen.findByRole('button', { name: 'Montar meu calendário' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('pelo menos um dia')
    await usuario.type(screen.getByLabelText('Quarta'), '2')
    await usuario.click(screen.getByRole('button', { name: 'Montar meu calendário' }))
    expect(await dia(/24 de fevereiro\. Previsto: Direito 1h, Redes 1h/)).toHaveAttribute(
      'aria-current',
      'date',
    )
  })

  it('mostra o estudado, o previsto e a folga; estudar refaz os dias seguintes', async () => {
    const { direito } = await cenario()
    await lancarManual({ data: '2027-02-22', minutos: 45, materiaId: direito })
    renderizarComCronometro(<PaginaCalendario />)
    expect(await dia(/22 de fevereiro\. Estudado: Direito 45min/)).toBeInTheDocument()
    expect(await dia(/23 de fevereiro\. Nada neste dia/)).toBeInTheDocument()
    expect(await dia(/27 de fevereiro\. Sem estudo/)).toBeInTheDocument()
    const sexta = await dia(/26 de fevereiro/)
    const antes = sexta.textContent
    await lancarManual({ data: '2027-02-24', minutos: 180, materiaId: direito })
    await waitFor(() => {
      expect(sexta.textContent).not.toBe(antes)
    })
    expect(await dia(/24 de fevereiro\. Estudado: Direito 3h$/)).toBeInTheDocument()
  })

  it('marca folga num dia, avisa o que não cabe e volta ao padrão', async () => {
    await cenario()
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaCalendario />)
    await usuario.click(await dia(/25 de fevereiro/))
    await usuario.click(screen.getByRole('button', { name: 'Marcar folga' }))
    expect(await dia(/25 de fevereiro\. Sem estudo/)).toBeInTheDocument()
    expect(screen.getByText(/cabem 4h00 das 6h00 que faltam/)).toBeInTheDocument()

    await usuario.click(await dia(/25 de fevereiro/))
    const dialogo = await screen.findByRole('dialog', { name: /25 de fevereiro/ })
    await usuario.type(within(dialogo).getByLabelText('Horas só neste dia'), 'muitas')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('como 2, 1,5 ou 1h30')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Voltar ao padrão (2h)' }))
    expect(await dia(/25 de fevereiro\. Previsto/)).toBeInTheDocument()
    expect(screen.queryByText(/que faltam para a meta/)).not.toBeInTheDocument()
  })

  it('o detalhe do dia traz os tópicos a revisar', async () => {
    const { redes } = await cenario()
    const tcp = await criarTopico(redes, { titulo: 'TCP', codigo: '', prioridade: null })
    await marcarTeoria(tcp.id, '2027-02-24')
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaCalendario />)
    await usuario.click(await dia(/25 de fevereiro/))
    expect(await screen.findByText('Revisar: TCP')).toBeInTheDocument()
  })

  it('mês: navega até o fim do próximo, mostra a prova e volta para hoje', async () => {
    await cenario(40)
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaCalendario />)
    await usuario.click(await screen.findByRole('button', { name: 'Mês' }))
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('fevereiro de 2027')
    await usuario.click(screen.getByRole('button', { name: 'Próximo mês' }))
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('março de 2027')
    expect(await dia(/14 de março\. Prova PF/)).toBeInTheDocument()
    expect(await dia(/12 de março\. Previsto/)).toBeInTheDocument()
    expect(await dia(/15 de março\. Nada neste dia/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeDisabled()
    await usuario.click(screen.getByRole('button', { name: 'Voltar para hoje' }))
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('fevereiro de 2027')
  })

  it('muda as horas da semana e deixa de usar o calendário', async () => {
    await cenario()
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaCalendario />)
    await usuario.click(await screen.findByRole('button', { name: 'Meus dias e horas' }))
    const quarta = await screen.findByLabelText('Quarta')
    expect(quarta).toHaveValue('2h')
    await usuario.clear(quarta)
    await usuario.type(quarta, '1h{Enter}')
    await waitFor(async () => {
      expect((await db.configuracoes.get('app'))?.minutosPorDia?.[2]).toBe(60)
    })
    await usuario.click(await screen.findByRole('button', { name: 'Meus dias e horas' }))
    await usuario.click(await screen.findByRole('button', { name: 'Parar de usar o calendário' }))
    expect(await screen.findByRole('button', { name: 'Montar meu calendário' })).toBeInTheDocument()
  })
})
