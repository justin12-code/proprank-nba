import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "PropRank — NBA Player Props",
  description: "NBA player prop rankings, historical hit rates, and matchup analytics.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
