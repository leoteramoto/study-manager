import { useId, useState, type SyntheticEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { mensagemDeErro } from '@/db/erros'
import { criarObjetivo, definirConcurso, renomearObjetivo } from '@/db/objetivosRepositorio'
import type { Objetivo } from '@/db/tipos'
import {
  esquemaConcurso,
  esquemaObjetivo,
  esquemaRenomearObjetivo,
  TAMANHO_MAXIMO_NOME,
} from '@/domain/cadastro'
import { interpretarNumeroBr } from '@/domain/calculos'
import { TAMANHO_MAXIMO_SIGLA } from '@/domain/codigo'
import { errosPorCampo } from '@/lib/formulario'
import { formatarDecimal } from '@/lib/formatacao'

interface Props {
  /** Ausente ao criar; presente ao editar. */
  objetivo?: Objetivo
  onFechar: () => void
}

/** Criar ou editar objetivo, com os dados do concurso (RN62). A sigla não muda (RN01). */
export function DialogoObjetivo({ objetivo, onFechar }: Props) {
  const id = useId()
  const [nome, setNome] = useState(objetivo?.nome ?? '')
  const [sigla, setSigla] = useState(objetivo?.sigla ?? '')
  const [dataProva, setDataProva] = useState(objetivo?.dataProva ?? '')
  const [desconto, setDesconto] = useState(
    objetivo?.descontoPorErro == null ? '' : formatarDecimal(objetivo.descontoPorErro),
  )
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  async function salvar(evento: SyntheticEvent) {
    evento.preventDefault()
    setErro(null)
    const validacao = objetivo
      ? esquemaRenomearObjetivo.safeParse({ nome })
      : esquemaObjetivo.safeParse({ nome, sigla })
    const concurso = esquemaConcurso.safeParse({
      dataProva: dataProva === '' ? null : dataProva,
      descontoPorErro:
        desconto.trim() === '' ? null : (interpretarNumeroBr(desconto) ?? Number.NaN),
    })
    if (!validacao.success || !concurso.success) {
      setErros({
        ...(concurso.error ? errosPorCampo(concurso.error) : {}),
        ...(validacao.error ? errosPorCampo(validacao.error) : {}),
      })
      return
    }
    setErros({})
    setSalvando(true)
    try {
      if (objetivo) {
        await renomearObjetivo(objetivo.id, nome)
        await definirConcurso(objetivo.id, concurso.data)
      } else await criarObjetivo({ nome, sigla }, concurso.data)
      onFechar()
    } catch (e) {
      setErro(mensagemDeErro(e))
      setSalvando(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto) onFechar()
      }}
    >
      <DialogContent>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            void salvar(e)
          }}
        >
          <DialogHeader>
            <DialogTitle>{objetivo ? 'Editar objetivo' : 'Novo objetivo'}</DialogTitle>
            <DialogDescription>
              Um objetivo agrupa matérias, por exemplo, &quot;Polícia Federal&quot;.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor={`${id}-nome`}>Nome</Label>
            <Input
              id={`${id}-nome`}
              value={nome}
              maxLength={TAMANHO_MAXIMO_NOME}
              aria-invalid={erros.nome ? true : undefined}
              aria-describedby={erros.nome ? `${id}-nome-erro` : undefined}
              onChange={(e) => {
                setNome(e.target.value)
              }}
            />
            {erros.nome && (
              <p id={`${id}-nome-erro`} className="text-sm text-destructive">
                {erros.nome}
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${id}-sigla`}>Sigla</Label>
            <Input
              id={`${id}-sigla`}
              value={sigla}
              disabled={objetivo !== undefined}
              maxLength={TAMANHO_MAXIMO_SIGLA}
              autoCapitalize="characters"
              className="uppercase"
              aria-invalid={erros.sigla ? true : undefined}
              aria-describedby={`${id}-sigla-dica${erros.sigla ? ` ${id}-sigla-erro` : ''}`}
              onChange={(e) => {
                setSigla(e.target.value.toLocaleUpperCase('pt-BR'))
              }}
            />
            <p id={`${id}-sigla-dica`} className="text-sm text-muted-foreground">
              {objetivo
                ? 'A sigla não pode ser alterada.'
                : `Até ${TAMANHO_MAXIMO_SIGLA} letras (A–Z) ou números. Não poderá ser alterada depois.`}
            </p>
            {erros.sigla && (
              <p id={`${id}-sigla-erro`} className="text-sm text-destructive">
                {erros.sigla}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-prova`}>Data da prova (opcional)</Label>
              <Input
                id={`${id}-prova`}
                type="date"
                value={dataProva}
                aria-invalid={erros.dataProva ? true : undefined}
                aria-describedby={erros.dataProva ? `${id}-prova-erro` : undefined}
                onChange={(e) => {
                  setDataProva(e.target.value)
                }}
              />
              {erros.dataProva && (
                <p id={`${id}-prova-erro`} className="text-sm text-destructive">
                  {erros.dataProva}
                </p>
              )}
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-desconto`}>Desconto por erro (opcional)</Label>
              <Input
                id={`${id}-desconto`}
                inputMode="decimal"
                autoComplete="off"
                value={desconto}
                aria-invalid={erros.descontoPorErro ? true : undefined}
                aria-describedby={`${id}-desconto-dica${erros.descontoPorErro ? ` ${id}-desconto-erro` : ''}`}
                onChange={(e) => {
                  setDesconto(e.target.value)
                }}
              />
              <p id={`${id}-desconto-dica`} className="text-sm text-muted-foreground">
                Quantos pontos cada resposta errada tira. Se um erro anula um acerto, digite 1; se
                quatro erros anulam um acerto, 0,25. Se errar não tira pontos, deixe vazio.
              </p>
              {erros.descontoPorErro && (
                <p id={`${id}-desconto-erro`} className="text-sm text-destructive">
                  {erros.descontoPorErro}
                </p>
              )}
            </div>
          </div>

          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={salvando}>
              {objetivo ? 'Salvar' : 'Criar objetivo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
