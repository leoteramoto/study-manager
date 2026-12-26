import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftIcon, TriangleAlertIcon } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { obterConfiguracoes } from '@/db/configuracoesRepositorio'
import { lerEstadoCadastro } from '@/db/editalRepositorio'
import { ErroNegocio } from '@/db/erros'
import { listarMaterias } from '@/db/materiasRepositorio'
import { listarObjetivos } from '@/db/objetivosRepositorio'
import { listarPlanejamento } from '@/db/planejamentoRepositorio'
import { chaveComparacao, normalizarNome } from '@/domain/codigo'
import { type AnaliseEdital, analisarEdital, type Edital } from '@/domain/edital'
import {
  aplicarTopicosDigitados,
  type Conferencia,
  juntarMaterias,
  nomesRepetidos,
  type MateriaConferencia,
  montarEdital,
  parteDaMeta,
  problemasDaConferencia,
} from '@/domain/leitorEdital/conferencia'
import { DialogoEdital } from '@/features/topicos/DialogoEdital'
import { formatarDecimal } from '@/lib/formatacao'
import { useExecutar } from '@/lib/useExecutar'
import { CamposConcurso, type DadosConcursoDigitados } from './CamposConcurso'
import { ItemConferencia } from './ItemConferencia'

interface Props {
  conferencia: Conferencia
  /** `null` = o edital só tem um cargo. */
  cargo: string | null
  onTrocarCargo: () => void
  onConcluir: () => void
}

/** Conferência do que foi lido, antes de gravar (RN111, RN112). */
export function PassoConferencia({ conferencia, cargo, onTrocarCargo, onConcluir }: Props) {
  const id = useId()
  const objetivos = useLiveQuery(listarObjetivos)
  const cadastradas = useLiveQuery(listarMaterias)
  const planejamento = useLiveQuery(listarPlanejamento)
  const configuracoes = useLiveQuery(obterConfiguracoes)
  const { erro, executar, limparErro } = useExecutar()
  const [materias, setMaterias] = useState(conferencia.materias)
  const [digitados, setDigitados] = useState<DadosConcursoDigitados>({
    objetivoId: null,
    nome: conferencia.sigla,
    sigla: conferencia.sigla,
    dataProva: conferencia.dataProva ?? '',
  })
  const [aberto, setAberto] = useState<{ edital: Edital; analise: AnaliseEdital } | null>(null)

  const ativos = useMemo(() => (objetivos ?? []).filter((o) => o.ativo), [objetivos])
  const mesmaSigla = ativos.find(
    (o) => chaveComparacao(o.sigla) === chaveComparacao(digitados.sigla),
  )
  // Sem escolha do usuário, vale o objetivo que já tem a sigla do edital.
  const existente =
    digitados.objetivoId === null
      ? mesmaSigla
      : ativos.find((objetivo) => objetivo.id === digitados.objetivoId)

  const problemas = useMemo(() => problemasDaConferencia(materias), [materias])
  const repetidas = useMemo(() => nomesRepetidos(materias), [materias])
  const juntar = (chave: number, destino: MateriaConferencia | undefined) => {
    if (destino) setMaterias((atuais) => juntarMaterias(atuais, chave, destino.chave))
  }
  const incluidas = materias.filter((m) => m.incluir)
  const totalTopicos = incluidas.reduce((soma, m) => soma + m.topicos.length, 0)

  // Matérias do mês que não são deste edital também dividem a meta.
  const nomes = new Set(incluidas.map((m) => chaveComparacao(normalizarNome(m.nome))))
  const outrosPesos = (planejamento ?? []).reduce((soma, { materiaId, peso }) => {
    const materia = cadastradas?.find((m) => m.id === materiaId)
    const doEdital =
      materia?.objetivoId === existente?.id && nomes.has(chaveComparacao(materia?.nome ?? ''))
    return doEdital ? soma : soma + peso
  }, 0)
  const partes = parteDaMeta(materias, outrosPesos)
  const parteDoEdital = [...partes.values()].reduce((soma, parte) => soma + parte, 0)
  const meta = configuracoes?.metaMensalHoras ?? null

  const horas = (chave: number): string | null => {
    const parte = partes.get(chave)
    if (parte === undefined || meta === null) return null
    return `≈ ${formatarDecimal(Math.round((parte * meta) / 10) / 10)} h no mês`
  }
  const trocar = (nova: MateriaConferencia) => {
    setMaterias((atuais) => atuais.map((m) => (m.chave === nova.chave ? nova : m)))
  }

  const continuar = () =>
    executar(async () => {
      const { nome, sigla, dataProva } = digitados
      const montado = montarEdital(
        {
          nome: existente?.nome ?? nome,
          sigla: existente?.sigla ?? sigla,
          dataProva: dataProva === '' ? null : dataProva,
          // Sem campo na tela, para não confundir; muda-se ao editar o objetivo.
          descontoPorErro: conferencia.descontoPorErro,
        },
        materias,
        () => crypto.randomUUID(),
      )
      if (!montado.ok) throw new ErroNegocio(montado.erro)
      const edital = montado.valor
      setAberto({ edital, analise: analisarEdital(edital, await lerEstadoCadastro()) })
    })

  if (!objetivos || !cadastradas || !planejamento || !configuracoes) {
    return <p className="text-muted-foreground">Carregando…</p>
  }
  const semIdentificacao =
    !existente && (digitados.nome.trim() === '' || digitados.sigla.trim() === '')

  return (
    <div className="grid gap-6">
      <CamposConcurso
        objetivos={ativos}
        existente={existente ?? null}
        valores={digitados}
        onMudar={setDigitados}
      />

      <section aria-labelledby={`${id}-materias`} className="grid gap-3">
        <div className="grid gap-1">
          <h2 id={`${id}-materias`} className="text-lg font-semibold">
            Confira as matérias
          </h2>
          {cargo !== null && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-1">
              <p className="min-w-0 text-sm wrap-break-word">{cargo}</p>
              <Button variant="outline" size="sm" onClick={onTrocarCargo}>
                <ArrowLeftIcon />
                Trocar cargo
              </Button>
            </div>
          )}
          <p role="status" className="text-sm text-muted-foreground">
            {incluidas.length} {incluidas.length === 1 ? 'matéria' : 'matérias'} e {totalTopicos}{' '}
            {totalTopicos === 1 ? 'tópico' : 'tópicos'}. O peso, que divide as horas do mês, é o
            número de questões vezes o peso de cada questão, e você pode mudar.
          </p>
          {outrosPesos > 0 && incluidas.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Com estes pesos, o edital fica com {Math.round(parteDoEdital)}% das horas do mês; as
              outras matérias que você já estuda, com {100 - Math.round(parteDoEdital)}%.
            </p>
          )}
        </div>
        {conferencia.avisos.map((aviso) => (
          <p key={aviso} className="flex gap-2 text-sm">
            <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {aviso}
          </p>
        ))}
        <ul aria-label="Matérias do edital" className="grid gap-2">
          {materias.map((materia, indice) => (
            <ItemConferencia
              key={materia.chave}
              materia={materia}
              problema={problemas.get(materia.chave) ?? null}
              horas={horas(materia.chave)}
              primeira={indice === 0}
              onMudar={trocar}
              onTopicos={(texto) => {
                setMaterias((atuais) => aplicarTopicosDigitados(atuais, materia.chave, texto))
              }}
              onJuntar={() => {
                juntar(materia.chave, materias[indice - 1])
              }}
              onJuntarIgual={
                repetidas.has(materia.chave)
                  ? () => {
                      juntar(materia.chave, repetidas.get(materia.chave))
                    }
                  : null
              }
            />
          ))}
        </ul>
      </section>

      {conferencia.soltas.length > 0 && (
        <Card className="py-4">
          <CardContent>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">
                Trechos que ficaram de fora ({conferencia.soltas.length}{' '}
                {conferencia.soltas.length === 1 ? 'linha' : 'linhas'})
              </summary>
              <p className="mt-2 max-h-96 overflow-y-auto wrap-break-word whitespace-pre-line text-muted-foreground">
                {conferencia.soltas.join('\n')}
              </p>
            </details>
          </CardContent>
        </Card>
      )}

      {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          disabled={problemas.size > 0 || incluidas.length === 0 || semIdentificacao}
          onClick={() => void continuar()}
        >
          Continuar
        </Button>
        <p className="text-sm text-muted-foreground">
          {problemas.size > 0
            ? 'Corrija as matérias marcadas em vermelho para continuar.'
            : semIdentificacao
              ? 'Informe o nome e a sigla do concurso para continuar.'
              : 'Nada foi gravado ainda.'}
        </p>
      </div>

      {aberto && (
        <DialogoEdital
          {...aberto}
          casarPorTitulo
          onFechar={() => {
            setAberto(null)
          }}
          onConcluir={() => {
            setAberto(null)
            onConcluir()
          }}
        />
      )}
    </div>
  )
}
