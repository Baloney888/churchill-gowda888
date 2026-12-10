import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "SwapPoints: a Uniswap v4 loyalty hook on Sepolia",
  description:
    "Swap test tokens on a real Uniswap v4 pool on Sepolia. A hook contract records every swap and awards loyalty points, all on-chain.",
};

export const viewport: Viewport = { themeColor: "#0f1424" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
