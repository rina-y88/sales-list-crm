import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { AdRefusalReporter } from "@/components/AdRefusalReporter";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "営業リスト管理",
  description: "営業リスト管理（簡易CRM）",
  // Chrome拡張（extension/）がこのページをCRMと認識するための目印
  other: { "pisca-crm-autofill": "1" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 text-slate-900">
        {children}
        <Toaster richColors position="top-right" />
        <AdRefusalReporter />
      </body>
    </html>
  );
}
