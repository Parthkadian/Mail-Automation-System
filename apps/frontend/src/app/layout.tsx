import './globals.css';
import SessionProviderWrapper from '@/components/SessionProviderWrapper';

export const metadata = {
  title: 'MailEngine — Enterprise Email Scheduling System',
  description:
    'Enterprise email campaign scheduling, Redis hourly rate limiting, and BullMQ delivery telemetry platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#F5F6FB] text-slate-900 min-h-screen antialiased selection:bg-violet-500 selection:text-white">
        <SessionProviderWrapper>{children}</SessionProviderWrapper>
      </body>
    </html>
  );
}
