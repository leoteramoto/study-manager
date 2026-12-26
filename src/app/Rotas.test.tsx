import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ProvedorTema } from './tema/ProvedorTema'
import { CHAVE_TEMA } from './tema/tema'
import { Rotas } from './Rotas'

function renderizar(rota = '/') {
  return render(
    <ProvedorTema>
      <TooltipProvider>
        <MemoryRouter initialEntries={[rota]}>
          <Rotas />
        </MemoryRouter>
      </TooltipProvider>
    </ProvedorTema>,
  )
}

afterEach(() => {
  localStorage.clear()
  document.documentElement.classList.remove('dark')
})

describe('navegação', () => {
  it('abre na tela Hoje', () => {
    renderizar()
    expect(screen.getByRole('heading', { level: 1, name: 'Hoje' })).toBeInTheDocument()
    expect(document.title).toBe('Hoje · Study Manager')
  })

  it('navega entre as 5 telas pela barra lateral', async () => {
    const usuario = userEvent.setup()
    renderizar()
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' })

    for (const titulo of ['Calendário', 'Matérias', 'Estatísticas', 'Configurações', 'Hoje']) {
      const link = Array.from(nav.querySelectorAll('a')).find((a) => a.textContent === titulo)
      expect(link).toBeDefined()
      await usuario.click(link as HTMLAnchorElement)
      expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeInTheDocument()
      expect(link).toHaveAttribute('aria-current', 'page')
    }
  })

  it.each([
    ['/plano', 'Calendário'],
    ['/topicos', 'Matérias'],
    ['/cadastro', 'Matérias'],
  ])('o endereço antigo %s leva a %s', (rota, titulo) => {
    renderizar(rota)
    expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeInTheDocument()
  })

  it('no celular, a barra de baixo tem as quatro telas principais', () => {
    renderizar()
    const barra = screen.getByRole('navigation', { name: 'Telas do app' })
    expect(Array.from(barra.querySelectorAll('a')).map((a) => a.textContent)).toEqual([
      'Hoje',
      'Calendário',
      'Matérias',
      'Estatísticas',
    ])
  })

  it('mostra "Página não encontrada" para rotas inexistentes', () => {
    renderizar('/nao-existe')
    expect(screen.getByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
  })
})

describe('tema', () => {
  it('aplica o tema escuro escolhido no seletor e o salva', async () => {
    const usuario = userEvent.setup()
    renderizar()
    expect(document.documentElement).not.toHaveClass('dark')

    await usuario.click(screen.getByRole('button', { name: /Alterar tema/ }))
    await usuario.click(await screen.findByRole('menuitemradio', { name: 'Escuro' }))

    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem(CHAVE_TEMA)).toBe('escuro')
  })
})
