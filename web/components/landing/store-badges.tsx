import Image from "next/image"

import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/site"

/** Apple's and Google's own badges, unaltered as their guidelines ask, at one height. */
export function StoreBadges() {
  return (
    <div className="badges">
      <a className="badge" href={APP_STORE_URL}>
        <Image src="/badges/app-store.svg" alt="Download on the App Store" width={156} height={52} />
      </a>
      <a className="badge" href={PLAY_STORE_URL}>
        <Image src="/badges/google-play.png" alt="Get it on Google Play" width={175} height={52} />
      </a>
    </div>
  )
}
