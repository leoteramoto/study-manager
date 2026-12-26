import { FileUpIcon } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import { lerEstadoCadastro } from '@/db/editalRepositorio'
import { ErroNegocio } from '@/db/erros'
import {
  type AnaliseEdital,
  analisarEdital,
  type Edital,
  lerEdital,
  MENSAGENS_EDITAL,
  TAMANHO_MAXIMO_EDITAL_BYTES,
} from '@/domain/edital'
import { useExecutar } from '@/lib/useExecutar'
import { DialogoEdital } from './DialogoEdital'

/** Botão "Importar edital" e a conferência antes de gravar (RF14). */
export function ImportarEdital({ onConcluir }: { onConcluir?: () => void }) {
  const entrada = useRef<HTMLInputElement>(null)
  const { erro, executar, limparErro } = useExecutar()
  const [aberto, setAberto] = useState<{ edital: Edital; analise: AnaliseEdital } | null>(null)

  const escolherArquivo = (evento: ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0]
    evento.target.value = '' // permite escolher o mesmo arquivo de novo
    if (!arquivo) return
    void executar(async () => {
      if (arquivo.size > TAMANHO_MAXIMO_EDITAL_BYTES) throw new ErroNegocio(MENSAGENS_EDITAL.grande)
      const lido = lerEdital(await arquivo.text())
      if (!lido.ok) throw new ErroNegocio(lido.erro)
      const edital = lido.valor
      setAberto({ edital, analise: analisarEdital(edital, await lerEstadoCadastro()) })
    })
  }

  return (
    <>
      <input
        ref={entrada}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="arquivo-edital"
        onChange={escolherArquivo}
      />
      <Button variant="outline" onClick={() => entrada.current?.click()}>
        <FileUpIcon />
        Importar edital
      </Button>
      {erro && (
        <div className="basis-full">
          <AvisoErro mensagem={erro} onFechar={limparErro} />
        </div>
      )}
      {aberto && (
        <DialogoEdital
          {...aberto}
          onFechar={() => {
            setAberto(null)
          }}
          onConcluir={() => {
            setAberto(null)
            onConcluir?.()
          }}
        />
      )}
    </>
  )
}
