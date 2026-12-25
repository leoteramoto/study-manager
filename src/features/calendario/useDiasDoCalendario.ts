import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { listarRegistrosDoIntervalo } from '@/db/registrosRepositorio'
import type { DadosPlanejamento } from '@/features/plano/useDadosPlanejamento'
import type { PlanoSemanal } from '@/features/plano/usePlanoSemanal'

export interface ParteDoDia {
  materiaId: string
  nome: string
  cor: string
  segundos: number
  /** Títulos dos tópicos a revisar no dia. */
  revisoes: string[]
}

export interface DiaDoCalendario {
  data: string
  quando: 'passado' | 'hoje' | 'futuro'
  /** O que já foi estudado no dia, por matéria. */
  estudado: ParteDoDia[]
  /** O que falta, só de hoje em diante. */
  previsto: ParteDoDia[]
  /** Minutos de estudo do dia; `null` no passado e depois do fim do calendário. */
  disponivelMin: number | null
  ajustado: boolean
  /** Siglas dos objetivos com prova no dia. */
  provas: string[]
}

/** Junta o que foi estudado e o que está previsto em cada dia (RN104). */
export function useDiasDoCalendario(
  dados: DadosPlanejamento,
  plano: PlanoSemanal,
  inicio: string,
  fim: string,
) {
  const registros = useLiveQuery(() => listarRegistrosDoIntervalo(inicio, fim), [inicio, fim])
  const { materias, objetivos, hoje } = dados
  const { calendario, disponibilidade, topicos } = plano

  return useMemo(() => {
    const cadastro = new Map((materias ?? []).map((m) => [m.id, m]))
    const titulos = new Map((topicos ?? []).map((t) => [t.id, t.titulo]))
    const estudado = new Map<string, Map<string, ParteDoDia>>()
    const parte = (dia: Map<string, ParteDoDia>, materiaId: string) => {
      let atual = dia.get(materiaId)
      if (!atual) {
        const materia = cadastro.get(materiaId)
        atual = {
          materiaId,
          nome: materia?.nome ?? '',
          cor: materia?.cor ?? 'transparent',
          segundos: 0,
          revisoes: [],
        }
        dia.set(materiaId, atual)
      }
      return atual
    }
    for (const { data, materiaId, duracaoSeg, excluidoEm } of registros ?? []) {
      if (excluidoEm !== null) continue
      const dia = estudado.get(data) ?? new Map<string, ParteDoDia>()
      estudado.set(data, dia)
      parte(dia, materiaId).segundos += duracaoSeg
    }

    return (data: string): DiaDoCalendario => {
      const planejado = calendario?.dias.get(data)
      const previsto = new Map<string, ParteDoDia>()
      for (const item of planejado?.itens ?? []) {
        const daMateria = parte(previsto, item.materiaId)
        daMateria.segundos += item.minutos * 60
        if (item.tipo === 'revisao') daMateria.revisoes.push(titulos.get(item.topicoId) ?? '')
      }
      return {
        data,
        quando: data < hoje ? 'passado' : data === hoje ? 'hoje' : 'futuro',
        estudado: [...(estudado.get(data)?.values() ?? [])],
        previsto: [...previsto.values()],
        disponivelMin: planejado?.disponivelMin ?? null,
        ajustado: disponibilidade?.ajustes.some((a) => a.data === data) ?? false,
        provas: (objetivos ?? [])
          .filter((o) => o.ativo && o.dataProva === data)
          .map((o) => o.sigla),
      }
    }
  }, [registros, materias, objetivos, topicos, calendario, disponibilidade, hoje])
}
