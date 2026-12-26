// Gera um PDF simples (Helvetica, uma coluna) para os testes do edital, sem
// guardar no repositório o edital de nenhum órgão.

/** Edital fictício: dois cargos, total de questões por parte e cronograma. */
export const EDITAL_FICTICIO = [
  [
    'ÓRGÃO DE EXEMPLO (ORGEX)',
    'EDITAL Nº 1, DE 2 DE JANEIRO DE 2027',
    '',
    '7.1 A nota será de 1,00 ponto no acerto e de 1,00 ponto negativo no erro.',
    '7.2 São 20 (vinte) questões de Conhecimentos Básicos e 60 (sessenta) questões de Conhecimentos Específicos.',
  ],
  [
    'ANEXO I – CONTEÚDO PROGRAMÁTICO',
    '',
    'CONHECIMENTOS BÁSICOS',
    '',
    'LÍNGUA PORTUGUESA: 1 Compreensão de textos. 2 Ortografia. 2.1 Crase.',
    '',
    'CONHECIMENTOS ESPECÍFICOS',
    '',
    'CARGO 1: AUDITOR',
    '',
    'DIREITO ADMINISTRATIVO: 1 Atos. 2 Poderes.',
    '',
    'CONTABILIDADE: 1 Balanço. 2 Custos.',
    '',
    'CARGO 2: TÉCNICO',
    '',
    'ARQUIVOLOGIA: 1 Protocolo.',
  ],
  ['ANEXO II – CRONOGRAMA', '', 'Aplicação das provas objetivas: 18/4/2027'],
]

function conteudoDaPagina(linhas: readonly string[]): string {
  const comandos = linhas.flatMap((linha, i) => {
    if (linha === '') return []
    const texto = linha.replace(/–/g, '\x96').replace(/[\\()]/g, '\\$&')
    return [`BT /F1 9 Tf 50 ${String(780 - i * 14)} Td (${texto}) Tj ET`]
  })
  return comandos.join('\n')
}

export function gerarPdf(paginas: readonly (readonly string[])[]): Buffer {
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${String(paginas.length)} /Kids [${paginas
      .map((_, i) => `${String(4 + i * 2)} 0 R`)
      .join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ...paginas.flatMap((linhas, i) => {
      const conteudo = conteudoDaPagina(linhas)
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${String(5 + i * 2)} 0 R >>`,
        `<< /Length ${String(conteudo.length)} >>\nstream\n${conteudo}\nendstream`,
      ]
    }),
  ]
  let arquivo = '%PDF-1.4\n'
  const posicoes = objetos.map((objeto, i) => {
    const posicao = arquivo.length
    arquivo += `${String(i + 1)} 0 obj\n${objeto}\nendobj\n`
    return posicao
  })
  const inicioDaTabela = arquivo.length
  arquivo += `xref\n0 ${String(objetos.length + 1)}\n0000000000 65535 f \n`
  arquivo += posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')
  arquivo += `trailer\n<< /Size ${String(objetos.length + 1)} /Root 1 0 R >>\nstartxref\n${String(inicioDaTabela)}\n%%EOF\n`
  return Buffer.from(arquivo, 'latin1')
}

/** Arquivo pronto para o `setInputFiles`. */
export function arquivoPdf(paginas: readonly (readonly string[])[] = EDITAL_FICTICIO) {
  return { name: 'edital.pdf', mimeType: 'application/pdf', buffer: gerarPdf(paginas) }
}
