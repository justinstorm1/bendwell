"use client"

import Image from "next/image"
import { useState } from "react"

import { Phone } from "@/components/landing/phone"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs"

const SCREENS = [
  {
    value: "today",
    tab: "Today",
    title: "Log in one tap",
    line: "Tap a habit to count it. Reach the goal and it plays a little chime.",
    src: "/screens/today.webp",
    height: 2622,
    alt: "The Today screen: habits with progress rings and streaks",
  },
  {
    value: "week",
    tab: "Week",
    title: "Your week at a glance",
    line: "Every habit across seven days, with the streak worth noticing on top.",
    src: "/screens/week.webp",
    height: 2622,
    alt: "This Week: each habit across Monday to Sunday, with the best streak",
  },
  {
    value: "review",
    tab: "Review",
    title: "A kind letter each week",
    line: "How last week went, what helped, and a short note written on your phone.",
    src: "/screens/review.webp",
    height: 2622,
    alt: "Week in Review: 96% on track, perfect days, urges beaten and a letter about the week",
  },
] as const

type Value = (typeof SCREENS)[number]["value"]

/** The app's main screens behind one segmented control; the screen swaps beside it. */
export function FeatureSwitcher() {
  const [value, setValue] = useState<Value>("today")

  return (
    <div className="inside__grid">
      <div className="stage inside__stage">
        <Phone slot="screens" alt="The Today, Week and Review screens" className="phone--inside">
          {SCREENS.map((s) => (
            <Image
              key={s.value}
              src={s.src}
              alt={s.value === value ? s.alt : ""}
              aria-hidden={s.value !== value}
              data-active={s.value === value}
              width={1206}
              height={s.height}
              sizes="(min-width: 60rem) 320px, 70vw"
            />
          ))}
        </Phone>
      </div>
      <div className="inside__text">
        <h2 id="inside-title">From one tap to a whole week</h2>
        <Tabs value={value} onValueChange={setValue} variant="segment" className="inside__tabs">
          <TabsList aria-label="Screens">
            {SCREENS.map((s) => (
              <TabsTrigger
                key={s.value}
                value={s.value}
                className="inside__tab"
                indicatorClassName="bg-ink"
                labelClassName="text-paper"
              >
                {s.tab}
              </TabsTrigger>
            ))}
          </TabsList>
          {SCREENS.map((s) => (
            <TabsContent key={s.value} value={s.value} className="inside__panel">
              <h3>{s.title}</h3>
              <p>{s.line}</p>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </div>
  )
}
