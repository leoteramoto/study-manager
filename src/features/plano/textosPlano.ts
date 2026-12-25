import type { RitmoEstudo } from '@/db/tipos'
import { contarDias, formatarDataCurta } from '@/domain/tempo'

export const RITMOS: readonly { id: RitmoEstudo; nome: string; descricao: string }[] = [
  {
    id: 'umaPorVez',
    nome: 'Uma matéria por vez',
    descricao:
      'O tempo da semana vai para uma matéria até ela completar a meta do mês; depois, passa para a próxima. Começa pela mais adiantada na meta.',
  },
  {
    id: 'equilibrado',
    nome: 'Equilibrado',
    descricao:
      'Todas as matérias têm uma parte da semana. A que está mais atrasada na semana vem primeiro.',
  },
  {
    id: 'alternar',
    nome: 'Alternar sempre',
    descricao:
      'Todas as matérias têm uma parte da semana. A que está há mais tempo sem estudo vem primeiro.',
  },
]

export function nomeDoRitmo(ritmo: RitmoEstudo): string {
  return RITMOS.find((r) => r.id === ritmo)?.nome ?? ''
}

/** "vence hoje" ou "atrasada 3 dias (venceu em 05/01/2027)". */
export function textoVencimento(venceEm: string, hoje: string): string {
  if (venceEm >= hoje) return 'vence hoje'
  const dias = contarDias(venceEm, hoje) - 1
  return `atrasada ${dias === 1 ? '1 dia' : `${dias} dias`} (venceu em ${formatarDataCurta(venceEm)})`
}
