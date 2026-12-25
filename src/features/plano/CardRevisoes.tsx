import { CheckIcon } from 'lucide-react'
import { Link } from 'react-router'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useExecutar } from '@/lib/useExecutar'
import { textoVencimento } from './textosPlano'
import { useMarcacoes } from './useMarcacoes'
import type { PlanoSemanal } from './usePlanoSemanal'

/** "Revisões de hoje": vencidas e de hoje, da mais antiga para a mais nova (RN70). */
export function CardRevisoes({ plano }: { plano: PlanoSemanal }) {
  const { erro, executar, limparErro } = useExecutar()
  const { marcarRevisado } = useMarcacoes(executar, plano.hoje)
  const { revisoes, revisoesForaDoPlano: outras, hoje } = plano

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>
          <h2>Revisões de hoje</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
        {revisoes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma revisão para hoje. Elas aparecem depois que você marca um tópico como visto.
          </p>
        ) : (
          <ul aria-label="Revisões de hoje" className="grid">
            {revisoes.map(({ topico, linha, venceEm, feitas }) => (
              <li
                key={topico.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-3 first:pt-0 last:border-0 last:pb-0"
              >
                <div className="min-w-48 flex-1 wrap-break-word">
                  <p className="font-medium">{topico.titulo}</p>
                  <p className="text-sm text-muted-foreground">
                    {linha.codigo} · {feitas + 1}ª revisão, {textoVencimento(venceEm, hoje)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={`Revisei hoje: ${topico.titulo}`}
                  onClick={() => void marcarRevisado(topico.id)}
                >
                  <CheckIcon />
                  Revisei hoje
                </Button>
              </li>
            ))}
          </ul>
        )}
        {outras > 0 && (
          <p className="text-sm">
            Mais {outras === 1 ? '1 revisão' : `${outras} revisões`} de matérias fora do
            planejamento.{' '}
            <Link to="/topicos" className="font-medium underline underline-offset-4">
              Ver em Tópicos
            </Link>
          </p>
        )}
      </CardContent>
    </Card>
  )
}
