// Horas de estudo por dia da semana e dias ajustados (RN99, RN100). Funções puras.
import { z } from 'zod'
import { interpretarNumeroBr } from './calculos'
import { dataValida } from './tempo'

export const MINUTOS_NO_DIA = 1440

const esquemaMinutos = z
  .number('Informe as horas do dia.')
  .int('Use minutos inteiros.')
  .min(0, 'As horas não podem ser negativas.')
  .max(MINUTOS_NO_DIA, 'Um dia tem no máximo 24 horas.')

/** Minutos de estudo de segunda a domingo (RN99). */
export const esquemaMinutosPorDia = z
  .array(esquemaMinutos)
  .length(7, 'Informe os sete dias da semana.')
  .refine((dias) => dias.some((minutos) => minutos > 0), 'Informe as horas de pelo menos um dia.')

export interface AjusteDia {
  data: string
  /** 0 = folga. */
  minutos: number
}

export const esquemaAjuste = z.strictObject({
  data: z.string().refine(dataValida, 'data inválida'),
  minutos: esquemaMinutos,
})

/** Um ajuste por data, em ordem (RN100). */
export const esquemaAjustes = z
  .array(esquemaAjuste)
  .refine(
    (ajustes) => ajustes.every((a, i) => i === 0 || a.data > (ajustes[i - 1]?.data ?? '')),
    'Os dias ajustados devem estar em ordem, sem repetir.',
  )

/** Menor tempo de uma matéria num dia do calendário (RN102). */
export const BLOCO_MINIMO_PADRAO = 30
export const OPCOES_BLOCO_MINIMO = [15, 20, 25, 30, 35, 40, 45, 50, 55, 60] as const

export const esquemaBlocoMinimo = z
  .number()
  .refine(
    (minutos) => OPCOES_BLOCO_MINIMO.some((opcao) => opcao === minutos),
    'O tempo mínimo por matéria vai de 15 a 60 minutos, de 5 em 5.',
  )

/** Troca ou, com `null`, retira o ajuste de um dia. */
export function comAjuste(
  ajustes: readonly AjusteDia[],
  data: string,
  minutos: number | null,
): AjusteDia[] {
  const outros = ajustes.filter((a) => a.data !== data)
  if (minutos === null) return outros
  return [...outros, { data, minutos }].sort((a, b) => (a.data < b.data ? -1 : 1))
}

export interface Disponibilidade {
  minutosPorDia: readonly number[]
  ajustes: readonly AjusteDia[]
}

/** 0 = segunda, 6 = domingo. */
export function diaDaSemana(data: string): number {
  return (new Date(`${data}T00:00:00Z`).getUTCDay() + 6) % 7
}

/** Minutos de estudo de uma data: o ajuste dela ou o padrão do dia da semana. */
export function minutosDoDia({ minutosPorDia, ajustes }: Disponibilidade, data: string): number {
  return ajustes.find((a) => a.data === data)?.minutos ?? minutosPorDia[diaDaSemana(data)] ?? 0
}

/** Meta mensal sugerida: horas de uma semana × 52 ÷ 12, para baixo (RN106). `null` sem horas. */
export function sugerirMeta(minutosPorDia: readonly number[]): number | null {
  const minutos = minutosPorDia.reduce((soma, dia) => soma + dia, 0)
  if (minutos === 0) return null
  return Math.min(744, Math.max(1, Math.floor((minutos * 52) / (12 * 60))))
}

/** "2", "1,5", "1h30" ou "1:30" → minutos; vazio = 0; `null` = não é uma quantidade de horas. */
export function interpretarHoras(texto: string): number | null {
  const limpo = texto.trim().toLowerCase()
  if (limpo === '') return 0
  const soMinutos = /^(\d{1,4})\s*min$/.exec(limpo)
  if (soMinutos) return Number(soMinutos[1])
  const partes = /^(\d{1,2})\s*[h:]\s*(?:(\d{1,2})\s*(?:m|min)?)?$/.exec(limpo)
  if (partes) {
    const minutos = Number(partes[2] ?? 0)
    return minutos < 60 ? Number(partes[1]) * 60 + minutos : null
  }
  const horas = interpretarNumeroBr(limpo)
  return horas === null ? null : Math.round(horas * 60)
}

/** Para o campo e os textos curtos: 120 → "2h", 90 → "1h30", 20 → "20min". */
export function formatarMinutosCurto(minutos: number): string {
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  if (horas === 0 && resto > 0) return `${String(resto)}min`
  return `${String(horas)}h${resto === 0 ? '' : String(resto).padStart(2, '0')}`
}
