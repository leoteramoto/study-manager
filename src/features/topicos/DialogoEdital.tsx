import { DownloadIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { gerarCopiaSeguranca } from '@/db/backupRepositorio'
import { importarEdital } from '@/db/editalRepositorio'
import { mensagemDeErro } from '@/db/erros'
import type { AnaliseEdital, Edital } from '@/domain/edital'
import { SEMELHANCA_MINIMA, semelhancaNomes } from '@/domain/leitorEdital/nomes'
import { formatarDataCurta } from '@/domain/tempo'
import { useComBackup } from '@/features/nuvem/useComBackup'
import { baixarArquivo } from '@/lib/download'
import { CLASSE_SELECT } from '@/lib/estilos'
import { formatarDecimal } from '@/lib/formatacao'
import { DialogoFormulario } from './DialogoFormulario'
import { ResultadoEdital } from './ResultadoEdital'

interface Props {
  edital: Edital
  analise: AnaliseEdital
  /** Edital lido do PDF: os tópicos são reconhecidos pelo título (RN113). */
  casarPorTitulo?: boolean
  onFechar: () => void
  /** Fechou depois de importar; sem ele, vale `onFechar`. */
  onConcluir?: () => void
}

/** Mudanças de data e desconto que o usuário pode aceitar ou não (RN90). */
function mudancasDoConcurso({ objetivo: doArquivo }: Edital, { objetivo }: AnaliseEdital) {
  if (!objetivo) return []
  const data = (valor: string | null) => (valor === null ? 'sem data' : formatarDataCurta(valor))
  const desconto = (valor: number | null) =>
    valor === null ? 'não informado' : formatarDecimal(valor)
  const mudancas: string[] = []
  if (doArquivo.dataProva !== null && doArquivo.dataProva !== objetivo.dataProva) {
    mudancas.push(`Data da prova: ${data(objetivo.dataProva)} → ${data(doArquivo.dataProva)}`)
  }
  if (
    doArquivo.descontoPorErro !== null &&
    doArquivo.descontoPorErro !== objetivo.descontoPorErro
  ) {
    mudancas.push(
      `Desconto por erro: ${desconto(objetivo.descontoPorErro)} → ${desconto(doArquivo.descontoPorErro)}`,
    )
  }
  return mudancas
}

/** Conferência da importação: nada é gravado antes de "Importar" (RN89 a RN91). */
export function DialogoEdital({
  edital,
  analise,
  casarPorTitulo = false,
  onFechar,
  onConcluir = onFechar,
}: Props) {
  const id = useId()
  const comBackup = useComBackup()
  const [ligacoes, setLigacoes] = useState<Record<number, string>>({})
  const [aceitar, setAceitar] = useState(true)
  const [estudar, setEstudar] = useState(true)
  const [usarPesos, setUsarPesos] = useState(true)
  const [copia, setCopia] = useState<'pendente' | 'gerando' | 'baixada'>('pendente')
  const [erroCopia, setErroCopia] = useState<string | null>(null)
  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof importarEdital>> | null>(
    null,
  )

  if (resultado)
    return <ResultadoEdital resultado={resultado} noMes={estudar} onFechar={onConcluir} />

  const { objetivo, temTopicos, correspondencias, livres } = analise
  const mudancas = mudancasDoConcurso(edital, analise)
  const totalTopicos = edital.materias.reduce((soma, m) => soma + m.topicos.length, 0)
  const semPar = edital.materias.flatMap((materia, indice) =>
    correspondencias[indice] ? [] : [{ materia, indice }],
  )
  const ligadas = Object.values(ligacoes)
  // Só há peso para trocar quando alguma matéria do edital já existe aqui.
  const temPesos = edital.materias.some(
    (materia, indice) => materia.peso !== null && (correspondencias[indice] ?? ligacoes[indice]),
  )
  const parecida = (nome: string) =>
    livres.find((livre) => semelhancaNomes(livre.nome, nome) >= SEMELHANCA_MINIMA)

  async function baixarCopia() {
    setErroCopia(null)
    setCopia('gerando')
    try {
      const arquivo = await gerarCopiaSeguranca(new Date(), 'antesDoEdital')
      baixarArquivo(arquivo.nome, arquivo.conteudo)
      setCopia('baixada')
    } catch (erro) {
      setErroCopia(mensagemDeErro(erro))
      setCopia('pendente')
    }
  }

  return (
    <DialogoFormulario
      titulo={`Importar edital: ${edital.objetivo.nome}`}
      descricao={
        objetivo
          ? `O edital entra no objetivo ${objetivo.nome} (${objetivo.sigla}). Seus estudos já registrados não mudam.`
          : `Será criado o objetivo ${edital.objetivo.nome} (${edital.objetivo.sigla}).`
      }
      rotuloSalvar="Importar"
      desabilitado={temTopicos && copia !== 'baixada'}
      onSalvar={() =>
        comBackup(async () => {
          const escolhas = {
            ligacoes: Object.fromEntries(Object.entries(ligacoes).filter(([, valor]) => valor)),
            aceitarDadosDoConcurso: aceitar,
            casarPorTitulo,
          }
          setResultado(await importarEdital(edital, escolhas, estudar, temPesos && usarPesos))
          return false // o resultado toma o lugar do formulário
        })
      }
      onFechar={onFechar}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Matérias no arquivo</dt>
        <dd>{edital.materias.length}</dd>
        <dt className="text-muted-foreground">Tópicos no arquivo</dt>
        <dd>{totalTopicos}</dd>
        {!objetivo && edital.objetivo.dataProva && (
          <>
            <dt className="text-muted-foreground">Data da prova</dt>
            <dd>{formatarDataCurta(edital.objetivo.dataProva)}</dd>
          </>
        )}
      </dl>

      {mudancas.length > 0 && (
        <div className="flex items-start gap-3">
          <Checkbox
            id={`${id}-concurso`}
            className="mt-0.5"
            checked={aceitar}
            onCheckedChange={(valor) => {
              setAceitar(valor === true)
            }}
          />
          <Label htmlFor={`${id}-concurso`} className="grid gap-1 leading-normal">
            Atualizar os dados do concurso
            {mudancas.map((mudanca) => (
              <span key={mudanca} className="font-normal text-muted-foreground">
                {mudanca}
              </span>
            ))}
          </Label>
        </div>
      )}

      {objetivo && semPar.length > 0 && (
        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium">Matérias que não existem com esse nome</legend>
          <p className="text-sm text-muted-foreground">
            Se for uma matéria que você já tem com outro nome, escolha-a: ela recebe o nome do
            edital e mantém todo o histórico.
          </p>
          {semPar.map(({ materia, indice }) => (
            <div key={materia.nome} className="grid gap-1.5">
              <Label htmlFor={`${id}-materia-${String(indice)}`}>{materia.nome}</Label>
              {!ligacoes[indice] && parecida(materia.nome) && (
                <p className="text-sm font-medium">
                  Parece com a sua matéria {parecida(materia.nome)?.nome}. É a mesma?
                </p>
              )}
              <select
                id={`${id}-materia-${String(indice)}`}
                className={CLASSE_SELECT}
                value={ligacoes[indice] ?? ''}
                onChange={(e) => {
                  setLigacoes({ ...ligacoes, [indice]: e.target.value })
                }}
              >
                <option value="">Criar matéria nova</option>
                {livres
                  .filter((m) => m.id === ligacoes[indice] || !ligadas.includes(m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      É a minha matéria {m.nome}
                      {m.ativo ? '' : ' (arquivada)'}
                    </option>
                  ))}
              </select>
            </div>
          ))}
        </fieldset>
      )}

      {temPesos && (
        <div className="flex items-center gap-3">
          <Checkbox
            id={`${id}-pesos`}
            checked={usarPesos}
            onCheckedChange={(valor) => {
              setUsarPesos(valor === true)
            }}
          />
          <Label htmlFor={`${id}-pesos`} className="leading-normal">
            Usar os pesos do edital também nas matérias que já estão no mês
          </Label>
        </div>
      )}

      {semPar.length > ligadas.filter(Boolean).length && (
        <div className="flex items-center gap-3">
          <Checkbox
            id={`${id}-estudar`}
            checked={estudar}
            onCheckedChange={(valor) => {
              setEstudar(valor === true)
            }}
          />
          <Label htmlFor={`${id}-estudar`} className="leading-normal">
            Estudar as matérias novas neste mês
          </Label>
        </div>
      )}

      {temTopicos && (
        <div className="grid gap-2 text-sm">
          <p>
            Este objetivo já tem tópicos. Baixe uma cópia dos seus dados antes de continuar: com
            ela, dá para voltar ao estado de agora em Configurações.
          </p>
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={copia === 'gerando'}
              onClick={() => void baixarCopia()}
            >
              <DownloadIcon />
              Baixar cópia dos dados atuais
            </Button>
          </div>
          {copia === 'baixada' && <p role="status">Cópia baixada.</p>}
          {erroCopia && (
            <p role="alert" className="text-destructive">
              {erroCopia}
            </p>
          )}
        </div>
      )}
    </DialogoFormulario>
  )
}
