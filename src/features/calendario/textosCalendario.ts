import { formatarMinutosCurto } from '@/domain/disponibilidade'
import type { DiaDoCalendario, ParteDoDia } from './useDiasDoCalendario'

/** Duração curta de uma parte do dia; menos de um minuto aparece como 1min. */
export function duracaoCurta(segundos: number): string {
  return formatarMinutosCurto(Math.max(1, Math.floor(segundos / 60)))
}

/** Total do dia: de hoje, o estudado sobre o previsto; dos outros, um dos dois. */
export function totalDoDia({ quando, estudado, previsto }: DiaDoCalendario): string | null {
  const feito = somarPartes(estudado)
  const total = feito + somarPartes(previsto)
  if (total === 0) return null
  return quando === 'hoje' && feito > 0 && feito < total
    ? `${duracaoCurta(feito)} de ${duracaoCurta(total)}`
    : duracaoCurta(total)
}

export function somarPartes(partes: readonly ParteDoDia[]): number {
  return partes.reduce((soma, p) => soma + p.segundos, 0)
}

export function ehFolga({ quando, disponivelMin }: DiaDoCalendario): boolean {
  return quando !== 'passado' && disponivelMin === 0
}

/** "Folga" é a marcada pelo usuário; os outros dias sem horas são "Sem estudo". */
export function nomeDaFolga({ ajustado }: DiaDoCalendario): string {
  return ajustado ? 'Folga' : 'Sem estudo'
}

function listar(partes: readonly ParteDoDia[]): string {
  return partes.map((p) => `${p.nome} ${duracaoCurta(p.segundos)}`).join(', ')
}

/** O dia inteiro em uma frase, para leitores de tela. */
export function descreverDia(dia: DiaDoCalendario): string {
  const partes = [
    dia.provas.length > 0 && `Prova ${dia.provas.join(', ')}`,
    dia.estudado.length > 0 && `Estudado: ${listar(dia.estudado)}`,
    dia.previsto.length > 0 && `Previsto: ${listar(dia.previsto)}`,
    ehFolga(dia) && nomeDaFolga(dia),
  ].filter(Boolean)
  return partes.length > 0 ? partes.join('. ') : 'Nada neste dia'
}
