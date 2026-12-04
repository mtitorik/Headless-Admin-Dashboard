import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Headless E-Commerce Engine",
  description: "Single-Tenant Headless E-Commerce Admin Dashboard & Storefront API",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-50 text-zinc-950 antialiased">
        {children}
      </body>
    </html>
  );
}
