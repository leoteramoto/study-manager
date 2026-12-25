import { useState, type SyntheticEvent } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { definirMinutosPorDia } from '@/db/configuracoesRepositorio'
import { ErroNegocio } from '@/db/erros'
import { useExecutar } from '@/lib/useExecutar'
import { CamposHoras } from './CamposHoras'
import { lerSemana, MENSAGEM_HORAS, semanaParaTexto } from './semanaDigitada'

/** Ainda sem horas de estudo: explica e pede só o necessário (RN99). */
export function ApresentacaoCalendario() {
  const [horas, setHoras] = useState(() => semanaParaTexto(null))
  const { erro, executar, limparErro } = useExecutar()

  const salvar = (evento: SyntheticEvent) => {
    evento.preventDefault()
    void executar(async () => {
      const semana = lerSemana(horas)
      if (!semana) throw new ErroNegocio(MENSAGEM_HORAS)
      await definirMinutosPorDia(semana)
    })
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle>
          <h2 className="text-xl">Quando você pode estudar?</h2>
        </CardTitle>
        <CardDescription>
          O app coloca as matérias e as revisões nos seus dias. Se você perder um dia, o que faltou
          vai sozinho para os próximos. Deixe vazio o dia sem estudo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate className="grid gap-6" onSubmit={salvar}>
          <CamposHoras valores={horas} onMudar={setHoras} />
          {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
          <div>
            <Button type="submit">Montar meu calendário</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
