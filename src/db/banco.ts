import Dexie, { type EntityTable } from 'dexie'
import { VERSAO_SCHEMA } from '@/domain/backup'
import { converterConfiguracoes, converterMateria, converterObjetivo } from '@/domain/migracao'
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
      const converter = (tabela: string, converterLinha: (linha: object) => object) =>
        transacao
          .table<object>(tabela)
          .toCollection()
          .modify((linha) => {
            Object.assign(linha, converterLinha(linha))
          })
      await converter('objetivos', converterObjetivo)
      await converter('materias', converterMateria)
      await converter('configuracoes', converterConfiguracoes)
    })
  return banco
}

export const db = criarBanco()
