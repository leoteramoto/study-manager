import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/banco'
import { definirMetaMensal, garantirConfiguracoesPadrao } from '@/db/configuracoesRepositorio'
import { ErroNegocio } from '@/db/erros'
import { criarMateria } from '@/db/materiasRepositorio'
import { criarObjetivo } from '@/db/objetivosRepositorio'
import { alterarPeso, definirPlanejamento } from '@/db/planejamentoRepositorio'
import type { PedacoTexto } from '@/domain/leitorEdital/linhas'
import { lerPdf } from '@/lib/pdf'
import { PaginaEdital } from './PaginaEdital'

vi.mock('@/lib/pdf', () => ({ lerPdf: vi.fn() }))
vi.mock('@/lib/download', () => ({ baixarArquivo: vi.fn() }))

const EDITAL = `Órgão de Exemplo (ORG)

Aplicação das provas\t18/4/2027

Cada item certo vale 1,00 ponto positivo; cada erro, 1,00 ponto negativo.

ANEXO I – CONTEÚDO PROGRAMÁTICO

CONHECIMENTOS BÁSICOS

LÍNGUA PORTUGUESA: 1 Textos. 2 Crase.

CONHECIMENTOS ESPECÍFICOS

CARGO 1: AUDITOR

DIREITO PENAL: 1 Crime. 1.1 Dolo. 2 Pena.

CARGO 2: TÉCNICO

ARQUIVOLOGIA: 1 Protocolo.
`

/** Uma página por parágrafo, com uma linha de cada vez. */
function paginas(texto: string): PedacoTexto[][] {
  return texto
    .split('\n\n')
    .map((linha) =>
      linha
        .split('\t')
        .map((coluna, i) => ({ texto: coluna, x: 50 + i * 300, y: 700, largura: 100 })),
    )
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
  vi.mocked(lerPdf).mockReset()
})

afterEach(() => {
  db.close()
})

function abrir() {
  render(
    <MemoryRouter>
      <PaginaEdital />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

async function colar(usuario: ReturnType<typeof userEvent.setup>, texto: string) {
  await usuario.click(screen.getByText('Colar o texto do edital'))
  await usuario.click(screen.getByLabelText('Conteúdo programático'))
  await usuario.paste(texto)
  await usuario.click(screen.getByRole('button', { name: 'Ler o texto' }))
}

const pdf = () => new File(['%PDF'], 'edital.pdf', { type: 'application/pdf' })

describe('cadastrar pelo edital', () => {
  it('PDF: lê, pergunta o cargo, confere e grava só depois da confirmação', async () => {
    vi.mocked(lerPdf).mockResolvedValue(paginas(EDITAL))
    const usuario = abrir()
    await usuario.upload(screen.getByTestId('pdf-edital'), pdf())
    await usuario.click(await screen.findByRole('button', { name: 'CARGO 1: AUDITOR' }))
    expect(await screen.findByLabelText('Data da prova')).toHaveValue('2027-04-18')
    expect(screen.getByLabelText('Sigla')).toHaveValue('ORG')
    const lista = screen.getByRole('list', { name: 'Matérias do edital' })
    expect(within(lista).getAllByRole('checkbox')).toHaveLength(2)
    expect(screen.queryByText('Arquivologia')).not.toBeInTheDocument()
    expect(screen.getByText(/2 matérias e 5 tópicos/)).toBeInTheDocument()

    // Questões mudam o peso.
    const [questoes] = within(lista).getAllByLabelText('Questões') as [HTMLElement]
    await usuario.type(questoes, '20{Enter}')
    expect(within(lista).getAllByLabelText('Peso')[0]).toHaveValue('20')

    await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Importar edital: ORG' })
    expect(await db.materias.count()).toBe(0)
    await usuario.click(within(dialogo).getByRole('button', { name: 'Importar' }))
    await screen.findByRole('dialog', { name: 'Edital importado' })
    expect(await db.materias.toArray()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ nome: 'Língua Portuguesa', questoesEdital: 20, pesoEdital: 20 }),
        expect.objectContaining({ nome: 'Direito Penal', questoesEdital: null, pesoEdital: null }),
      ]),
    )
    expect((await db.planejamento.toArray()).map((item) => item.peso).sort()).toEqual([1, 20])
    expect(await db.topicos.count()).toBe(5)
    // Lido do edital e guardado, sem campo na conferência.
    expect(screen.queryByLabelText('Desconto por erro')).not.toBeInTheDocument()
    expect((await db.objetivos.toArray())[0]?.descontoPorErro).toBe(1)
  })

  it('junta com a matéria que já existe, mantém o histórico e atualiza o peso', async () => {
    const objetivo = await criarObjetivo({ nome: 'Órgão', sigla: 'ORG' })
    const outro = await criarObjetivo({ nome: 'Outro', sigla: 'OUTRO' })
    const minha = await criarMateria(objetivo.id, {
      nome: 'Português',
      descricao: '',
      cor: '#4f46e5',
    })
    const penal = await criarMateria(objetivo.id, {
      nome: 'Noções de Direito Penal',
      descricao: '',
      cor: '#4f46e5',
    })
    const ingles = await criarMateria(outro.id, { nome: 'Inglês', descricao: '', cor: '#4f46e5' })
    await definirPlanejamento([minha.id, penal.id, ingles.id])
    await alterarPeso(ingles.id, 10)
    await definirMetaMensal(40)
    vi.mocked(lerPdf).mockResolvedValue(paginas(EDITAL))
    const usuario = abrir()
    await usuario.upload(screen.getByTestId('pdf-edital'), pdf())
    await usuario.click(await screen.findByRole('button', { name: 'CARGO 1: AUDITOR' }))
    expect(await screen.findByLabelText('Onde cadastrar')).toHaveValue(objetivo.id)
    const pesos = screen.getAllByLabelText('Peso') as [HTMLElement, HTMLElement]
    await usuario.clear(pesos[1])
    await usuario.type(pesos[1], '7{Enter}')
    // Divide com as do outro objetivo e com as que não são do edital.
    expect(screen.getByText(/o edital fica com 40% das horas do mês/)).toBeInTheDocument()
    expect(screen.getByText(/≈ 14 h no mês/)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Importar edital: Órgão' })
    expect(dialogo).toHaveTextContent(
      'Parece com a sua matéria Noções de Direito Penal. É a mesma?',
    )
    await usuario.selectOptions(within(dialogo).getByLabelText('Direito Penal'), penal.id)
    expect(within(dialogo).getByLabelText(/Usar os pesos do edital/)).toBeChecked()
    await usuario.click(within(dialogo).getByRole('button', { name: 'Importar' }))
    await screen.findByRole('dialog', { name: 'Edital importado' })
    expect(await db.materias.get(penal.id)).toMatchObject({ nome: 'Direito Penal', pesoEdital: 7 })
    expect((await db.planejamento.get(penal.id))?.peso).toBe(7)
    expect((await db.planejamento.get(ingles.id))?.peso).toBe(10)
    expect((await db.planejamento.get(minha.id))?.peso).toBe(1)
  })

  it('texto colado sem título; ler de novo não repete os tópicos', async () => {
    const usuario = abrir()
    const texto = 'LÍNGUA PORTUGUESA: 1 Textos. 2 Crase.\n\nDIREITO PENAL: 1 Crime.'
    for (const vez of [1, 2]) {
      await colar(usuario, texto)
      if (vez === 1) {
        await usuario.type(await screen.findByLabelText('Nome do concurso'), 'Órgão')
        expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()
        await usuario.type(screen.getByLabelText('Sigla'), 'org')
      } else {
        await usuario.selectOptions(await screen.findByLabelText('Onde cadastrar'), 'Órgão (ORG)')
      }
      await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
      const dialogo = await screen.findByRole('dialog', { name: 'Importar edital: Órgão' })
      if (vez === 2) {
        await usuario.click(within(dialogo).getByRole('button', { name: /Baixar cópia/ }))
        await within(dialogo).findByText('Cópia baixada.')
      }
      await usuario.click(within(dialogo).getByRole('button', { name: 'Importar' }))
      const nome = vez === 1 ? 'Edital importado' : 'Nada novo neste edital'
      const resultado = await screen.findByRole('dialog', { name: nome })
      await usuario.click(within(resultado).getByRole('button', { name: 'Concluir' }))
      expect(await db.topicos.count()).toBe(3)
      if (vez === 1) {
        await usuario.click(screen.getByRole('button', { name: 'Escolher outro edital' }))
      }
    }
  })

  it('edita: renomeia, separa com #, junta e bloqueia nomes repetidos', async () => {
    const usuario = abrir()
    await colar(
      usuario,
      'LÍNGUA PORTUGUESA: 1 Textos. 2 Crase.\n\nDIREITO PENAL: 1 Crime. 1.1 Dolo.',
    )
    await usuario.click(
      await screen.findByRole('button', { name: 'Conferir tópicos de Língua Portuguesa' }),
    )
    const topicos = screen.getByLabelText('Tópicos, um por linha')
    await usuario.click(topicos)
    await usuario.type(topicos, '{End}\n# Direito Penal\nOfício')
    await usuario.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Este edital traz duas matérias com este nome',
    )
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled()

    const lista = screen.getByRole('list', { name: 'Matérias do edital' })
    expect(within(lista).getAllByRole('checkbox')).toHaveLength(3)
    await usuario.click(
      screen.getAllByRole('button', {
        name: 'Conferir tópicos de Direito Penal',
      })[1] as HTMLElement,
    )
    await usuario.selectOptions(screen.getByLabelText('Divisão dos tópicos'), 'Só os principais')
    await usuario.click(screen.getByRole('button', { name: 'Juntar com a matéria de cima' }))
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
    expect(within(lista).getAllByRole('checkbox')).toHaveLength(2)
    // Mesmo nome: ficam só os tópicos das duas, sem o nome virar tópico.
    expect(screen.getByText(/2 matérias e 4 tópicos/)).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Nome do concurso'), 'X')
    await usuario.type(screen.getByLabelText('Sigla'), 'Á')
    await usuario.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/sigla/i)
  })

  it('troca de cargo sem ler o edital de novo; o atual volta com o que foi mudado', async () => {
    vi.mocked(lerPdf).mockResolvedValue(paginas(EDITAL))
    const usuario = abrir()
    await usuario.upload(screen.getByTestId('pdf-edital'), pdf())
    await usuario.click(await screen.findByRole('button', { name: 'CARGO 1: AUDITOR' }))
    await usuario.click(await screen.findByLabelText('Língua Portuguesa'))

    await usuario.click(screen.getByRole('button', { name: 'Trocar cargo' }))
    expect(screen.queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument()
    const atual = screen.getByRole('button', { name: 'CARGO 1: AUDITOR' })
    expect(atual).toHaveAttribute('aria-current', 'true')
    await usuario.click(atual)
    expect(screen.getByLabelText('Língua Portuguesa')).not.toBeChecked()

    await usuario.click(screen.getByRole('button', { name: 'Trocar cargo' }))
    await usuario.click(screen.getByRole('button', { name: 'CARGO 2: TÉCNICO' }))
    expect(await screen.findByLabelText('Arquivologia')).toBeChecked()
    expect(screen.getByLabelText('Língua Portuguesa')).toBeChecked()
    expect(screen.queryByLabelText('Direito Penal')).not.toBeInTheDocument()
    expect(lerPdf).toHaveBeenCalledOnce()
  })

  it('avisa dos cargos que o edital cita e que ficaram sem matérias', async () => {
    vi.mocked(lerPdf).mockResolvedValueOnce(paginas(`CARGO 3: MOTORISTA\n\n${EDITAL}`))
    const usuario = abrir()
    await usuario.upload(screen.getByTestId('pdf-edital'), pdf())
    expect(await screen.findByText(/cita também o cargo 3, mas não achei/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Escolher outro edital' }))
    vi.mocked(lerPdf).mockResolvedValueOnce(paginas(`CARGOS 3 A 4: MOTORISTA\n\n${EDITAL}`))
    await usuario.upload(screen.getByTestId('pdf-edital'), pdf())
    expect(await screen.findByText(/cita também os cargos 3, 4, mas não achei/)).toBeInTheDocument()
  })

  it('duas matérias com o mesmo nome no edital: junta com um clique', async () => {
    const usuario = abrir()
    await colar(
      usuario,
      'LÍNGUA PORTUGUESA: 1 Textos. 2 Crase.\n\nDIREITO: 1 Atos.\n\nLÍNGUA PORTUGUESA: 1 Crase. 2 Estilo.',
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Este edital traz duas matérias')
    await usuario.click(screen.getByRole('button', { name: 'Juntar as duas' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText(/2 matérias e 4 tópicos/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Juntar as duas' })).not.toBeInTheDocument()
  })

  it('não achou o conteúdo: aceita as páginas ou a resposta da IA', async () => {
    vi.mocked(lerPdf).mockResolvedValue(
      paginas('Capa do edital\n\nLÍNGUA PORTUGUESA: 1 Crase. 2 Verbo.'),
    )
    const usuario = abrir()
    await usuario.upload(screen.getByTestId('pdf-edital'), pdf())
    await screen.findByRole('heading', { name: 'Não achei as matérias neste edital' })
    const ler = screen.getByRole('button', { name: 'Ler estas páginas' })
    await usuario.type(screen.getByLabelText('Da página'), '2')
    await usuario.type(screen.getByLabelText('Até a página'), '9')
    expect(ler).toBeDisabled()
    await usuario.clear(screen.getByLabelText('Até a página'))
    await usuario.type(screen.getByLabelText('Até a página'), '2')
    await usuario.click(ler)
    expect(await screen.findByLabelText('Língua Portuguesa')).toBeChecked()

    await usuario.click(screen.getByRole('button', { name: 'Escolher outro edital' }))
    await usuario.click(screen.getByText('Usar a ajuda de uma IA'))
    await usuario.type(screen.getByLabelText('1. Seu cargo'), 'Auditor')
    await usuario.click(screen.getByRole('button', { name: 'Copiar pedido' }))
    expect(await screen.findByText('Pedido copiado.')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toContain('Cargo: Auditor')
    const resposta = screen.getByLabelText('3. Resposta da IA')
    await usuario.type(resposta, 'nada')
    await usuario.click(screen.getByRole('button', { name: 'Conferir a resposta' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Não consegui ler a resposta')
    await usuario.clear(resposta)
    await usuario.click(resposta)
    await usuario.paste('{"materias":[{"nome":"Ética","topicos":["1 Conceito"]}]}')
    await usuario.click(screen.getByRole('button', { name: 'Conferir a resposta' }))
    expect(await screen.findByLabelText('Ética')).toBeChecked()
    expect(screen.getByText(/Lido por uma IA/)).toBeInTheDocument()
  })

  it('erro do PDF aparece e a tela continua utilizável', async () => {
    vi.mocked(lerPdf).mockRejectedValue(new ErroNegocio('Este PDF tem senha.'))
    const usuario = abrir()
    await usuario.upload(screen.getByTestId('pdf-edital'), pdf())
    expect(await screen.findByRole('alert')).toHaveTextContent('Este PDF tem senha.')
    expect(screen.getByRole('button', { name: 'Escolher PDF' })).toBeEnabled()
  })
})
