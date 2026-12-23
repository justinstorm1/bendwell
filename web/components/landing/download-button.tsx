import { ArrowDown } from "lucide-react"

import { downloadHref } from "@/lib/site"

/** The page's one primary control: a coral cap in a bezel, beside its label. */
export function DownloadButton() {
  return (
    <a className="get" href={downloadHref}>
      <span className="get__bezel" aria-hidden="true">
        <span className="get__cap">
          <ArrowDown size={20} strokeWidth={2.25} />
        </span>
      </span>
      <span className="get__label">
        <span>Download for iPhone</span>
        <small>On the App Store</small>
      </span>
    </a>
  )
}
