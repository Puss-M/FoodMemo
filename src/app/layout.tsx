import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";
import AMapRegistry from "@/components/AMapRegistry";
import ChatProvider from "@/components/ChatProvider";
import IOSInstallPrompt from "@/components/IOSInstallPrompt";
import { ThemeProvider } from "@/components/ThemeProvider";
import WebVitalsReporter from "@/components/WebVitalsReporter";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Pinch-zoom stays enabled: disabling it is a WCAG 1.4.4 failure.
  themeColor: "#fff7ed",
};

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "FoodMemo - 只有真话的美食圈",
  description: "基于熟人信任链的高质量美食分享平台。",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FoodMemo",
  },
  openGraph: {
    title: "FoodMemo - 只有真话的美食圈",
    description: "基于熟人信任链的高质量美食分享平台。",
    url: siteUrl,
    siteName: "FoodMemo",
    locale: "zh_CN",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      {/* PWA: Apple user-select fix to feel more like app? Optional */}
      <body
        className={`${geistSans.variable} ${geistMono.variable} bg-background text-foreground antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <AMapRegistry />
          <ChatProvider>{children}</ChatProvider>
          <IOSInstallPrompt />
          <Toaster position="top-center" richColors />
          <WebVitalsReporter />
        </ThemeProvider>
      </body>
    </html>
  );
}
