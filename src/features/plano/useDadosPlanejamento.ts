import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { obterConfiguracoes } from '@/db/configuracoesRepositorio'
import { listarMaterias } from '@/db/materiasRepositorio'
import { listarObjetivos } from '@/db/objetivosRepositorio'
import { listarPlanejamento } from '@/db/planejamentoRepositorio'
import { listarRegistrosDoIntervalo } from '@/db/registrosRepositorio'
import { montarLinhasPlanejamento, somarSegundosPorMateria } from '@/domain/calculos'
import { dataNoFuso, intervaloDoMes, mesNoFuso } from '@/domain/tempo'
import { FUSO_PADRAO } from '@/lib/fuso'
import { useAgora } from '@/lib/useAgora'

/** Planejamento do mês corrente, para as telas Hoje e Calendário. */
export function useDadosPlanejamento() {
  const agora = useAgora()
  const configuracoes = useLiveQuery(obterConfiguracoes)
  const planejamento = useLiveQuery(listarPlanejamento)
  const materias = useLiveQuery(listarMaterias)
  const objetivos = useLiveQuery(listarObjetivos)

  const fuso = configuracoes?.fusoHorario ?? FUSO_PADRAO
  const hoje = dataNoFuso(agora, fuso)
  // O mês vem do relógio no fuso configurado: a consulta muda sozinha na virada (RN12).
  const { inicio, fim } = intervaloDoMes(mesNoFuso(agora, fuso))
  const registros = useLiveQuery(() => listarRegistrosDoIntervalo(inicio, fim), [inicio, fim])
  const metaMensalHoras = configuracoes?.metaMensalHoras ?? null

  const soma = useMemo(
    () => somarSegundosPorMateria(registros ?? [], { inicio, fim }),
    [registros, inicio, fim],
  )
  const linhas = useMemo(
    () =>
      montarLinhasPlanejamento({
        planejamento: planejamento ?? [],
        materias: materias ?? [],
        objetivos: objetivos ?? [],
        segundosPorMateria: soma.porMateria,
        metaMensalHoras,
      }),
    [planejamento, materias, objetivos, soma, metaMensalHoras],
  )

  return {
    carregando:
      configuracoes === undefined ||
      planejamento === undefined ||
      materias === undefined ||
      objetivos === undefined ||
      registros === undefined,
    hoje,
    configuracoes,
    planejamento,
    materias,
    objetivos,
    registros,
    metaMensalHoras,
    totalSeg: soma.totalSeg,
    linhas,
  }
}

export type DadosPlanejamento = ReturnType<typeof useDadosPlanejamento>
