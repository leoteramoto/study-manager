import { formatarMinutosCurto } from '@/domain/disponibilidade'
import type { LinhaPlanejamento } from '@/domain/calculos'
import { topicosNaoVistos } from '@/domain/sugestoes'
import { formatarHoras, formatarTempoRestante } from '@/domain/tempo'
import { textoVencimento } from './textosPlano'
import type { PlanoSemanal } from './usePlanoSemanal'

/** Um item de "Estudo de hoje", do calendário ou das sugestões. */
export interface Estudo {
  chave: string
  linha: LinhaPlanejamento
  revisao: boolean
  /** A revisar, ou o próximo não visto. */
  topico: { id: string; titulo: string } | null
  detalhe: string
  /** Minutos previstos no calendário; `null` = os do campo do cronômetro. */
  minutos: number | null
}

/** O que falta do dia de hoje no calendário (RN105); `null` sem calendário. */
export function estudosDoCalendario(plano: PlanoSemanal): Estudo[] | null {
  const { calendario, hoje, linhas, topicos, situacoes, revisoes } = plano
  if (!calendario) return null
  const porId = new Map(linhas.map((l) => [l.materiaId, l]))
  return (calendario.dias.get(hoje)?.itens ?? []).flatMap((item): Estudo[] => {
    const linha = porId.get(item.materiaId)
    if (!linha) return []
    const duracao = formatarMinutosCurto(item.minutos)
    if (item.tipo === 'estudo') {
      return [
        {
          chave: `estudo-${item.materiaId}`,
          linha,
          revisao: false,
          topico: topicosNaoVistos(topicos ?? [], item.materiaId, situacoes)[0] ?? null,
          detalhe: duracao,
          minutos: item.minutos,
        },
      ]
    }
    const revisao = revisoes.find((r) => r.topico.id === item.topicoId)
    if (!revisao) return []
    return [
      {
        chave: `revisao-${item.topicoId}`,
        linha,
        revisao: true,
        topico: revisao.topico,
        detalhe: `${duracao} · revisão ${textoVencimento(revisao.venceEm, hoje)}`,
        minutos: item.minutos,
      },
    ]
  })
}

/** As sugestões sem horário (RN78), com o motivo de cada uma. */
export function estudosSugeridos({ sugestoes, cotas, hoje }: PlanoSemanal): Estudo[] {
  return sugestoes.map(({ linha, motivo, topico, venceEm }) => {
    const cota = cotas.find((c) => c.linha.materiaId === linha.materiaId)
    const detalhe =
      motivo === 'revisao'
        ? `Revisão ${textoVencimento(venceEm ?? hoje, hoje)}`
        : !cota
          ? ''
          : motivo === 'adiantar'
            ? `Para adiantar: faltam ${formatarHoras(cota.restanteMesSeg)} no mês`
            : `Faltam ${formatarTempoRestante(cota.cotaSeg, cota.feitoSeg, false)} nesta semana`
    return {
      chave: linha.materiaId,
      linha,
      revisao: motivo === 'revisao',
      topico,
      detalhe,
      minutos: null,
    }
  })
}
