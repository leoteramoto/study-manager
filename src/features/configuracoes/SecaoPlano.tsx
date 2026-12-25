import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarRangeIcon } from 'lucide-react'
import { useId, useState, type SyntheticEvent } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { definirIntervalos, definirRitmo, obterConfiguracoes } from '@/db/configuracoesRepositorio'
import { ErroNegocio } from '@/db/erros'
import type { Configuracoes } from '@/db/tipos'
import { interpretarIntervalos } from '@/domain/topicos'
import { RITMOS } from '@/features/plano/textosPlano'
import { useExecutar } from '@/lib/useExecutar'

/** Ritmo de estudo (RN77) e intervalos das revisões (RN68). */
export function SecaoPlano() {
  const configuracoes = useLiveQuery(obterConfiguracoes)

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="flex items-center gap-2">
            <CalendarRangeIcon className="size-4" aria-hidden="true" />
            Plano de estudos
          </h2>
        </CardTitle>
        <CardDescription>
          Como o tempo da semana é dividido e quando cada tópico volta para revisão.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {configuracoes && <FormularioPlano configuracoes={configuracoes} />}
      </CardContent>
    </Card>
  )
}

function FormularioPlano({ configuracoes }: { configuracoes: Configuracoes }) {
  const id = useId()
  const { erro, executar, limparErro } = useExecutar()
  const gravados = configuracoes.intervalosRevisaoDias.join(', ')
  // Texto local só enquanto edita; depois de salvar, volta a vir do banco.
  const [editando, setEditando] = useState<string | null>(null)
  const texto = editando ?? gravados

  const salvar = (evento: SyntheticEvent) => {
    evento.preventDefault()
    void executar(async () => {
      const dias = interpretarIntervalos(texto)
      if (!dias) throw new ErroNegocio('Use números inteiros separados por vírgula, como 1, 7, 30.')
      await definirIntervalos(dias)
      setEditando(null)
    })
  }

  return (
    <div className="grid gap-6">
      {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">Ritmo de estudo</legend>
        {RITMOS.map((ritmo) => (
          <div key={ritmo.id} className="flex items-start gap-3">
            <input
              type="radio"
              id={`${id}-${ritmo.id}`}
              name={`${id}-ritmo`}
              className="mt-0.5 size-4 shrink-0 accent-primary"
              checked={configuracoes.ritmoEstudo === ritmo.id}
              aria-describedby={`${id}-${ritmo.id}-descricao`}
              onChange={() => void executar(() => definirRitmo(ritmo.id))}
            />
            <div className="grid gap-1">
              <Label htmlFor={`${id}-${ritmo.id}`}>{ritmo.nome}</Label>
              <p id={`${id}-${ritmo.id}-descricao`} className="text-sm text-muted-foreground">
                {ritmo.descricao}
              </p>
            </div>
          </div>
        ))}
        <p className="text-sm text-muted-foreground">
          &quot;Uma matéria por vez&quot; se refere à meta do mês, não à matéria inteira. As
          revisões do dia aparecem primeiro em qualquer ritmo.
        </p>
      </fieldset>
      <form className="grid gap-2" onSubmit={salvar}>
        <Label htmlFor={`${id}-intervalos`}>Revisões, em dias depois da teoria</Label>
        <div className="flex max-w-sm gap-2">
          <Input
            id={`${id}-intervalos`}
            autoComplete="off"
            value={texto}
            aria-describedby={`${id}-intervalos-dica`}
            onChange={(e) => {
              setEditando(e.target.value)
            }}
          />
          <Button type="submit" variant="outline" disabled={texto === gravados}>
            Salvar
          </Button>
        </div>
        <p id={`${id}-intervalos-dica`} className="text-sm text-muted-foreground">
          Se você atrasar uma revisão, as próximas contam a partir do dia em que ela foi feita.
        </p>
      </form>
    </div>
  )
}
