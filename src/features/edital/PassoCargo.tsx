import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { rotuloDoCargo } from '@/domain/leitorEdital/leitura'

interface Props {
  cargos: readonly string[][]
  onEscolher: (cargo: string[]) => void
}

/** O edital tem mais de um cargo: só as matérias do escolhido são trazidas. */
export function PassoCargo({ cargos, onEscolher }: Props) {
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
        </p>
        <ul className="grid gap-2">
          {cargos.map((cargo) => (
            <li key={cargo.join('\n')}>
              <Button
                variant="outline"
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
