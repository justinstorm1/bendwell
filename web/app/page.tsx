import Image from "next/image"
import Link from "next/link"

import { DownloadButton } from "@/components/landing/download-button"
import { FeatureSwitcher } from "@/components/landing/feature-switcher"
import { Phone } from "@/components/landing/phone"
import { StreakLanes } from "@/components/landing/streak-lanes"
import { downloadHref } from "@/lib/site"

const WORKS_WITH = [
  {
    title: "Home Screen widgets",
    line: "Tap a habit on your Home Screen to log it.",
  },
  {
    title: "Siri and Shortcuts",
    line: "Say “Log a habit in Bendwell,” or ask what’s left today.",
  },
  {
    title: "Apple Health",
    line: "Steps, workouts, mindful minutes, sleep and water fill themselves in.",
  },
  {
    title: "Tags and cues",
    line: "Tap an NFC tag to log, or get a nudge when you arrive home.",
  },
  {
    title: "Stays on your phone",
    line: "No account. Your habits and weekly letters live on your iPhone.",
  },
]

export default function Page() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>

      <header className="mast">
        <div className="container mast__row">
          <a className="mast__link" href="#bend">
            How streaks bend
          </a>
          <Link className="mast__mark" href="/" aria-label="Bendwell, home">
            <Image src="/icon.png" alt="" width={36} height={36} className="mast__icon" priority />
            <span>Bendwell</span>
          </Link>
          <a className="mast__link mast__link--end" href={downloadHref}>
            Download
          </a>
        </div>
      </header>

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="container hero__grid">
            <div className="hero__text">
              <h1 id="hero-title">Bend, don’t break.</h1>
              <p className="lead">Build habits and quit others. One off day won’t reset your streak.</p>
              <div className="hero__actions">
                <DownloadButton />
                <a className="text-link" href="#bend">
                  See how streaks bend
                </a>
              </div>
            </div>
            <div className="stage hero__stage">
              <Phone slot="hero" alt="Bendwell’s Today screen with a few habits under way" className="phone--hero">
                <Image
                  src="/screens/today.webp"
                  alt="Bendwell’s Today screen: four of seven habits done, each with its streak in days"
                  width={1206}
                  height={2622}
                  sizes="(min-width: 60rem) 320px, 70vw"
                  priority
                />
              </Phone>
            </div>
          </div>
        </section>

        <section id="bend" className="bend" aria-labelledby="bend-title">
          <div className="container">
            <div className="head-split">
              <h2 id="bend-title">One off day, two endings</h2>
              <p className="lead">Tap any day to miss it. Two misses in a row still break a streak.</p>
            </div>
            <div className="bend__body">
              <StreakLanes />
              <figure className="bend__figure">
                <div className="screen screen--crop" data-slot="bend" data-kind="product" data-alt="A habit’s screen the morning after a miss">
                  <Image
                    src="/screens/walk.webp"
                    alt="Evening walk, the morning after a miss: “Missed yesterday. Do it today to keep your streak.”"
                    width={1206}
                    height={1508}
                    sizes="(min-width: 60rem) 400px, 90vw"
                  />
                </div>
                <figcaption className="caption">The morning after a missed walk, the streak waits for you.</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="inside" aria-labelledby="inside-title">
          <div className="container">
            <FeatureSwitcher />
          </div>
        </section>

        <section className="quit" aria-labelledby="quit-title">
          <div className="container quit__grid">
            <p className="quit__figure" aria-hidden="true">
              <span>90</span>
              <span>seconds</span>
            </p>
            <div className="quit__text">
              <h2 id="quit-title">Quit, gently</h2>
              <p>
                Log slips honestly, without the guilt. When a craving hits, breathe with the circle for ninety seconds
                and let it pass.
              </p>
            </div>
            <div className="screen screen--crop" data-slot="urge" data-kind="product" data-alt="The craving timer mid-breath">
              <Image
                src="/screens/urge.webp"
                alt="The craving timer: “This craving will pass,” a breathing circle and 1:27 left"
                width={1206}
                height={1508}
                sizes="(min-width: 60rem) 400px, 90vw"
              />
            </div>
          </div>
        </section>

        <section className="works" aria-labelledby="works-title">
          <div className="container works__grid">
            <h2 id="works-title">Works where your habits happen</h2>
            <dl className="works__rows">
              {WORKS_WITH.map((row) => (
                <div key={row.title} className="works__row">
                  <dt>{row.title}</dt>
                  <dd>{row.line}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="download" className="close" aria-labelledby="close-title">
          <div className="container close__grid">
            <div className="close__text">
              <h2 id="close-title">Your year starts with one habit</h2>
              <p className="lead">Each week becomes a ring. By December, you have a poster worth sharing.</p>
              <DownloadButton />
            </div>
            <div className="stage close__stage">
              <Phone slot="year" alt="The year poster, one ring per week" className="phone--close">
                <Image
                  src="/screens/year-poster.webp"
                  alt="Your Year: one ring per week of 2026, filled by how much of it was on track"
                  width={1206}
                  height={2622}
                  sizes="(min-width: 60rem) 320px, 70vw"
                />
              </Phone>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="container foot__grid">
          <p className="foot__note">Go easy on yourself tomorrow. One day is only one day.</p>
          <p className="foot__sign">
            <span>Bendwell</span>
            <time dateTime="2026-12">December 2026</time>
          </p>
          <nav className="foot__links" aria-label="Footer">
            <a href="#bend">How streaks bend</a>
            <a href={downloadHref}>Download</a>
          </nav>
        </div>
      </footer>

    </>
  )
}
