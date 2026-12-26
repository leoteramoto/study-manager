import { useId } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Objetivo } from '@/db/tipos'
import { TAMANHO_MAXIMO_NOME } from '@/domain/cadastro'
import { TAMANHO_MAXIMO_SIGLA } from '@/domain/codigo'
import { CLASSE_SELECT } from '@/lib/estilos'

export interface DadosConcursoDigitados {
  /** `null` = ainda não escolheu; `''` = objetivo novo. */
  objetivoId: string | null
  nome: string
  sigla: string
  dataProva: string
  desconto: string
}

interface Props {
  objetivos: readonly Objetivo[]
  existente: Objetivo | null
  valores: DadosConcursoDigitados
  onMudar: (valores: DadosConcursoDigitados) => void
}

/** Objetivo que recebe o edital e os dados da prova. */
export function CamposConcurso({ objetivos, existente, valores, onMudar }: Props) {
  const id = useId()
  const mudar = (campos: Partial<DadosConcursoDigitados>) => {
    onMudar({ ...valores, ...campos })
  }
  return (
    <Card>
      <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {objetivos.length > 0 && (
          <div className="grid content-start gap-2 sm:col-span-2 lg:col-span-4">
            <Label htmlFor={`${id}-objetivo`}>Onde cadastrar</Label>
            <select
              id={`${id}-objetivo`}
              className={CLASSE_SELECT}
              value={existente?.id ?? ''}
              onChange={(evento) => {
                mudar({ objetivoId: evento.target.value })
              }}
            >
              <option value="">Objetivo novo</option>
              {objetivos.map((objetivo) => (
                <option key={objetivo.id} value={objetivo.id}>
                  {objetivo.nome} ({objetivo.sigla})
                </option>
              ))}
            </select>
          </div>
        )}
        {!existente && (
          <>
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-nome`}>Nome do concurso</Label>
              <Input
                id={`${id}-nome`}
                autoComplete="off"
                maxLength={TAMANHO_MAXIMO_NOME}
                value={valores.nome}
                onChange={(evento) => {
                  mudar({ nome: evento.target.value })
                }}
              />
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-sigla`}>Sigla</Label>
              <Input
                id={`${id}-sigla`}
                autoComplete="off"
                maxLength={TAMANHO_MAXIMO_SIGLA}
                aria-describedby={`${id}-sigla-dica`}
                value={valores.sigla}
                onChange={(evento) => {
                  mudar({ sigla: evento.target.value.toLocaleUpperCase('pt-BR') })
                }}
              />
              <p id={`${id}-sigla-dica`} className="text-sm text-muted-foreground">
                Não muda depois.
              </p>
            </div>
          </>
        )}
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-data`}>Data da prova</Label>
          <Input
            id={`${id}-data`}
            type="date"
            value={valores.dataProva}
            onChange={(evento) => {
              mudar({ dataProva: evento.target.value })
            }}
          />
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-desconto`}>Desconto por erro</Label>
          <Input
            id={`${id}-desconto`}
            inputMode="decimal"
            autoComplete="off"
            aria-describedby={`${id}-desconto-dica`}
            value={valores.desconto}
            onChange={(evento) => {
              mudar({ desconto: evento.target.value })
            }}
          />
          <p id={`${id}-desconto-dica`} className="text-sm text-muted-foreground">
            Quantos pontos cada resposta errada tira. Se um erro anula um acerto, digite 1; se
            quatro erros anulam um acerto, 0,25. Se errar não tira pontos, deixe vazio.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
