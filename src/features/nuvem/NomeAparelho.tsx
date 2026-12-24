import { useState } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { nomearAparelho } from '@/db/nuvemRepositorio'
import { TAMANHO_MAXIMO_NOME_APARELHO } from '@/domain/backupNuvem'
import { useExecutar } from '@/lib/useExecutar'

interface Props {
  /** Nome gravado, ou `null` se ainda não houver. */
  nome: string | null
}

/**
 * Nome deste aparelho nos backups do Drive (RN60), gravado ao sair do campo ou
 * com Enter; Esc desfaz a digitação. Vazio volta a ficar sem nome.
 */
export function NomeAparelho({ nome }: Props) {
  // `null`: o campo mostra o nome gravado.
  const [digitado, setDigitado] = useState<string | null>(null)
  const { erro, executar, limparErro } = useExecutar()

  const gravar = async () => {
    if (digitado === null) return
    const ok = await executar(async () => {
      await nomearAparelho(digitado)
    })
    if (ok) setDigitado(null)
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor="nome-aparelho">Nome deste aparelho</Label>
      <Input
        id="nome-aparelho"
        className="max-w-xs"
        autoComplete="off"
        maxLength={TAMANHO_MAXIMO_NOME_APARELHO}
        placeholder="Casa, Trabalho…"
        aria-describedby="ajuda-nome-aparelho"
        value={digitado ?? nome ?? ''}
        onChange={(evento) => {
          setDigitado(evento.target.value)
        }}
        onBlur={() => void gravar()}
        onKeyDown={(evento) => {
          if (evento.key === 'Enter') void gravar()
          if (evento.key === 'Escape') setDigitado(null)
        }}
      />
      <p id="ajuda-nome-aparelho" className="text-muted-foreground text-sm">
        Serve para você reconhecer os backups dele. Os outros aparelhos veem o nome depois do
        próximo envio.
      </p>
      {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
    </div>
  )
}
