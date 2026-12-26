import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lerPdf, MENSAGENS_PDF, TAMANHO_MAXIMO_PDF_BYTES } from './pdf'

const biblioteca = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
}))
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => biblioteca)
vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', () => ({ default: '/worker.mjs' }))

const FRASE = 'LÍNGUA PORTUGUESA: 1 Compreensão de textos. 2 Ortografia.'
const destruir = vi.fn(() => Promise.resolve())

function documento(paginas: unknown[][], numPages = paginas.length) {
  biblioteca.getDocument.mockReturnValue({
    promise: Promise.resolve({
      numPages,
      getPage: (numero: number) =>
        Promise.resolve({
          getTextContent: () => Promise.resolve({ items: paginas[numero - 1] ?? [] }),
          cleanup: () => undefined,
        }),
    }),
    destroy: destruir,
  })
}

function falha(nome: string) {
  const erro = Object.assign(new Error('detalhe em inglês'), { name: nome })
  const promise = Promise.reject(erro)
  promise.catch(() => undefined)
  biblioteca.getDocument.mockReturnValue({ promise, destroy: destruir })
}

const item = (str: string, x = 50, y = 700) => ({
  str,
  transform: [9, 0, 0, 9, x, y],
  width: 200,
})
const arquivo = () => new File(['%PDF'], 'edital.pdf')

beforeEach(() => {
  vi.clearAllMocks()
})

describe('lerPdf (RN108)', () => {
  it('devolve o texto com a posição, página por página, e avisa o andamento', async () => {
    documento([[item(FRASE), { type: 'beginMarkedContent' }], [item(FRASE, 60, 500)]])
    const andamento = vi.fn()
    await expect(lerPdf(arquivo(), andamento)).resolves.toEqual([
      [{ texto: FRASE, x: 50, y: 700, largura: 200 }],
      [{ texto: FRASE, x: 60, y: 500, largura: 200 }],
    ])
    expect(andamento.mock.calls).toEqual([
      [1, 2],
      [2, 2],
    ])
    expect(biblioteca.GlobalWorkerOptions.workerSrc).toBe('/worker.mjs')
    expect(destruir).toHaveBeenCalledOnce()
  })

  it('recusa um arquivo grande demais sem ler', async () => {
    const grande = arquivo()
    Object.defineProperty(grande, 'size', { value: TAMANHO_MAXIMO_PDF_BYTES + 1 })
    await expect(lerPdf(grande)).rejects.toThrow(MENSAGENS_PDF.grande)
    expect(biblioteca.getDocument).not.toHaveBeenCalled()
  })

  it('explica PDF digitalizado, com páginas demais, com senha e inválido', async () => {
    documento([[item(' ')], []])
    await expect(lerPdf(arquivo())).rejects.toThrow(MENSAGENS_PDF.imagem)
    documento([], 601)
    await expect(lerPdf(arquivo())).rejects.toThrow(MENSAGENS_PDF.paginas)
    falha('PasswordException')
    await expect(lerPdf(arquivo())).rejects.toThrow(MENSAGENS_PDF.senha)
    falha('InvalidPDFException')
    await expect(lerPdf(arquivo())).rejects.toThrow(MENSAGENS_PDF.invalido)
    expect(destruir).toHaveBeenCalledTimes(4)
  })
})
