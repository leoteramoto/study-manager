import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/banco'
import { definirMetaMensal, garantirConfiguracoesPadrao } from '@/db/configuracoesRepositorio'
import { criarMateria } from '@/db/materiasRepositorio'
import { criarObjetivo } from '@/db/objetivosRepositorio'
import { alterarPeso, definirPlanejamento } from '@/db/planejamentoRepositorio'
import type { Materia, Registro } from '@/db/tipos'
import { iniciarSessao, obterSessao } from '@/db/sessaoRepositorio'
import { renderizarComCronometro } from '@/test/comCronometro'
import { criarLiderancaManual } from '@/features/cronometro/motor/lideranca'
import { PaginaHoje } from './PaginaHoje'

const H = 3600

beforeEach(async () => {
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
  await db.configuracoes.update('app', { fusoHorario: 'America/Sao_Paulo' })
})

afterEach(() => {
  vi.useRealTimers()
  db.close()
})

function registro(materia: Materia, data: string, duracaoSeg: number): Registro {
  const agora = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    materiaId: materia.id,
    objetivoId: materia.objetivoId,
    data,
    inicio: null,
    fim: null,
    duracaoSeg,
    duracaoPlanejadaMin: null,
    origem: 'manual',
    tipoEncerramento: 'manual',
    excluidoEm: null,
    criadoEm: agora,
    atualizadoEm: agora,
  }
}

async function cenario() {
  const pf = await criarObjetivo({ nome: 'Polícia Federal', sigla: 'PF' })
  const cf = await criarObjetivo({ nome: 'Carreira Fiscal', sigla: 'CF' })
  const mat = await criarMateria(pf.id, { nome: 'Matemática', descricao: '', cor: '#4f46e5' })
  const dir = await criarMateria(pf.id, { nome: 'Direito', descricao: '', cor: '#2563eb' })
  const port = await criarMateria(cf.id, { nome: 'Português', descricao: '', cor: '#0891b2' })
  await criarMateria(cf.id, { nome: 'Contabilidade', descricao: '', cor: '#16a34a' })
  return { pf, cf, mat, dir, port }
}

async function findByTextNaTabela(texto: string): Promise<HTMLElement> {
  return within(await screen.findByRole('table')).findByText(texto)
}

/** Linha da matéria, achada pelo botão que leva o código dela. */
function buscarLinha(codigo: string): HTMLElement | null {
  return screen.queryByRole('button', { name: `Estudar ${codigo} agora` })?.closest('tr') ?? null
}

function linhaDe(codigo: string): HTMLElement {
  const linha = buscarLinha(codigo)
  if (!linha) throw new Error(`Linha de ${codigo} não encontrada`)
  return linha
}

async function esperarLinha(codigo: string): Promise<HTMLElement> {
  return waitFor(() => linhaDe(codigo))
}

function celulas(codigo: string): string[] {
  return within(linhaDe(codigo))
    .getAllByRole('cell')
    .map((c) => c.textContent)
}

describe('PaginaHoje', () => {
  it('app vazio: o guia cria as matérias, sugere a meta e monta o dia (RN106)', async () => {
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)
    await usuario.type(await screen.findByLabelText('Concurso ou objetivo'), 'Polícia Federal')
    await usuario.type(screen.getByLabelText('Sigla'), 'pf')
    await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Escreva pelo menos uma matéria.')
    expect(await db.objetivos.count()).toBe(0)
    await usuario.type(
      screen.getByLabelText('Matérias, uma por linha'),
      'Português{Enter}Direito{Enter}{Enter}português',
    )
    await usuario.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Passo 2 de 2')).toBeInTheDocument()
    expect((await db.materias.toArray()).map((m) => m.codigo).sort()).toEqual([
      'Direito-PF',
      'Português-PF',
    ])
    expect(await db.planejamento.count()).toBe(2)
    for (const dia of ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']) {
      await usuario.type(screen.getByLabelText(dia), '1h30')
    }
    // 10h30 por semana × 52 ÷ 12 = 45,5.
    expect(screen.getByLabelText('Meta do mês (horas)')).toHaveValue('45')
    await usuario.click(screen.getByRole('button', { name: 'Começar a usar' }))

    const lista = await screen.findByRole('list', { name: 'Estudos de hoje' })
    expect(screen.getByText('Faltam 1h30 para fechar o dia.')).toBeInTheDocument()
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2)
    expect(await db.configuracoes.get('app')).toMatchObject({
      metaMensalHoras: 45,
      minutosPorDia: Array<number>(7).fill(90),
    })
  })

  it('guia: horas inválidas são recusadas, e só a meta também serve', async () => {
    await cenario()
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)
    await usuario.click(await screen.findByRole('button', { name: 'Começar a usar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe as horas de algum dia')
    await usuario.type(screen.getByLabelText('Segunda'), 'duas')
    await usuario.click(screen.getByRole('button', { name: 'Começar a usar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('como 2, 1,5 ou 1h30')
    await usuario.clear(screen.getByLabelText('Segunda'))
    await usuario.type(screen.getByLabelText('Meta do mês (horas)'), '40')
    await usuario.click(screen.getByRole('button', { name: 'Começar a usar' }))
    expect(await screen.findByText(/Nenhuma matéria neste mês/)).toBeInTheDocument()
    expect(await db.configuracoes.get('app')).toMatchObject({
      metaMensalHoras: 40,
      minutosPorDia: null,
    })
  })

  it('com meta e planejamento vazio calcula % e restante com todo o tempo do mês', async () => {
    const { mat } = await cenario()
    await definirMetaMensal(100)
    await db.registros.add(registro(mat, hojeEmBrasilia(), 3 * H))
    renderizarComCronometro(<PaginaHoje />)

    expect(await screen.findByText(/Nenhuma matéria neste mês/)).toBeInTheDocument()
    const painel = screen.getByRole('region', { name: 'Resumo do mês' })
    await waitFor(() => {
      expect(painel).toHaveTextContent('3%')
    })
    expect(painel).toHaveTextContent('faltam 97h00')
  })

  it('99,6% da meta aparece como 99% na tabela e no painel', async () => {
    const { mat } = await cenario()
    await definirPlanejamento([mat.id])
    await definirMetaMensal(10)
    // 99,6% de 10 h = 9h57m36s.
    await db.registros.add(registro(mat, hojeEmBrasilia(), 0.996 * 10 * H))
    renderizarComCronometro(<PaginaHoje />)

    await esperarLinha('Matemática-PF')
    await waitFor(() => {
      expect(celulas('Matemática-PF')[1]).toBe('99%')
    })
    expect(celulas('Matemática-PF')[4]).toBe('0h03')
    expect(screen.getByRole('region', { name: 'Resumo do mês' })).toHaveTextContent('99%')
  })

  it('RF03: pesos 2, 1 e 1 com 100 h e recálculo para 80 h sem recarregar', async () => {
    const { mat, dir, port } = await cenario()
    await definirPlanejamento([mat.id, dir.id, port.id])
    await alterarPeso(mat.id, 2)
    await definirMetaMensal(100)
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)

    await esperarLinha('Matemática-PF')
    expect(celulas('Matemática-PF')[3]).toBe('50h00')
    expect(celulas('Direito-PF')[3]).toBe('25h00')
    expect(celulas('Português-CF')[3]).toBe('25h00')

    await usuario.click(screen.getByRole('button', { name: 'Mudar meta' }))
    const meta = screen.getByLabelText('Meta do mês (horas)')
    await usuario.clear(meta)
    await usuario.type(meta, '80{Enter}')

    await waitFor(() => {
      expect(celulas('Matemática-PF')[3]).toBe('40h00')
    })
    expect(celulas('Direito-PF')[3]).toBe('20h00')
    expect(celulas('Português-CF')[3]).toBe('20h00')
  })

  it('RF05: 20 h de meta e 30 h estudadas mostram 150% e "meta atingida"', async () => {
    const { mat } = await cenario()
    await definirPlanejamento([mat.id])
    await definirMetaMensal(20)
    await db.registros.add(registro(mat, hojeEmBrasilia(), 30 * H))
    renderizarComCronometro(<PaginaHoje />)

    await esperarLinha('Matemática-PF')
    await waitFor(() => {
      expect(celulas('Matemática-PF')[1]).toBe('150%')
    })
    const linha = celulas('Matemática-PF')
    expect(linha[0]).toBe('Matemática PFMeta atingida')
    expect(linha[2]).toBe('30h00')
    expect(linha[4]).toBe('0h00')
    // A barra não passa de 100%.
    expect(within(linhaDe('Matemática-PF')).getByTestId('barra-progresso')).toHaveStyle({
      width: '100%',
      backgroundColor: mat.cor,
    })
  })

  it('matéria sem estudo mostra o restante igual à meta', async () => {
    const { mat, dir, port } = await cenario()
    await definirPlanejamento([mat.id, dir.id, port.id])
    await definirMetaMensal(10) // 600 min × 1/7 = 85,7 min.
    await alterarPeso(mat.id, 5)
    renderizarComCronometro(<PaginaHoje />)
    await esperarLinha('Direito-PF')
    await waitFor(() => {
      expect(celulas('Direito-PF').slice(2, 5)).toEqual(['0h00', '1h25', '1h25'])
    })
  })

  it('destaca na lista só a matéria da sessão, em andamento e pausada', async () => {
    const { mat, dir } = await cenario()
    await definirPlanejamento([mat.id, dir.id])
    await iniciarSessao(mat.id, 60)
    const lideranca = criarLiderancaManual({ papel: 'lider', modo: 'sucessao' })
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />, { lideranca })
    await findByTextNaTabela('Estudando')
    expect(linhaDe('Matemática-PF')).toHaveAttribute('aria-current', 'true')
    expect(linhaDe('Direito-PF')).not.toHaveAttribute('aria-current')
    await usuario.click(screen.getByRole('button', { name: 'Pausar' }))
    expect(await findByTextNaTabela('Pausado')).toBeInTheDocument()
  })

  it('o botão da linha inicia na hora, com os minutos do campo, e bloqueia os outros', async () => {
    const { mat, dir } = await cenario()
    await definirPlanejamento([mat.id, dir.id])
    await definirMetaMensal(10)
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)
    const estudar = (codigo: string) =>
      screen.getByRole('button', { name: `Estudar ${codigo} agora` })
    await esperarLinha('Direito-PF')
    // Escolha esquecida no cronômetro: não interfere e é limpa.
    await usuario.selectOptions(screen.getByLabelText('Matéria'), 'Matemática-PF')
    const minutos = screen.getByLabelText('Minutos')
    await usuario.clear(minutos)
    expect(estudar('Direito-PF')).toBeDisabled()
    await usuario.type(minutos, '45')
    await usuario.click(estudar('Direito-PF'))

    await findByTextNaTabela('Estudando')
    expect(linhaDe('Direito-PF')).toHaveAttribute('aria-current', 'true')
    expect(estudar('Direito-PF')).toBeDisabled()
    expect(estudar('Matemática-PF')).toBeDisabled()
    expect(await obterSessao()).toMatchObject({
      materiaId: dir.id,
      duracaoPlanejadaMin: 45,
      estado: 'em_andamento',
    })

    await usuario.click(screen.getByRole('button', { name: 'Pausar' }))
    await findByTextNaTabela('Pausado')
    expect(estudar('Matemática-PF')).toBeDisabled()
    await usuario.click(screen.getByRole('button', { name: 'Cancelar sessão' }))
    await usuario.click(await screen.findByRole('button', { name: 'Descartar sessão' }))
    await waitFor(() => {
      expect(estudar('Matemática-PF')).toBeEnabled()
    })
    // Fica a última matéria estudada, inclusive a iniciada pela lista.
    expect(screen.getByLabelText('Matéria')).not.toHaveDisplayValue('Escolha a matéria')
  })

  it('troca a matéria no meio do estudo sem perder o tempo', async () => {
    const { mat, dir } = await cenario()
    await definirPlanejamento([mat.id, dir.id])
    await iniciarSessao(mat.id, 60)
    const antes = await obterSessao()
    const lideranca = criarLiderancaManual({ papel: 'lider', modo: 'sucessao' })
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />, { lideranca })
    await usuario.click(await screen.findByRole('button', { name: 'Trocar matéria' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Trocar a matéria do estudo' })
    const botao = within(dialogo).getByRole('button', { name: 'Trocar matéria' })
    expect(botao).toBeDisabled()
    const campo = within(dialogo).getByLabelText('Nova matéria')
    expect(within(campo).queryByText('Matemática-PF')).not.toBeInTheDocument()
    await usuario.selectOptions(campo, 'Direito-PF')
    await usuario.click(botao)
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(linhaDe('Direito-PF')).toHaveAttribute('aria-current', 'true')
    })
    expect(linhaDe('Matemática-PF')).not.toHaveAttribute('aria-current')
    expect(await obterSessao()).toMatchObject({
      materiaId: dir.id,
      inicioEm: antes?.inicioEm,
      acumuladoSeg: antes?.acumuladoSeg,
      estado: 'em_andamento',
    })
  })

  it('sem outra matéria no planejamento, não oferece a troca', async () => {
    const { mat } = await cenario()
    await definirPlanejamento([mat.id])
    await iniciarSessao(mat.id, 60)
    const lideranca = criarLiderancaManual({ papel: 'lider', modo: 'sucessao' })
    renderizarComCronometro(<PaginaHoje />, { lideranca })
    await screen.findByRole('button', { name: 'Pausar' })
    expect(screen.queryByRole('button', { name: 'Trocar matéria' })).not.toBeInTheDocument()
  })

  it('ordena por objetivo e matéria, com a matéria fora do plano só no total', async () => {
    const { mat, dir, port, pf } = await cenario()
    await definirPlanejamento([port.id, mat.id, dir.id])
    await definirMetaMensal(10)
    const contab = (await db.materias.where('objetivoId').notEqual(pf.id).toArray()).find(
      (m) => m.nome === 'Contabilidade',
    )
    if (!contab) throw new Error('sem contabilidade')
    await db.registros.add(registro(contab, hojeEmBrasilia(), 2 * H))
    renderizarComCronometro(<PaginaHoje />)

    await esperarLinha('Matemática-PF')
    const codigos = screen
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0]?.textContent)
    expect(codigos).toEqual(['Matemática PF', 'Direito PF', 'Português CF'])
    const painel = screen.getByRole('region', { name: 'Resumo do mês' })
    await waitFor(() => {
      expect(painel).toHaveTextContent('2h00 de 10h00 neste mês')
    })
    expect(painel).toHaveTextContent('20%')
  })

  it('meta vazia é recusada e mantém o último valor válido', async () => {
    await cenario()
    await definirMetaMensal(100)
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)
    await usuario.click(await screen.findByRole('button', { name: 'Mudar meta' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Meta do mês' })
    const meta = within(dialogo).getByLabelText('Meta do mês (horas)')
    expect(meta).toHaveValue('100')
    await usuario.clear(meta)
    await usuario.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
    expect(await within(dialogo).findByRole('alert')).toBeInTheDocument()
    expect((await db.configuracoes.get('app'))?.metaMensalHoras).toBe(100)
    await usuario.type(meta, '80.5{Enter}')
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Resumo do mês' })).toHaveTextContent('80h30')
    })
  })

  it('escolhe e tira as matérias do mês pelo diálogo', async () => {
    await cenario()
    await definirMetaMensal(10)
    const usuario = userEvent.setup()
    renderizarComCronometro(<PaginaHoje />)

    await usuario.click(await screen.findByRole('button', { name: 'Escolher matérias do mês' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Escolher matérias do mês' })
    expect(within(dialogo).getByRole('group', { name: 'Polícia Federal (PF)' })).toBeInTheDocument()
    await usuario.click(await within(dialogo).findByLabelText('Matemática-PF'))
    await usuario.click(within(dialogo).getByLabelText('Português-CF'))
    await usuario.click(within(dialogo).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(await esperarLinha('Português-CF')).toBeInTheDocument()
    expect(linhaDe('Matemática-PF')).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Escolher matérias do mês' }))
    const denovo = await screen.findByRole('dialog', { name: 'Escolher matérias do mês' })
    await usuario.click(await within(denovo).findByLabelText('Português-CF'))
    await usuario.click(within(denovo).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => {
      expect(buscarLinha('Português-CF')).toBeNull()
    })
  })

  it('vira o mês sozinha com o app aberto (America/Rio_Branco)', async () => {
    await db.configuracoes.update('app', { fusoHorario: 'America/Rio_Branco' })
    const { mat } = await cenario()
    await definirPlanejamento([mat.id])
    await definirMetaMensal(10)
    await db.registros.bulkAdd([
      registro(mat, '2026-11-30', 5 * H),
      registro(mat, '2026-12-01', 2 * H),
    ])

    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    // 30/11 23:59 em Rio Branco (UTC−5).
    vi.setSystemTime(new Date('2026-12-01T04:59:00Z'))
    renderizarComCronometro(<PaginaHoje />)

    await esperarLinha('Matemática-PF')
    await waitFor(() => {
      expect(celulas('Matemática-PF')[2]).toBe('5h00')
    })
    expect(screen.getByText('segunda-feira, 30 de novembro')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(60_000)
    })

    await waitFor(() => {
      expect(celulas('Matemática-PF')[2]).toBe('2h00')
    })
    expect(screen.getByText('terça-feira, 1 de dezembro')).toBeInTheDocument()
  })
})

/** Data de hoje em Brasília, fuso usado na maioria dos testes. */
function hojeEmBrasilia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}
