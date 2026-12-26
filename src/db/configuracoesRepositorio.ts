import { z } from 'zod'
import { db, SCHEMA_VERSION } from './banco'
import { ErroNegocio, validarOuFalhar } from './erros'
import type { Configuracoes, RitmoEstudo } from './tipos'
import { esquemaMetaMensal } from '@/domain/calculos'
import {
  comAjuste,
  BLOCO_MINIMO_PADRAO,
  esquemaAjuste,
  esquemaBlocoMinimo,
  esquemaMinutosPorDia,
} from '@/domain/disponibilidade'
import { INTERVALOS_PADRAO, RITMO_PADRAO } from '@/domain/migracao'
import { dataNoFuso } from '@/domain/tempo'
import { esquemaIntervalos } from '@/domain/topicos'
import { canonizarFuso, detectarFusoNavegador, FUSO_PADRAO } from '@/lib/fuso'
import { SOM_PADRAO, SONS } from '@/lib/sons'

export const ID_CONFIGURACOES = 'app'

export function criarConfiguracoesPadrao(fusoHorario = detectarFusoNavegador()): Configuracoes {
  return {
    id: ID_CONFIGURACOES,
    metaMensalHoras: null,
    fusoHorario,
    somAtivo: true,
    somId: SOM_PADRAO,
    volume: 0.7,
    notificacoesAtivas: false,
    ultimoBackupEm: null,
    ritmoEstudo: RITMO_PADRAO,
    intervalosRevisaoDias: [...INTERVALOS_PADRAO],
    metaDoMes: null,
    minutosPorDia: null,
    ajustesDia: [],
    blocoMinimoMin: BLOCO_MINIMO_PADRAO,
    schemaVersion: SCHEMA_VERSION,
  }
}

/**
 * Cria a linha padrão de configurações se ela ainda não existir.
 * Nunca sobrescreve um valor existente: só completa campos que faltarem (a
 * versão de teste da Fase 10 gravava o formato 2 sem as horas de estudo). Retorna `true` quando criou
 * (ou seja, na primeira execução do app).
 */
export async function garantirConfiguracoesPadrao(): Promise<boolean> {
  return db.transaction('rw', db.configuracoes, async () => {
    const existente = await db.configuracoes.get(ID_CONFIGURACOES)
    const padrao = criarConfiguracoesPadrao()
    if (existente) {
      if (Object.keys(padrao).some((campo) => !(campo in existente))) {
        await db.configuracoes.put({ ...padrao, ...existente })
      }
      return false
    }
    await db.configuracoes.add(padrao)
    return true
  })
}

export async function obterConfiguracoes(): Promise<Configuracoes | undefined> {
  return db.configuracoes.get(ID_CONFIGURACOES)
}

/** Data de hoje no fuso configurado. Pode ser chamada dentro de uma transação. */
export async function hojeNoFuso(agora: Date): Promise<string> {
  const configuracoes = await db.configuracoes.get(ID_CONFIGURACOES)
  return dataNoFuso(agora, configuracoes?.fusoHorario ?? FUSO_PADRAO)
}

/** Ritmo de estudo do app inteiro (RN77). */
export async function definirRitmo(ritmo: RitmoEstudo): Promise<void> {
  await db.configuracoes.update(ID_CONFIGURACOES, { ritmoEstudo: ritmo })
}

/** Intervalos das revisões, em dias (RN68). As próximas revisões são recalculadas na hora. */
export async function definirIntervalos(dias: number[]): Promise<void> {
  const intervalosRevisaoDias = validarOuFalhar(esquemaIntervalos, dias)
  await db.configuracoes.update(ID_CONFIGURACOES, { intervalosRevisaoDias })
}

/**
 * Grava a meta mensal em horas (RN08). Não aceita apagar a meta: só valores
 * de 0,5 a 744. Não altera nenhum tempo já estudado.
 */
export async function definirMetaMensal(horas: number): Promise<void> {
  const meta = validarOuFalhar(esquemaMetaMensal, horas)
  await db.configuracoes.update(ID_CONFIGURACOES, { metaMensalHoras: meta })
}

/** Horas de estudo de segunda a domingo; `null` desliga o calendário (RN99). */
export async function definirMinutosPorDia(minutos: number[] | null): Promise<void> {
  const minutosPorDia = minutos === null ? null : validarOuFalhar(esquemaMinutosPorDia, minutos)
  await db.configuracoes.update(ID_CONFIGURACOES, { minutosPorDia })
}

/** Menor tempo de uma matéria num dia do calendário (RN102). */
export async function definirBlocoMinimo(minutos: number): Promise<void> {
  const blocoMinimoMin = validarOuFalhar(esquemaBlocoMinimo, minutos)
  await db.configuracoes.update(ID_CONFIGURACOES, { blocoMinimoMin })
}

/** Horas de um dia só, 0 para folga ou `null` para voltar ao padrão (RN100). */
export async function ajustarDia(data: string, minutos: number | null): Promise<void> {
  if (minutos !== null) validarOuFalhar(esquemaAjuste, { data, minutos })
  await db.transaction('rw', db.configuracoes, async () => {
    const configuracoes = await db.configuracoes.get(ID_CONFIGURACOES)
    if (!configuracoes) return
    await db.configuracoes.update(ID_CONFIGURACOES, {
      ajustesDia: comAjuste(configuracoes.ajustesDia, data, minutos),
    })
  })
}

/** Liga ou desliga as notificações do sistema (RN39). */
export async function definirNotificacoesAtivas(ativas: boolean): Promise<void> {
  await db.configuracoes.update(ID_CONFIGURACOES, { notificacoesAtivas: ativas })
}

/**
 * Troca o fuso horário (RN37). Afeta a exibição e os registros novos; nenhum
 * registro já gravado é alterado (a `data` deles continua a mesma).
 */
export async function definirFuso(fuso: string): Promise<string> {
  const canonico = canonizarFuso(fuso)
  if (!canonico) throw new ErroNegocio('Fuso horário desconhecido. Escolha um da lista.')
  await db.configuracoes.update(ID_CONFIGURACOES, { fusoHorario: canonico })
  return canonico
}

const esquemaSom = z
  .object({
    somAtivo: z.boolean(),
    somId: z.enum(
      SONS.map((som) => som.id),
      { error: 'Som desconhecido.' },
    ),
    volume: z.number().min(0, 'Volume inválido.').max(1, 'Volume inválido.'),
  })
  .partial()

export type PreferenciasSomParciais = z.input<typeof esquemaSom>

/** Liga/desliga o som, escolhe o som e o volume (RN38). */
export async function definirSom(preferencias: PreferenciasSomParciais): Promise<void> {
  const dados = validarOuFalhar(esquemaSom, preferencias)
  await db.configuracoes.update(ID_CONFIGURACOES, dados)
}
