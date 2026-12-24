import Image from "next/image"
import Link from "next/link"

/** The wordmark centred over a rule, one link at each edge. */
export function Masthead() {
  return (
    <header className="mast">
      <div className="container mast__row">
        <Link className="mast__link" href="/#bend">
          How streaks bend
        </Link>
        <Link className="mast__mark" href="/" aria-label="Bendwell, home">
          <Image src="/icon.png" alt="" width={36} height={36} className="mast__icon" priority />
          <span>Bendwell</span>
        </Link>
        <Link className="mast__link mast__link--end" href="/#download">
          Download
        </Link>
      </div>
    </header>
  )
}
