import {
  BarChart3,
  CalendarRange,
  FolderTree,
  Home,
  ListChecks,
  Settings,
  type LucideIcon,
} from 'lucide-react'

export interface ItemNavegacao {
  rota: string
  rotulo: string
  icone: LucideIcon
}

export const ITENS_NAVEGACAO: readonly ItemNavegacao[] = [
  { rota: '/', rotulo: 'Principal', icone: Home },
  { rota: '/plano', rotulo: 'Plano', icone: CalendarRange },
  { rota: '/topicos', rotulo: 'Tópicos', icone: ListChecks },
  { rota: '/cadastro', rotulo: 'Cadastro', icone: FolderTree },
  { rota: '/estatisticas', rotulo: 'Estatísticas', icone: BarChart3 },
  { rota: '/configuracoes', rotulo: 'Configurações', icone: Settings },
]
