import { formatarMinutosCurto } from '@/domain/disponibilidade'
import type { DiaDoCalendario, ParteDoDia } from './useDiasDoCalendario'

/** Duração curta de uma parte do dia; menos de um minuto aparece como 1min. */
export function duracaoCurta(segundos: number): string {
  return formatarMinutosCurto(Math.max(1, Math.floor(segundos / 60)))
}

export function somarPartes(partes: readonly ParteDoDia[]): number {
  return partes.reduce((soma, p) => soma + p.segundos, 0)
}

export function ehFolga({ quando, disponivelMin }: DiaDoCalendario): boolean {
  return quando !== 'passado' && disponivelMin === 0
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
    ehFolga(dia) && 'Sem estudo',
  ].filter(Boolean)
  return partes.length > 0 ? partes.join('. ') : 'Nada neste dia'
}
