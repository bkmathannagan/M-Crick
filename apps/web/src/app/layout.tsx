import type { Metadata } from "next";
import { FirebaseProvider } from "@/components/FirebaseProvider";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "M-Crick — Free Live Grassroots Cricket Scoring",
  description:
    "Live ball-by-ball local cricket scorecards, offline-first scoring, and free grassroots stats.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <FirebaseProvider>
          <Navbar />
          <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
        </FirebaseProvider>
      </body>
    </html>
  );
}
