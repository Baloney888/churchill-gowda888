"use client";

import { ActivityFeed } from "@/components/ActivityFeed";
import { Footer } from "@/components/Footer";
import { GetStarted } from "@/components/GetStarted";
import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { Leaderboard } from "@/components/Leaderboard";
import { MemberCard } from "@/components/MemberCard";
import { SwapPanel } from "@/components/SwapPanel";
import { useLiveSwapEvents } from "@/hooks/useSwapPoints";
import { IS_DEPLOYED } from "@/lib/contracts";

export default function Home() {
  // Watches the hook's SwapRecorded event and refreshes all sections when it fires.
  const latest = useLiveSwapEvents();

  return (
    <>
      <Header />
      <main>
        {!IS_DEPLOYED && (
          <p role="alert" className="mx-auto mt-6 max-w-6xl rounded-xl border border-danger/40 px-5 py-3 text-sm text-danger">
            Contracts are not deployed yet. Run contracts/deploy.sh, then npm run sync in frontend/.
          </p>
        )}
        <Hero latest={latest} />
        <GetStarted />

        <div className="mx-auto grid max-w-6xl items-start gap-6 px-5 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <SwapPanel />
          <MemberCard />
        </div>

        <div className="mx-auto grid max-w-6xl items-start gap-6 px-5 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
          <Leaderboard />
          <ActivityFeed />
        </div>
      </main>
      <Footer />
    </>
  );
}
