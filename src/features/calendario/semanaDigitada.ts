import { formatarMinutosCurto, interpretarHoras } from '@/domain/disponibilidade'

export const DIAS_DA_SEMANA = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
] as const

export const MENSAGEM_HORAS = 'Escreva as horas de cada dia como 2, 1,5 ou 1h30.'

/** Minutos de segunda a domingo → texto dos campos (vazio = sem estudo). */
export function semanaParaTexto(minutosPorDia: readonly number[] | null): string[] {
  return DIAS_DA_SEMANA.map((_, i) => {
    const minutos = minutosPorDia?.[i] ?? 0
    return minutos === 0 ? '' : formatarMinutosCurto(minutos)
  })
}

/** Texto dos campos → minutos; `null` se algum não for uma quantidade de horas. */
export function lerSemana(textos: readonly string[]): number[] | null {
  const minutos = textos.map(interpretarHoras)
  return minutos.every((m) => m !== null) ? minutos : null
}
