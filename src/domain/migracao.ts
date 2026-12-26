// Conversão dos dados do formato 1 para o 2 (Fase 10, RN97). Funções puras,
// usadas pelo banco (upgrade do Dexie) e pela leitura de backups antigos.
//
// Os valores novos vêm antes dos campos da linha: nada do que já existe é
// trocado, e um arquivo adulterado continua sendo recusado na validação.

import { BLOCO_MINIMO_PADRAO } from './disponibilidade'

export const RITMO_PADRAO = 'equilibrado'
export const INTERVALOS_PADRAO: readonly number[] = [1, 7, 30]

export const CAMPOS_NOVOS_OBJETIVO = {
  dataProva: null,
  descontoPorErro: null,
  semanasRetaFinal: null,
} as const
export const CAMPOS_NOVOS_MATERIA = { bloco: null } as const

export function converterObjetivo(linha: object): object {
  return { ...CAMPOS_NOVOS_OBJETIVO, ...linha }
}

export function converterMateria(linha: object): object {
  return { ...CAMPOS_NOVOS_MATERIA, ...linha }
}

export function converterConfiguracoes(linha: object): object {
  return {
    ritmoEstudo: RITMO_PADRAO,
    intervalosRevisaoDias: [...INTERVALOS_PADRAO],
    metaDoMes: null,
    minutosPorDia: null,
    ajustesDia: [],
    blocoMinimoMin: BLOCO_MINIMO_PADRAO,
    ...linha,
    schemaVersion: 2,
  }
}

function ehObjeto(valor: unknown): valor is object {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

function converterLista(lista: unknown, converter: (linha: object) => object): unknown {
  if (!Array.isArray(lista)) return lista
  return lista.map((linha: unknown) => (ehObjeto(linha) ? converter(linha) : linha))
}

/** `dados` de um backup do formato 1. O que não tiver a forma esperada segue como está. */
export function converterDadosV1(dados: unknown): unknown {
  if (!ehObjeto(dados)) return dados
  const origem = dados as Record<string, unknown>
  return {
    topicos: [],
    marcacoes: [],
    questoes: [],
    ...origem,
    objetivos: converterLista(origem.objetivos, converterObjetivo),
    materias: converterLista(origem.materias, converterMateria),
    configuracoes: ehObjeto(origem.configuracoes)
      ? converterConfiguracoes(origem.configuracoes)
      : origem.configuracoes,
  }
}
