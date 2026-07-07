import type { Metadata } from 'next';
import ChunkLoadRecovery from '@/components/ChunkLoadRecovery';
import ClientAppFrame from '@/components/ClientAppFrame';
import './globals.css';

export const metadata: Metadata = {
  title: 'CliniVoice AI Admin',
  description: 'Maternal and under-5 child health triage administration',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ChunkLoadRecovery />
        <ClientAppFrame>{children}</ClientAppFrame>
      </body>
    </html>
  );
}
