import { CheckIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  cor: string
  feito: boolean
  className?: string
}

/** Estudado: círculo cheio com ✓. Previsto: só o contorno. A forma basta, sem a cor. */
export function Marcador({ cor, feito, className }: Props) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border-2',
        className,
      )}
      style={{ borderColor: cor, backgroundColor: feito ? cor : 'transparent' }}
    >
      {feito && <CheckIcon className="size-2.5 text-white" strokeWidth={4} />}
    </span>
  )
}
