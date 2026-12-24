import type { Metadata } from "next"
import Link from "next/link"

import { Masthead } from "@/components/landing/masthead"

export const metadata: Metadata = {
  title: "Page not found · Bendwell",
}

export default function NotFound() {
  return (
    <>
      <Masthead />
      <main className="container lost">
        <div className="lost__body">
          <p className="lost__figure" aria-hidden="true">
            404
          </p>
          <div className="lost__text">
            <h1>This page missed a day</h1>
            <p className="lead">We couldn’t find it. The link may be old or mistyped.</p>
            <Link className="lost__home" href="/">
              Back to Bendwell
            </Link>
          </div>
        </div>
      </main>
    </>
  )
}
