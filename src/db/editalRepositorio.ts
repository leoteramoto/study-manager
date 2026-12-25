// Importação de edital (RN89–RN96): lê o cadastro, calcula e grava o que muda
// numa única transação. As regras ficam em `domain/edital`.
import Dexie from 'dexie'
import { db } from './banco'
import { ErroNegocio } from './erros'
import {
  type Edital,
  type EscolhasEdital,
  type EstadoCadastro,
  planejarImportacao,
  type ResumoEdital,
  semMudancas,
} from '@/domain/edital'

export async function lerEstadoCadastro(): Promise<EstadoCadastro> {
  const [objetivos, materias, topicos, questoes] = await Promise.all([
    db.objetivos.toArray(),
    db.materias.toArray(),
    db.topicos.toArray(),
    db.questoes.toArray(),
  ])
  return { objetivos, materias, topicos, questoes }
}

/**
 * Importa o edital. O cadastro é relido e o cálculo é refeito dentro da
 * transação: qualquer problema desfaz tudo. Devolve o que mudou.
 */
export async function importarEdital(
  edital: Edital,
  escolhas: EscolhasEdital,
  agora: Date = new Date(),
): Promise<ResumoEdital & { nadaMudou: boolean }> {
  const tabelas = [db.objetivos, db.materias, db.topicos, db.questoes]
  try {
    return await db.transaction('rw', tabelas, async () => {
      const plano = planejarImportacao(edital, await lerEstadoCadastro(), escolhas, agora, () =>
        crypto.randomUUID(),
      )
      if (!plano.ok) throw new ErroNegocio(plano.erro)
      const { objetivos, materias, topicos, questoes, resumo } = plano.valor
      await db.objetivos.bulkPut(objetivos)
      await db.materias.bulkPut(materias)
      await db.topicos.bulkPut(topicos)
      await db.questoes.bulkPut(questoes)
      return { ...resumo, nadaMudou: semMudancas(plano.valor) }
    })
  } catch (erro) {
    if (erro instanceof Dexie.BulkError) {
      throw new ErroNegocio('Não foi possível gravar o edital. Nada foi alterado.')
    }
    throw erro
  }
}
