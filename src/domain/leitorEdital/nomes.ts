// Nomes de matéria no edital: comparação tolerante e nome sugerido (RN111).
import { TAMANHO_MAXIMO_DESCRICAO, TAMANHO_MAXIMO_NOME } from '../cadastro'
import { normalizarNome, normalizarSigla, validarSigla } from '../codigo'

const PALAVRAS_FRACAS = new Set(
  'a as o os e de da do das dos em no na nos nas ao aos à às para por com nocoes'.split(' '),
)

function palavras(nome: string): string[] {
  return (
    nome
      .replace(/\(.*?\)/g, ' ')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((palavra) => palavra !== '' && !PALAVRAS_FRACAS.has(palavra))
      // "Banco de Dados" e "Bancos de Dados" são a mesma matéria.
      .map((palavra) => (palavra.length > 4 ? palavra.replace(/s$/, '') : palavra))
  )
}

/** Todas as palavras de `nome` estão em `texto`, em qualquer ordem. */
export function contemNome(texto: string, nome: string): boolean {
  const [noTexto, doNome] = [new Set(palavras(texto)), palavras(nome)]
  return doNome.length > 0 && doNome.every((palavra) => noTexto.has(palavra))
}

export function comecaCom(texto: string, nome: string): boolean {
  const inicio = palavras(nome).join(' ')
  return inicio !== '' && `${palavras(texto).join(' ')} `.startsWith(`${inicio} `)
}

/** O nome aparece inteiro no texto: "Professor I" não está em "Professor II". */
export function citaNome(texto: string, nome: string): boolean {
  const procurado = palavras(nome).join(' ')
  return procurado !== '' && ` ${palavras(texto).join(' ')} `.includes(` ${procurado} `)
}

/** De 0 (nada a ver) a 1 (iguais, sem contar acentos e "noções de"). */
export function semelhancaNomes(a: string, b: string): number {
  const deA = palavras(a)
  const deB = palavras(b)
  if (deA.length === 0 || deB.length === 0) return 0
  if (deA.join(' ') === deB.join(' ')) return 1
  // "Legislação e Código de Ética do MPES" × o nome do órgão por extenso.
  if (deA.length > 3 && deB.length > 3 && deA.slice(0, 3).join() === deB.slice(0, 3).join()) {
    return 0.8
  }
  const conjunto = new Set(deB)
  const comuns = new Set(deA.filter((palavra) => conjunto.has(palavra))).size
  return comuns / new Set([...deA, ...deB]).size
}

/** A partir daqui, dois nomes podem ser da mesma matéria. */
export const SEMELHANCA_MINIMA = 0.6

const SIGLAS = new Set(
  'TI TIC IA SQL BI LGPD RH SUS SUAS LRF CTN CLT CPC CPP CF ECA CNJ STF STJ TCU MPU AFO PPA LDO LOA ISO ITIL COBIT BIM RFB'.split(
    ' ',
  ),
)
const MINUSCULAS = new Set(
  'a as o os e de da do das dos em no na nos nas ao aos à às para por com ou sobre'.split(' '),
)

/** "LÍNGUA PORTUGUESA" → "Língua Portuguesa", mantendo as siglas. */
export function capitalizar(nome: string): string {
  const maiusculas = nome.match(/\p{Lu}/gu)?.length ?? 0
  const minusculas = nome.match(/\p{Ll}/gu)?.length ?? 0
  if (maiusculas < minusculas * 4) return nome
  let primeira = true
  return nome.replace(/[\p{L}\d]+/gu, (palavra) => {
    const minuscula = palavra.toLowerCase()
    const inicio = primeira
    primeira = false
    if (/\p{Ll}/u.test(palavra)) return palavra // "APIs", "PowerShell"
    if (SIGLAS.has(palavra) || /^[IVX]+$/.test(palavra)) {
      return !inicio && minuscula === 'i' ? 'I' : palavra
    }
    if (!/[AEIOUÁÉÍÓÚÂÊÔÃÕÀ]/.test(palavra) && palavra.length > 1) return palavra
    if (!inicio && MINUSCULAS.has(minuscula)) return minuscula
    return (minuscula[0]?.toUpperCase() ?? '') + minuscula.slice(1)
  })
}

export interface NomeSugerido {
  nome: string
  /** O nome inteiro do edital, quando não coube. */
  descricao: string | null
  /** "(SOMENTE PARA A PROVA DISCURSIVA)", "(EXCETO PARA …)". */
  ressalva: string | null
}

export function sugerirNome(original: string): NomeSugerido {
  const ressalva = /\(((?:SOMENTE|EXCETO|APENAS)\b[^)]*)\)/i.exec(original)
  const inteiro = normalizarNome(
    capitalizar(ressalva ? original.replace(ressalva[0], ' ').trim() : original),
  )
  const comum = { ressalva: ressalva ? capitalizar(ressalva[1] ?? '').toLowerCase() : null }
  if (inteiro.length <= TAMANHO_MAXIMO_NOME) return { nome: inteiro, descricao: null, ...comum }
  const trecho = inteiro.slice(0, TAMANHO_MAXIMO_NOME + 1)
  const corte = Math.max(trecho.lastIndexOf(', '), trecho.lastIndexOf(' e '))
  const nome = trecho
    .slice(0, corte > 15 ? corte : trecho.lastIndexOf(' ') > 0 ? trecho.lastIndexOf(' ') : 60)
    .replace(/\s*\([^)]*$/, '')
    .replace(/[\s,:–-]+$/, '')
  return { nome, descricao: inteiro.slice(0, TAMANHO_MAXIMO_DESCRICAO), ...comum }
}

const NAO_SIGLAS = new Set(
  'MEC DGP TAF CNJ CR GERAL ANALISTA TECNICO AUDITOR ESTADO CONCURSO PUBLICO CEBRASPE FGV FCC VUNESP IBFC AOCP IDIB IDECAN IADES IBADE QUADRIX CONSULPLAN FUNDATEC CESGRANRIO SELECON DE DO DA CPF RG PCD ANEXO EDITAL NBR CNPJ DOU UF AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(
    ' ',
  ),
)

/** Sigla do órgão: das primeiras linhas, a que mais aparece no edital. */
export function sugerirSigla(linhas: readonly { texto: string }[]): string {
  const inicio = linhas.slice(0, 40).map((linha) => linha.texto)
  const candidatas = inicio.flatMap((texto) =>
    [...texto.matchAll(/(?:\(|[-–/]\s*|\bda\s+)([A-Z][A-Za-z]{1,9})\b/g)].flatMap(
      ([, escrita = '']) => {
        const maiusculas = escrita.replace(/[^A-Z]/g, '').length
        const sigla = normalizarSigla(escrita)
        const vale = maiusculas >= 2 && validarSigla(sigla) === null && !NAO_SIGLAS.has(sigla)
        return vale ? [escrita] : []
      },
    ),
  )
  const texto = linhas.map((linha) => linha.texto).join(' ')
  let melhor = ''
  let vezes = 0
  for (const candidata of new Set(candidatas)) {
    const achadas = texto.split(new RegExp(`\\b${candidata}\\b`)).length
    if (achadas > vezes) {
      melhor = normalizarSigla(candidata)
      vezes = achadas
    }
  }
  return melhor
}
