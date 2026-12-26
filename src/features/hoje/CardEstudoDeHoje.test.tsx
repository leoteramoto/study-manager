import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/banco'
import {
  ajustarDia,
  definirMetaMensal,
  definirMinutosPorDia,
  definirRitmo,
  garantirConfiguracoesPadrao,
} from '@/db/configuracoesRepositorio'
import { criarMateria } from '@/db/materiasRepositorio'
import { criarObjetivo, definirConcurso } from '@/db/objetivosRepositorio'
import { alterarPeso, definirPlanejamento } from '@/db/planejamentoRepositorio'
import { lancarManual } from '@/db/registrosRepositorio'
import { iniciarSessao, obterSessao } from '@/db/sessaoRepositorio'
import { criarTopico, marcarTeoria } from '@/db/topicosRepositorio'
import { renderizarComCronometro } from '@/test/comCronometro'
import { PaginaHoje } from './PaginaHoje'

// Segunda-feira, 8 de fevereiro de 2027: faltam 21 dias no mês.
const AGORA = new Date('2027-02-08T12:00:00.000Z')

beforeEach(async () => {
  localStorage.clear()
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

/** A com 6 h, B e C com 3 h, sem nada estudado no mês. */
async function cenario() {
  const { id: objetivoId } = await criarObjetivo({ nome: 'ANPD', sigla: 'ANPD' })
  const criar = async (nome: string) =>
    (await criarMateria(objetivoId, { nome, descricao: '', cor: '#4f46e5' })).id
  const [a, b, c] = [await criar('Direito'), await criar('Português'), await criar('Redes')]
  await definirPlanejamento([a, b, c])
  await alterarPeso(a, 2)
  await definirMetaMensal(12)
  return { objetivoId, a, b, c }
}

const estudos = async () =>
  within(await screen.findByRole('list', { name: 'Estudos de hoje' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)

describe('sem calendário: sugestões pelo ritmo', () => {
  it('Equilibrado: 2h, 1h e 1h na semana; estudar muda o que falta', async () => {
    const { a } = await cenario()
    renderizarComCronometro(<PaginaHoje />)
    const antes = await estudos()
    expect(antes[0]).toContain('Direito Faltam 2h00 nesta semana')
    expect(antes[1]).toContain('Português Faltam 1h00 nesta semana')
    await lancarManual({ data: '2027-02-08', minutos: 90, materiaId: a })
    // A tem 75% da parte cumprida: vai para o fim da fila.
    await waitFor(async () => {
      expect((await estudos()).at(-1)).toContain('Direito Faltam 0h30 nesta semana')
    })
  })

  it('Uma por vez: só a primeira, com a semana toda', async () => {
    await cenario()
    await definirRitmo('umaPorVez')
    renderizarComCronometro(<PaginaHoje />)
    const lista = await estudos()
    expect(lista).toHaveLength(1)
    expect(lista[0]).toContain('Direito Faltam 4h00 nesta semana')
  })

  it('Alternar: olha o histórico inteiro', async () => {
    const { a, b, c } = await cenario()
    await lancarManual({ data: '2026-12-20', minutos: 30, materiaId: a })
    await lancarManual({ data: '2027-01-20', minutos: 30, materiaId: c })
    await lancarManual({ data: '2027-01-10', minutos: 30, materiaId: b })
    await definirRitmo('alternar')
    renderizarComCronometro(<PaginaHoje />)
    await waitFor(async () => {
      const nomes = (await estudos()).map((texto) => /Direito|Português|Redes/.exec(texto)?.[0])
      expect(nomes).toEqual(['Direito', 'Português', 'Redes'])
    })
  })

  it('mostra três e o resto a pedido', async () => {
    const { objetivoId } = await cenario()
    await criarMateria(objetivoId, { nome: 'Inglês', descricao: '', cor: '#4f46e5' }, true)
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)
    expect(await estudos()).toHaveLength(3)
    await usuario.click(screen.getByRole('button', { name: 'Mostrar mais 1' }))
    expect(await estudos()).toHaveLength(4)
  })

  it('revisão atrasada vem primeiro; marca como revisada e conta as de fora do mês', async () => {
    const { b, c } = await cenario()
    const crase = await criarTopico(b, { titulo: 'Crase', codigo: '', prioridade: null })
    const tcp = await criarTopico(c, { titulo: 'TCP', codigo: '', prioridade: null })
    await marcarTeoria(crase.id, '2027-02-01')
    await marcarTeoria(tcp.id, '2027-02-01')
    await definirPlanejamento([b])
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)
    const primeira = (await estudos())[0]
    expect(primeira).toContain('Revisão atrasada 6 dias (venceu em 02/02/2027)')
    expect(primeira).toContain('Revisar: Crase')
    expect(screen.getByText(/Mais 1 revisão de matérias fora do mês/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Revisei hoje: Crase' }))
    await waitFor(async () => {
      expect((await estudos())[0]).not.toContain('Revisar')
    })
  })

  it('prova que já passou: sugere atualizar', async () => {
    const { objetivoId } = await cenario()
    await definirConcurso(objetivoId, { dataProva: '2027-02-07', descontoPorErro: null })
    renderizarComCronometro(<PaginaHoje />)
    expect(await screen.findByText(/A prova de ANPD foi em 07\/02\/2027/)).toBeInTheDocument()
  })

  it('sem meta, com estudos no mês: o guia pede a meta sem esconder o resto', async () => {
    const { a } = await cenario()
    await lancarManual({ data: '2027-02-08', minutos: 30, materiaId: a })
    await db.configuracoes.update('app', { metaMensalHoras: null })
    renderizarComCronometro(<PaginaHoje />)
    expect(await screen.findByText('Passo 2 de 2')).toBeInTheDocument()
    expect(screen.getByText(/Defina a meta do mês para ver/)).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('"Começar" inicia o cronômetro com os minutos do campo (RN79)', async () => {
    const { a } = await cenario()
    await criarTopico(a, { titulo: 'LGPD', codigo: '', prioridade: null })
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)
    expect(await estudos()).toHaveLength(3)
    expect(screen.getByLabelText('Matéria')).toHaveValue('')
    await usuario.click(await screen.findByRole('button', { name: 'Marcar como visto: LGPD' }))
    await waitFor(async () => {
      expect(await db.marcacoes.toArray()).toMatchObject([{ tipo: 'teoria', data: '2027-02-08' }])
    })
    await usuario.click(screen.getByRole('button', { name: 'Começar: Direito-ANPD' }))
    await waitFor(async () => {
      expect(await obterSessao()).toMatchObject({ materiaId: a, duracaoPlanejadaMin: 60 })
    })
  })

  it('com sessão aberta, "Começar" fica bloqueado', async () => {
    const { b } = await cenario()
    await iniciarSessao(b, 60)
    renderizarComCronometro(<PaginaHoje />)
    // O diálogo de recuperação pode abrir por cima e esconder a lista dos leitores de tela.
    const comecar = { name: 'Começar: Direito-ANPD', hidden: true }
    await waitFor(() => {
      expect(screen.getByRole('button', comecar)).toBeDisabled()
    })
  })
})

describe('com calendário (RN105)', () => {
  it('mostra o dia, começa com os minutos previstos e não muda o campo', async () => {
    const { a, b } = await cenario()
    await definirMinutosPorDia([90, 90, 90, 90, 90, 0, 0])
    const crase = await criarTopico(b, { titulo: 'Crase', codigo: '', prioridade: null })
    await marcarTeoria(crase.id, '2027-02-07')
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)
    expect(await screen.findByText('Faltam 1h30 para fechar o dia.')).toBeInTheDocument()
    const lista = await estudos()
    expect(lista[0]).toContain('20min · revisão vence hoje')
    expect(lista[1]).toContain('Direito 1h10')
    await usuario.click(screen.getByRole('button', { name: 'Começar: Direito-ANPD' }))
    await waitFor(async () => {
      expect(await obterSessao()).toMatchObject({ materiaId: a, duracaoPlanejadaMin: 70 })
    })
    expect(localStorage.getItem('study-manager:ultimaDuracaoMin')).toBeNull()
  })

  it('dia cumprido e folga têm recado próprio, e as sugestões continuam', async () => {
    const { a } = await cenario()
    await definirMinutosPorDia([60, 60, 60, 60, 60, 0, 0])
    await lancarManual({ data: '2027-02-08', minutos: 60, materiaId: a })
    renderizarComCronometro(<PaginaHoje />)
    expect(await screen.findByText(/Plano de hoje cumprido/)).toBeInTheDocument()
    expect((await estudos()).length).toBeGreaterThan(0)
    await ajustarDia('2027-02-08', 0)
    expect(await screen.findByText(/Hoje é folga no seu calendário/)).toBeInTheDocument()
  })
})
