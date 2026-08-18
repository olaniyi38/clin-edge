import type { ComponentProps } from 'react'
import { Button as ShadcnButton } from '@/components/ui/button'
import styles from './style.module.css'

type ButtonProps = ComponentProps<typeof ShadcnButton>

export function Button({ className, ...props }: ButtonProps) {
  const buttonClassName = className
    ? `${styles.Button} ${className}`
    : styles.Button

  return <ShadcnButton className={buttonClassName} {...props} />
}
