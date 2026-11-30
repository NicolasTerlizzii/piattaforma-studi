import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/sw-register";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: { default: "Piattaforma Studi", template: "%s · Piattaforma Studi" },
  description: "Esami, videolezioni, piano di studio, timer pomodoro e scadenze universitarie.",
  applicationName: "Piattaforma Studi",
  appleWebApp: { capable: true, title: "Studi", statusBarStyle: "black" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${manrope.variable} h-full antialiased`}>
      <body className="min-h-full bg-bg text-ink">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
