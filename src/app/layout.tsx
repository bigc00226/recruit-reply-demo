import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/shell/AppShell";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "応募者対応・面談設定 自動化システム｜デモ版",
    template: "%s｜応募者対応・面談設定 自動化 デモ版",
  },
  description: "RDS・メール・SMSの求職者対応をひとつにまとめ、予約ページでの面談予約・確定の連絡・前日のご案内・返信の仕分け・KPI集計までを自動化するシステムの動作サンプルです（データはすべて架空です）。",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
