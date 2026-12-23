import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * An iPhone 18 Pro around a full-screen capture, drawn to Apple's dimensional
 * drawing: the body, the side buttons and the Dynamic Island sit where the
 * drawing puts them (see .phone in landing.css). Children are the screen's
 * images (one, or several that swap by data-active).
 */
export function Phone({
  children,
  slot,
  alt,
  className,
}: {
  children: ReactNode
  /** The data-slot name, so a newer capture can replace the image in place. */
  slot: string
  /** What a replacement capture should show. */
  alt: string
  className?: string
}) {
  return (
    <div className={cn("phone", className)}>
      <span className="phone__button phone__button--action" aria-hidden="true" />
      <span className="phone__button phone__button--volume-up" aria-hidden="true" />
      <span className="phone__button phone__button--volume-down" aria-hidden="true" />
      <span className="phone__button phone__button--side" aria-hidden="true" />
      <div className="phone__screen" data-slot={slot} data-kind="product" data-alt={alt}>
        {children}
      </div>
      <span className="phone__island" aria-hidden="true" />
    </div>
  )
}
