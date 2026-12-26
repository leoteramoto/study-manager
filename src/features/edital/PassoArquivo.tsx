import { FileTextIcon } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Conferencia } from '@/domain/leitorEdital/conferencia'
import { ImportarEdital } from '@/features/topicos/ImportarEdital'
import { AjudaIa } from './AjudaIa'

interface Props {
  /** Mensagem enquanto o PDF é lido; `null` = parado. */
  progresso: string | null
  onArquivo: (arquivo: File) => void
  onTexto: (texto: string) => void
  onConferir: (conferencia: Conferencia) => void
  /** Terminou de importar um arquivo JSON. */
  onConcluir: () => void
}

/** Primeiro passo: o PDF do edital ou, na falta dele, as outras formas. */
export function PassoArquivo({ progresso, onArquivo, onTexto, onConferir, onConcluir }: Props) {
  const id = useId()
  const entrada = useRef<HTMLInputElement>(null)
  const [texto, setTexto] = useState('')
  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Escolha o PDF do edital</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid justify-items-start gap-4 text-sm">
          <p>
            O app acha o conteúdo programático, pergunta o seu cargo e mostra tudo para você
            conferir. Nada é gravado antes da sua confirmação, e o arquivo não sai deste aparelho.
          </p>
          <input
            ref={entrada}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="pdf-edital"
            onChange={(evento) => {
              const arquivo = evento.target.files?.[0]
              evento.target.value = '' // permite escolher o mesmo arquivo de novo
              if (arquivo) onArquivo(arquivo)
            }}
          />
          <Button disabled={progresso !== null} onClick={() => entrada.current?.click()}>
            <FileTextIcon />
            Escolher PDF
          </Button>
          <p role="status" className="empty:hidden">
            {progresso}
          </p>
        </CardContent>
      </Card>

      <Alternativa titulo="Colar o texto do edital">
        <form
          className="grid gap-3"
          onSubmit={(evento) => {
            evento.preventDefault()
            onTexto(texto)
          }}
        >
          <Label htmlFor={`${id}-texto`}>Conteúdo programático</Label>
          <Textarea
            id={`${id}-texto`}
            className="max-h-80"
            rows={8}
            placeholder={'LÍNGUA PORTUGUESA: 1 Compreensão de textos. 2 Ortografia.'}
            value={texto}
            onChange={(evento) => {
              setTexto(evento.target.value)
            }}
          />
          <div>
            <Button type="submit" variant="outline" disabled={texto.trim() === ''}>
              Ler o texto
            </Button>
          </div>
        </form>
      </Alternativa>
      <Alternativa titulo="Usar a ajuda de uma IA">
        <AjudaIa onConferir={onConferir} />
      </Alternativa>
      <Alternativa titulo="Importar um arquivo JSON">
        <div className="flex flex-wrap items-center gap-3">
          <p>Para um edital já preparado no formato do Study Manager.</p>
          <ImportarEdital onConcluir={onConcluir} />
        </div>
      </Alternativa>
    </div>
  )
}

function Alternativa({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="rounded-lg border px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium">{titulo}</summary>
      <div className="pt-3">{children}</div>
    </details>
  )
}
