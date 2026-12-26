import { BarChart3, BookOpen, CalendarDays, Settings, Timer, type LucideIcon } from 'lucide-react'

export interface ItemNavegacao {
  rota: string
  rotulo: string
  icone: LucideIcon
}

/** As telas do dia a dia: menu lateral e barra de baixo do celular. */
export const TELAS_PRINCIPAIS: readonly ItemNavegacao[] = [
  { rota: '/', rotulo: 'Hoje', icone: Timer },
  { rota: '/calendario', rotulo: 'Calendário', icone: CalendarDays },
  { rota: '/materias', rotulo: 'Matérias', icone: BookOpen },
  { rota: '/estatisticas', rotulo: 'Estatísticas', icone: BarChart3 },
]

export const ITEM_CONFIGURACOES: ItemNavegacao = {
  rota: '/configuracoes',
  rotulo: 'Configurações',
  icone: Settings,
}

export const ITENS_NAVEGACAO: readonly ItemNavegacao[] = [...TELAS_PRINCIPAIS, ITEM_CONFIGURACOES]
