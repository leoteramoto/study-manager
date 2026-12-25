import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { buscarUltimosEstudos } from '@/db/registrosRepositorio'
import { listarMarcacoes, listarTopicos } from '@/db/topicosRepositorio'
import { INTERVALOS_PADRAO, RITMO_PADRAO } from '@/domain/migracao'
import { montarCalendario } from '@/domain/calendario'
import { BLOCO_MINIMO_PADRAO, minutosDoDia } from '@/domain/disponibilidade'
import { calcularCotas } from '@/domain/semana'
import { listarRevisoes, sugerirEstudos } from '@/domain/sugestoes'
import { calcularSituacoes, situacaoDe } from '@/domain/topicos'
import type { DadosPlanejamento } from './useDadosPlanejamento'

/**
 * Partes da semana, revisões, sugestões e calendário (RN70–RN78, RN99–RN103). Tudo é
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

  const minutosPorDia = configuracoes?.minutosPorDia ?? null
  const ajustes = configuracoes?.ajustesDia
  const blocoMinimoMin = configuracoes?.blocoMinimoMin ?? BLOCO_MINIMO_PADRAO
  const disponibilidade = useMemo(
    () => (minutosPorDia === null ? null : { minutosPorDia, ajustes: ajustes ?? [] }),
    [minutosPorDia, ajustes],
  )
  const provas = useMemo(
    () => new Map((objetivos ?? []).map((o) => [o.id, o.dataProva])),
    [objetivos],
  )

  const cotas = useMemo(
    () =>
      calcularCotas({
        linhas,
        registros: registros ?? [],
        provas,
        ritmo,
        hoje,
        ...(disponibilidade && {
          pesoDoDia: (data: string) => minutosDoDia(disponibilidade, data),
        }),
      }),
    [linhas, registros, provas, ritmo, hoje, disponibilidade],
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
  /** `null` enquanto as horas de estudo não forem definidas (RN99). */
  const calendario = useMemo(() => {
    if (!disponibilidade) return null
    const noPlano = new Set(linhas.map((l) => l.materiaId))
    const futuras = (topicos ?? [])
      .flatMap(({ id, materiaId, ativo, ordem }) => {
        const venceEm = situacaoDe(situacoes, id).proximaRevisaoEm
        return ativo && venceEm !== null && noPlano.has(materiaId)
          ? [{ topicoId: id, materiaId, venceEm, ordem }]
          : []
      })
      .sort((a, b) =>
        a.venceEm === b.venceEm ? a.ordem - b.ordem : a.venceEm < b.venceEm ? -1 : 1,
      )
    return montarCalendario({
      linhas,
      registros: registros ?? [],
      provas,
      ritmo,
      hoje,
      disponibilidade,
      blocoMinimoMin,
      revisoes: futuras,
      ultimoEstudo: ultimoEstudo ?? new Map<string, string>(),
    })
  }, [
    disponibilidade,
    blocoMinimoMin,
    linhas,
    topicos,
    situacoes,
    registros,
    provas,
    ritmo,
    hoje,
    ultimoEstudo,
  ])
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
    disponibilidade,
    blocoMinimoMin,
    calendario,
    linhas,
    topicos,
    cotas,
    situacoes,
    revisoes,
    revisoesForaDoPlano,
    sugestoes,
    provasPassadas,
  }
}

export type PlanoSemanal = ReturnType<typeof usePlanoSemanal>
