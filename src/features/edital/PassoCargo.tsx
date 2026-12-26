import { TriangleAlertIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { rotuloDoCargo } from '@/domain/leitorEdital/leitura'

interface Props {
  cargos: readonly string[][]
  /** Cargo já em conferência. */
  atual: readonly string[] | null
  /** Números dos cargos que o edital cita e que ficaram sem matérias. */
  semMaterias: readonly number[]
  onEscolher: (cargo: string[]) => void
}

/** O edital tem mais de um cargo: só as matérias do escolhido são trazidas. */
export function PassoCargo({ cargos, atual, semMaterias, onEscolher }: Props) {
  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle>
          <h2>Qual é o seu cargo?</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <p>
          O edital tem {cargos.length} opções. Virão só as matérias da que você escolher, com as
          comuns a todos.
          {atual && ' O marcado é o atual: clique nele para voltar sem perder o que você mudou.'}
        </p>
        {semMaterias.length > 0 && (
          <p className="flex gap-2">
            <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {semMaterias.length === 1
              ? `O edital cita também o cargo ${String(semMaterias[0])}, mas não achei as matérias dele.`
              : `O edital cita também os cargos ${semMaterias.join(', ')}, mas não achei as matérias deles.`}
          </p>
        )}
        <ul className="grid gap-2">
          {cargos.map((cargo) => (
            <li key={cargo.join('\n')}>
              <Button
                variant={cargo === atual ? 'default' : 'outline'}
                aria-current={cargo === atual || undefined}
                className="h-auto w-full justify-start py-2 text-left wrap-break-word whitespace-normal"
                onClick={() => {
                  onEscolher(cargo)
                }}
              >
                {rotuloDoCargo(cargo)}
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
