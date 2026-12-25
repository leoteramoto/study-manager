import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { buscarUltimosEstudos } from '@/db/registrosRepositorio'
import { listarMarcacoes, listarTopicos } from '@/db/topicosRepositorio'
import { INTERVALOS_PADRAO, RITMO_PADRAO } from '@/domain/migracao'
import { calcularCotas, parteDaSemana } from '@/domain/semana'
import { listarRevisoes, sugerirEstudos } from '@/domain/sugestoes'
import { calcularSituacoes } from '@/domain/topicos'
import type { DadosPlanejamento } from './useDadosPlanejamento'

/**
 * Cotas da semana, revisões e "O que estudar agora" (RN70–RN78). Tudo é
 * calculado dos registros e das marcações; nada é gravado.
 */
export function usePlanoSemanal({
  linhas,
  registros,
  objetivos,
  configuracoes,
  hoje,
  carregando,
}: DadosPlanejamento) {
  const topicos = useLiveQuery(listarTopicos)
  const marcacoes = useLiveQuery(listarMarcacoes)
  const ritmo = configuracoes?.ritmoEstudo ?? RITMO_PADRAO
  const intervalos = configuracoes?.intervalosRevisaoDias ?? INTERVALOS_PADRAO

  // Só "Alternar" precisa do histórico inteiro.
  const idsHistorico = ritmo === 'alternar' ? linhas.map((l) => l.materiaId).join(',') : ''
  const ultimoEstudo = useLiveQuery(
    () => buscarUltimosEstudos(idsHistorico === '' ? [] : idsHistorico.split(',')),
    [idsHistorico],
  )

  const cotas = useMemo(
    () =>
      calcularCotas({
        linhas,
        registros: registros ?? [],
        provas: new Map((objetivos ?? []).map((o) => [o.id, o.dataProva])),
        ritmo,
        hoje,
      }),
    [linhas, registros, objetivos, ritmo, hoje],
  )
  const situacoes = useMemo(
    () => calcularSituacoes(marcacoes ?? [], intervalos),
    [marcacoes, intervalos],
  )
  const { revisoes, revisoesForaDoPlano } = useMemo(() => {
    const noPlano = new Map(linhas.map((linha) => [linha.materiaId, linha]))
    const todas = listarRevisoes(topicos ?? [], situacoes, hoje)
    const doPlano = todas.flatMap((revisao) => {
      const linha = noPlano.get(revisao.topico.materiaId)
      return linha ? [{ ...revisao, linha }] : []
    })
    return { revisoes: doPlano, revisoesForaDoPlano: todas.length - doPlano.length }
  }, [topicos, situacoes, hoje, linhas])
  const sugestoes = useMemo(
    () =>
      sugerirEstudos({
        linhas,
        cotas,
        ritmo,
        ultimoEstudo: ultimoEstudo ?? new Map<string, string>(),
        topicos: topicos ?? [],
        situacoes,
        hoje,
      }),
    [linhas, cotas, ritmo, ultimoEstudo, topicos, situacoes, hoje],
  )
  const provasPassadas = useMemo(() => {
    const comMaterias = new Set(linhas.map((l) => l.objetivoId))
    return (objetivos ?? []).flatMap(({ id, nome, dataProva }) =>
      dataProva !== null && dataProva < hoje && comMaterias.has(id)
        ? [{ id, nome, dataProva }]
        : [],
    )
  }, [objetivos, linhas, hoje])

  return {
    carregando:
      carregando || topicos === undefined || marcacoes === undefined || ultimoEstudo === undefined,
    ritmo,
    hoje,
    semana: parteDaSemana(hoje),
    cotas,
    situacoes,
    revisoes,
    revisoesForaDoPlano,
    sugestoes,
    provasPassadas,
  }
}

export type PlanoSemanal = ReturnType<typeof usePlanoSemanal>
