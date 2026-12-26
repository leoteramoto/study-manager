// Reserva para editais que o leitor não entende (RN114): o app monta o pedido,
// o usuário leva à IA que preferir e cola a resposta, que é dado não confiável.
import { z } from 'zod'
import type { Resultado } from '../backup'
import { PESO_MAXIMO } from '../calculos'
import { dataValida } from '../tempo'
import { type Conferencia, limitarPeso } from './conferencia'
import { DETALHE_PADRAO, lerLinhaTopico } from './itens'
import { sugerirNome } from './nomes'

export const TAMANHO_MAXIMO_RESPOSTA = 2_000_000

export function montarPedidoIa(cargo: string): string {
  return `Leia o edital de concurso em anexo e responda só com um JSON, sem nenhum texto antes ou depois.

Cargo: ${cargo.trim() === '' ? 'pergunte-me o cargo antes de responder, se houver mais de um' : cargo.trim()}

Formato:
{
  "sigla": "sigla do órgão, até 10 letras",
  "dataProva": "AAAA-MM-DD ou null",
  "descontoPorErro": "pontos perdidos por resposta errada, de 0 a 1, ou null",
  "materias": [
    {
      "nome": "nome da matéria",
      "bloco": "Conhecimentos básicos, Conhecimentos específicos ou null",
      "questoes": "número de questões ou null",
      "pesoQuestao": "peso de cada questão ou null",
      "topicos": ["1 Primeiro tópico", "1.1 Subtópico", "2 Segundo tópico"]
    }
  ]
}

Regras:
- Traga só as matérias do cargo, inclusive as comuns a todos os cargos.
- Copie os tópicos do conteúdo programático palavra por palavra, na ordem, com a numeração do edital. Não resuma, não junte e não invente.
- Se o texto não for numerado, faça um tópico para cada frase ou assunto.
- Se o edital não informar um dado, use null. Não estime.
- Números sem aspas.`
}

const esquemaResposta = z.object({
  sigla: z.string().max(200).nullish(),
  dataProva: z.string().max(40).nullish(),
  descontoPorErro: z.number().nullish(),
  materias: z
    .array(
      z.object({
        nome: z.string().trim().min(1).max(500),
        bloco: z.string().max(120).nullish(),
        questoes: z.number().nullish(),
        pesoQuestao: z.number().nullish(),
        topicos: z.array(z.string().max(5000)).max(5000),
      }),
    )
    .min(1)
    .max(100),
})

const ERRO =
  'Não consegui ler a resposta. Copie o JSON inteiro, da primeira chave "{" até a última "}".'

/** Aceita o JSON dentro de um bloco de código ou com texto em volta. */
export function lerRespostaIa(texto: string): Resultado<Conferencia> {
  if (texto.length > TAMANHO_MAXIMO_RESPOSTA) {
    return { ok: false, erro: 'A resposta é grande demais para ser um edital.' }
  }
  let bruto: unknown
  try {
    bruto = JSON.parse(texto.slice(texto.indexOf('{'), texto.lastIndexOf('}') + 1)) as unknown
  } catch {
    return { ok: false, erro: ERRO }
  }
  const lido = esquemaResposta.safeParse(bruto)
  if (!lido.success) return { ok: false, erro: ERRO }
  const { sigla, dataProva, descontoPorErro, materias } = lido.data
  const desconto = descontoPorErro ?? null
  return {
    ok: true,
    valor: {
      sigla: (sigla ?? '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 10),
      dataProva: dataProva && dataValida(dataProva) ? dataProva : null,
      descontoPorErro: desconto !== null && desconto >= 0 && desconto <= 1 ? desconto : null,
      materias: materias.map((materia, chave) => {
        const { nome, descricao } = sugerirNome(materia.nome)
        const informadas = materia.questoes ?? null
        const questoes =
          informadas !== null &&
          Number.isInteger(informadas) &&
          informadas > 0 &&
          informadas <= 1000
            ? informadas
            : null
        const pesoLido = materia.pesoQuestao ?? 1
        const pesoQuestao = pesoLido > 0 && pesoLido <= PESO_MAXIMO ? pesoLido : 1
        return {
          chave,
          incluir: true,
          nome,
          descricao,
          bloco: materia.bloco?.trim() ? materia.bloco.trim() : null,
          pagina: null,
          original: null,
          itens: null,
          detalhe: DETALHE_PADRAO,
          topicos: materia.topicos.map(lerLinhaTopico).filter((topico) => topico !== null),
          questoes,
          pesoQuestao,
          peso: questoes === null ? null : limitarPeso(questoes * pesoQuestao),
          avisos: [],
        }
      }),
      avisos: ['Lido por uma IA, que pode errar ou resumir: compare com o edital.'],
      soltas: [],
    },
  }
}
