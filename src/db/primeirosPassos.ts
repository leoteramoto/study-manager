// Primeiro passo do guia (RN106): objetivo, matérias e matérias do mês numa
// transação só. Um nome inválido desfaz tudo.
import { db } from './banco'
import { ErroNegocio } from './erros'
import { criarMateria } from './materiasRepositorio'
import { criarObjetivo } from './objetivosRepositorio'
import { corPadrao, type DadosObjetivo } from '@/domain/cadastro'
import { interpretarLista } from '@/domain/topicos'

/** `lista`: uma matéria por linha; linhas vazias e nomes repetidos são ignorados. */
export async function criarObjetivoComMaterias(dados: DadosObjetivo, lista: string): Promise<void> {
  const { novos, longos } = interpretarLista(lista, [])
  const nomes = [...novos, ...longos]
  if (nomes.length === 0) throw new ErroNegocio('Escreva pelo menos uma matéria.')
  await db.transaction('rw', [db.objetivos, db.materias, db.planejamento], async () => {
    const objetivo = await criarObjetivo(dados)
    const existentes = await db.materias.count()
    for (const [indice, nome] of nomes.entries()) {
      await criarMateria(
        objetivo.id,
        { nome, descricao: '', cor: corPadrao(existentes + indice) },
        true,
      )
    }
  })
}
