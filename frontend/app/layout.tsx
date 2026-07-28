import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CertiChain — Academic Credential Verification",
  description: "Tamper-proof academic credential verification system utilizing blockchain and cryptography",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-brand-bg min-h-screen text-gray-900">
        {children}
      </body>
    </html>
  );
}
