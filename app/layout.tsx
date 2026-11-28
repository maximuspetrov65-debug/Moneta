import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Moneta — Money, made clear", description: "Personal finance dashboard with secure bank connections." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
