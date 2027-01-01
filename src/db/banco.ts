import Dexie, { type EntityTable, type Transaction } from 'dexie'
import { VERSAO_SCHEMA } from '@/domain/backup'
import {
  converterCadastroV3,
  converterConfiguracoes,
  converterConfiguracoesV2,
  converterConfiguracoesV3,
  converterMateria,
  converterMateriaV2,
  converterObjetivo,
} from '@/domain/migracao'
import type {
  Configuracoes,
  ItemPlanejamento,
  Marcacao,
  Materia,
  Objetivo,
  Questoes,
  Registro,
  SessaoAtiva,
  Topico,
} from './tipos'

export const NOME_BANCO = 'study-manager'
/** Versão do formato dos dados, a mesma do arquivo de backup (RN32). */
export const SCHEMA_VERSION = VERSAO_SCHEMA

export type BancoStudyManager = Dexie & {
  objetivos: EntityTable<Objetivo, 'id'>
  materias: EntityTable<Materia, 'id'>
  planejamento: EntityTable<ItemPlanejamento, 'materiaId'>
  registros: EntityTable<Registro, 'id'>
  sessaoAtiva: EntityTable<SessaoAtiva, 'id'>
  configuracoes: EntityTable<Configuracoes, 'id'>
  topicos: EntityTable<Topico, 'id'>
  marcacoes: EntityTable<Marcacao, 'id'>
  questoes: EntityTable<Questoes, 'id'>
}

async function converterTabela(
  transacao: Transaction,
  tabela: string,
  converter: (linha: object) => object,
): Promise<void> {
  await transacao
    .table<object>(tabela)
    .toCollection()
    .modify((linha) => {
      Object.assign(linha, converter(linha))
    })
}

/**
 * Cria uma conexão com o banco. O app usa uma só (`db`); os testes abrem uma
 * segunda para simular outra aba.
 */
export function criarBanco(nome = NOME_BANCO): BancoStudyManager {
  const banco = new Dexie(nome) as BancoStudyManager
  // Versão 1 do schema. Novas versões devem ser adicionadas abaixo com
  // banco.version(n).stores(...).upgrade(...), sem alterar esta.
  banco.version(1).stores({
    objetivos: 'id, &sigla, ordem',
    materias: 'id, &codigo, objetivoId, [objetivoId+ordem]',
    planejamento: 'materiaId',
    registros: 'id, data, materiaId, [materiaId+data]',
    sessaoAtiva: 'id',
    configuracoes: 'id',
  })
  // Versão 2 (Fase 10): tópicos, marcações e questões. A conversão é uma
  // transação só e só roda depois da cópia dos dados (RN97, `conversao.ts`).
  banco
    .version(2)
    .stores({
      topicos: 'id, materiaId',
      marcacoes: 'id, topicoId',
      questoes: 'id, materiaId, topicoId, data',
    })
    .upgrade(async (transacao) => {
      await converterTabela(transacao, 'objetivos', converterObjetivo)
      await converterTabela(transacao, 'materias', converterMateria)
      await converterTabela(transacao, 'configuracoes', converterConfiguracoes)
    })
  // Versão 3: questões e peso do edital em cada matéria (RN113). Nenhum índice novo.
  banco
    .version(3)
    .stores({})
    .upgrade(async (transacao) => {
      await converterTabela(transacao, 'materias', converterMateriaV2)
      await converterTabela(transacao, 'configuracoes', converterConfiguracoesV2)
    })
  // Versão 4: ids equivalentes em objetivos e matérias (RN57). Nenhum índice novo.
  banco
    .version(4)
    .stores({})
    .upgrade(async (transacao) => {
      await converterTabela(transacao, 'objetivos', converterCadastroV3)
      await converterTabela(transacao, 'materias', converterCadastroV3)
      await converterTabela(transacao, 'configuracoes', converterConfiguracoesV3)
    })
  return banco
}

export const db = criarBanco()
