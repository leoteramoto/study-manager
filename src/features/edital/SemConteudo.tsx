import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Conferencia } from '@/domain/leitorEdital/conferencia'
import type { LinhaEdital } from '@/domain/leitorEdital/linhas'
import { AjudaIa } from './AjudaIa'

interface Props {
  linhas: readonly LinhaEdital[]
  onTrecho: (trecho: { de: number; ate: number }) => void
  onConferir: (conferencia: Conferencia) => void
}

/** O leitor não achou as matérias: o usuário aponta as páginas ou usa a IA. */
export function SemConteudo({ linhas, onTrecho, onConferir }: Props) {
  const id = useId()
  const ultima = Math.max(0, ...linhas.map((linha) => linha.pagina ?? 0))
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const valido = Number(de) >= 1 && Number(ate) >= Number(de) && Number(ate) <= ultima
  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle>
          <h2>Não achei as matérias neste edital</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 text-sm">
        {ultima > 0 && (
          <form
            className="grid gap-3"
            onSubmit={(evento) => {
              evento.preventDefault()
              onTrecho({ de: Number(de), ate: Number(ate) })
            }}
          >
            <p>Em quais páginas do PDF está o conteúdo programático? O arquivo tem {ultima}.</p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-de`}>Da página</Label>
                <Input
                  id={`${id}-de`}
                  type="number"
                  min={1}
                  max={ultima}
                  className="w-24"
                  value={de}
                  onChange={(evento) => {
                    setDe(evento.target.value)
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-ate`}>Até a página</Label>
                <Input
                  id={`${id}-ate`}
                  type="number"
                  min={1}
                  max={ultima}
                  className="w-24"
                  value={ate}
                  onChange={(evento) => {
                    setAte(evento.target.value)
                  }}
                />
              </div>
              <Button type="submit" disabled={!valido}>
                Ler estas páginas
              </Button>
            </div>
          </form>
        )}
        <div className="grid gap-3 border-t pt-4 first:border-t-0 first:pt-0">
          <h3 className="font-medium">Ou use a ajuda de uma IA</h3>
          <AjudaIa onConferir={onConferir} />
        </div>
      </CardContent>
    </Card>
  )
}
