import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/banco'
import {
  definirMetaMensal,
  definirRitmo,
  garantirConfiguracoesPadrao,
} from '@/db/configuracoesRepositorio'
import { criarMateria } from '@/db/materiasRepositorio'
import { criarObjetivo, definirConcurso } from '@/db/objetivosRepositorio'
import { alterarPeso, definirPlanejamento } from '@/db/planejamentoRepositorio'
import { lancarManual } from '@/db/registrosRepositorio'
import { iniciarSessao, obterSessao } from '@/db/sessaoRepositorio'
import { criarTopico, marcarTeoria } from '@/db/topicosRepositorio'
import { PaginaPrincipal } from '@/features/principal/PaginaPrincipal'
import { renderizarComCronometro } from '@/test/comCronometro'
import { PaginaPlano } from './PaginaPlano'

// Segunda-feira, 8 de fevereiro de 2027: faltam 21 dias no mês.
const AGORA = new Date('2027-02-08T12:00:00.000Z')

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

const semana = async () =>
  within(await screen.findByRole('list', { name: 'Matérias da semana' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)
const sugeridas = async () =>
  within(await screen.findByRole('list', { name: 'Sugestões de estudo' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)

describe('Plano', () => {
  it('Equilibrado: 2h, 1h e 1h; estudar muda o que falta', async () => {
    const { a } = await cenario()
    renderizarComCronometro(<PaginaPlano />)
    expect(await screen.findByText(/Semana de 08\/02\/2027 a 14\/02\/2027/)).toBeInTheDocument()
    const linhas = await semana()
    expect(linhas[0]).toContain('0h00 de 2h00')
    expect(linhas[1]).toContain('0h00 de 1h00')
    await lancarManual({ data: '2027-02-08', minutos: 90, materiaId: a })
    await waitFor(async () => {
      expect((await semana())[0]).toContain('faltam 0h30')
    })
    // A tem 75% da cota cumprida: vai para o fim da fila.
    expect((await sugeridas()).at(-1)).toContain('Direito')
  })

  it('Uma por vez: tudo na primeira; as outras ficam na fila', async () => {
    await cenario()
    await definirRitmo('umaPorVez')
    renderizarComCronometro(<PaginaPlano />)
    const linhas = await semana()
    expect(linhas[0]).toContain('0h00 de 4h00')
    expect(linhas[1]).toContain('Na fila')
    expect(await sugeridas()).toHaveLength(1)
  })

  it('Alternar: olha o histórico inteiro', async () => {
    const { a, b, c } = await cenario()
    await lancarManual({ data: '2026-12-20', minutos: 30, materiaId: a })
    await lancarManual({ data: '2027-01-20', minutos: 30, materiaId: c })
    await lancarManual({ data: '2027-01-10', minutos: 30, materiaId: b })
    await definirRitmo('alternar')
    renderizarComCronometro(<PaginaPlano />)
    await waitFor(async () => {
      const nomes = (await sugeridas()).map((texto) => /Direito|Português|Redes/.exec(texto)?.[0])
      expect(nomes).toEqual(['Direito', 'Português', 'Redes'])
    })
  })

  it('revisões de hoje: marca como revisado e conta as de fora do plano', async () => {
    const { b, c } = await cenario()
    const crase = await criarTopico(b, { titulo: 'Crase', codigo: '', prioridade: null })
    const tcp = await criarTopico(c, { titulo: 'TCP', codigo: '', prioridade: null })
    await marcarTeoria(crase.id, '2027-02-01')
    await marcarTeoria(tcp.id, '2027-02-01')
    await definirPlanejamento([b])
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaPlano />)
    const lista = await screen.findByRole('list', { name: 'Revisões de hoje' })
    expect(lista).toHaveTextContent('1ª revisão, atrasada 6 dias (venceu em 02/02/2027)')
    expect(screen.getByText(/Mais 1 revisão de matérias fora/)).toBeInTheDocument()
    expect((await sugeridas())[0]).toContain('Revisar: Crase')
    await usuario.click(within(lista).getByRole('button', { name: 'Revisei hoje: Crase' }))
    expect(await screen.findByText(/Nenhuma revisão para hoje/)).toBeInTheDocument()
  })

  it('sem meta: explica o que falta; prova que já passou: sugere atualizar', async () => {
    const { objetivoId } = await cenario()
    await db.configuracoes.update('app', { metaMensalHoras: null })
    await definirConcurso(objetivoId, { dataProva: '2027-02-07', descontoPorErro: null })
    renderizarComCronometro(<PaginaPlano />)
    expect(await screen.findByText(/A prova de ANPD foi em 07\/02\/2027/)).toBeInTheDocument()
    expect(screen.getAllByText(/Defina a meta mensal/)).toHaveLength(2)
  })
})

describe('O que estudar agora, na Principal', () => {
  it('"Estudar esta" inicia o cronômetro sem escolher matéria antes (RN79)', async () => {
    const { a } = await cenario()
    await criarTopico(a, { titulo: 'LGPD', codigo: '', prioridade: null })
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaPrincipal />)
    expect(await sugeridas()).toHaveLength(3)
    expect(screen.getByLabelText('Matéria')).toHaveValue('')
    await usuario.click(screen.getByRole('button', { name: 'Marcar como visto: LGPD' }))
    await waitFor(async () => {
      expect(await db.marcacoes.toArray()).toMatchObject([{ tipo: 'teoria', data: '2027-02-08' }])
    })
    await usuario.click(screen.getByRole('button', { name: 'Estudar esta: Direito-ANPD' }))
    await waitFor(async () => {
      expect(await obterSessao()).toMatchObject({ materiaId: a, duracaoPlanejadaMin: 60 })
    })
  })

  it('com sessão aberta, "Estudar esta" fica bloqueado', async () => {
    const { b } = await cenario()
    await iniciarSessao(b, 60)
    renderizarComCronometro(<PaginaPrincipal />)
    await sugeridas()
    expect(screen.getByRole('button', { name: 'Estudar esta: Direito-ANPD' })).toBeDisabled()
  })
})
