import type { Metadata } from "next"
import localFont from "next/font/local"

import "./globals.css"
import "./landing.css"

const ranade = localFont({
  src: "./fonts/ranade-variable.woff2",
  weight: "100 700",
  variable: "--font-ranade",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
})

const gambarino = localFont({
  src: "./fonts/gambarino-400.woff2",
  weight: "400",
  variable: "--font-gambarino",
  display: "swap",
  fallback: ["Georgia", "serif"],
})

export const metadata: Metadata = {
  title: "Bendwell, the habit tracker where streaks bend instead of breaking",
  description:
    "Build good habits and quit bad ones. Miss a day and your streak bends instead of breaking.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${ranade.variable} ${gambarino.variable}`}>
      <body>{children}</body>
    </html>
  )
}
