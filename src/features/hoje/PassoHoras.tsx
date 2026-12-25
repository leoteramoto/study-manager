import { useId, useState, type SyntheticEvent } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { definirMetaMensal, definirMinutosPorDia } from '@/db/configuracoesRepositorio'
import { ErroNegocio } from '@/db/erros'
import { interpretarNumeroBr } from '@/domain/calculos'
import { sugerirMeta } from '@/domain/disponibilidade'
import { CamposHoras } from '@/features/calendario/CamposHoras'
import { lerSemana, MENSAGEM_HORAS, semanaParaTexto } from '@/features/calendario/semanaDigitada'
import { useExecutar } from '@/lib/useExecutar'

/** Segundo passo: horas de cada dia (opcional) e meta do mês (RN106). */
export function PassoHoras({ minutosPorDia }: { minutosPorDia: readonly number[] | null }) {
  const id = useId()
  const [horas, setHoras] = useState(() => semanaParaTexto(minutosPorDia))
  // Enquanto não for editada, a meta acompanha as horas.
  const [metaDigitada, setMetaDigitada] = useState<string | null>(null)
  const { erro, executar, limparErro } = useExecutar()
  const semana = lerSemana(horas)
  const sugerida = semana && sugerirMeta(semana)
  const meta = metaDigitada ?? (sugerida ? String(sugerida) : '')

  const salvar = (evento: SyntheticEvent) => {
    evento.preventDefault()
    void executar(async () => {
      if (!semana) throw new ErroNegocio(MENSAGEM_HORAS)
      const horasMeta = interpretarNumeroBr(meta)
      if (horasMeta === null) {
        throw new ErroNegocio('Informe as horas de algum dia, ou escreva a meta do mês.')
      }
      if (sugerida !== null) await definirMinutosPorDia(semana)
      // A meta por último: é ela que encerra o guia.
      await definirMetaMensal(horasMeta)
    })
  }

  return (
    <Card className="mx-auto mb-6 max-w-2xl">
      <CardHeader>
        <CardDescription>Passo 2 de 2</CardDescription>
        <CardTitle>
          <h2 className="text-xl">Quando você pode estudar?</h2>
        </CardTitle>
        <CardDescription>
          Com as horas de cada dia, o app monta um calendário e o refaz sozinho quando você perde um
          dia. Deixe vazio o dia sem estudo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate className="grid gap-6" onSubmit={salvar}>
          <CamposHoras valores={horas} onMudar={setHoras} />
          <div className="grid gap-2">
            <Label htmlFor={id}>Meta do mês (horas)</Label>
            <Input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              placeholder="Ex.: 60"
              className="max-w-32"
              value={meta}
              aria-describedby={`${id}-dica`}
              onChange={(e) => {
                setMetaDigitada(e.target.value)
              }}
            />
            <p id={`${id}-dica`} className="text-sm text-muted-foreground">
              É calculada pelas horas acima. Se preferir não usar o calendário, preencha só a meta.
            </p>
          </div>
          {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
          <div>
            <Button type="submit">Começar a usar</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
