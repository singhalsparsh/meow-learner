import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ModeToggle } from "@/components/ui/ModeToggle";
import "./globals.css";

const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
});

const body = Source_Sans_3({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Meow Learners",
    template: "%s · Meow Learners",
  },
  description:
    "A coding tutor that talks with you while you solve problems — in your browser, on your device.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        {children}
        <ThemeToggle />
        <div className="fixed right-[3.75rem] top-4 z-[60]">
          <ModeToggle />
        </div>
        <Toaster />
      </body>
    </html>
  );
}
