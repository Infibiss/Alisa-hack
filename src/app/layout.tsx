import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Алиса Экзаменатор",
  description: "Голосовой экзаменатор знаний на базе Yandex AI"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
