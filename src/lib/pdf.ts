// Texto de um PDF, lido no próprio aparelho com o pdf.js (RN108). O arquivo não
// sai do navegador. A biblioteca só é baixada quando alguém escolhe um PDF.
import { ErroNegocio } from '@/db/erros'
import type { PedacoTexto } from '@/domain/leitorEdital/linhas'

export const TAMANHO_MAXIMO_PDF_BYTES = 50 * 1024 * 1024
const MAXIMO_PAGINAS = 600
/** Abaixo disso por página, em média, o PDF é imagem digitalizada. */
const MINIMO_CARACTERES_POR_PAGINA = 40

export const MENSAGENS_PDF = {
  grande: 'O PDF é grande demais (limite de 50 MB).',
  paginas: `O PDF tem páginas demais (limite de ${String(MAXIMO_PAGINAS)}).`,
  invalido: 'Não consegui abrir este arquivo. Confira se ele é um PDF e se abre normalmente.',
  senha: 'Este PDF tem senha. Salve uma cópia sem senha e tente de novo.',
  imagem:
    'Este PDF é uma imagem digitalizada, sem texto para ler. Procure a versão original no site da banca, cole o texto ou use a ajuda de uma IA.',
  biblioteca:
    'Não foi possível carregar o leitor de PDF. Verifique a internet e tente de novo; depois da primeira vez, ele funciona sem conexão.',
} as const

async function carregarBiblioteca() {
  try {
    const [pdfjs, { default: worker }] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ])
    pdfjs.GlobalWorkerOptions.workerSrc = worker
    return pdfjs
  } catch {
    throw new ErroNegocio(MENSAGENS_PDF.biblioteca)
  }
}

/** Pedaços de texto de cada página, com a posição. */
export async function lerPdf(
  arquivo: File,
  aoLerPagina: (pagina: number, total: number) => void = () => undefined,
): Promise<PedacoTexto[][]> {
  if (arquivo.size > TAMANHO_MAXIMO_PDF_BYTES) throw new ErroNegocio(MENSAGENS_PDF.grande)
  const dados = new Uint8Array(await arquivo.arrayBuffer())
  const pdfjs = await carregarBiblioteca()
  const tarefa = pdfjs.getDocument({ data: dados, verbosity: 0 })
  try {
    const documento = await tarefa.promise
    if (documento.numPages > MAXIMO_PAGINAS) throw new ErroNegocio(MENSAGENS_PDF.paginas)
    const paginas: PedacoTexto[][] = []
    let caracteres = 0
    for (let numero = 1; numero <= documento.numPages; numero++) {
      const pagina = await documento.getPage(numero)
      const { items } = await pagina.getTextContent()
      const pedacos = items.flatMap((item): PedacoTexto[] => {
        if (!('str' in item)) return []
        const [x, y] = item.transform.slice(4) as unknown[]
        if (typeof x !== 'number' || typeof y !== 'number') return []
        caracteres += item.str.trim().length
        return [{ texto: item.str, x, y, largura: item.width }]
      })
      paginas.push(pedacos)
      pagina.cleanup()
      aoLerPagina(numero, documento.numPages)
    }
    if (caracteres < documento.numPages * MINIMO_CARACTERES_POR_PAGINA) {
      throw new ErroNegocio(MENSAGENS_PDF.imagem)
    }
    return paginas
  } catch (erro) {
    if (erro instanceof ErroNegocio) throw erro
    const nome = erro instanceof Error ? erro.name : ''
    throw new ErroNegocio(
      nome === 'PasswordException' ? MENSAGENS_PDF.senha : MENSAGENS_PDF.invalido,
    )
  } finally {
    await tarefa.destroy()
  }
}
