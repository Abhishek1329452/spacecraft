import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SpaceCraft — Design Studio",
  description: "A thoughtful 3D studio for designing rooms and collecting the pieces that make them home."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
