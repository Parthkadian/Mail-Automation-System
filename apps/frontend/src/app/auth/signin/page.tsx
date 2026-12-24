'use client';

import { Suspense, useEffect, useState } from 'react';
import { signIn, useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail, Shield, AlertCircle, ArrowRight, Lock, Sparkles } from 'lucide-react';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  Configuration:
    'Authentication is not configured properly. Verify NEXTAUTH_SECRET and Google OAuth credentials in your environment.',
  AccessDenied: 'Access was denied by the authentication provider.',
  OAuthSignin:
    'Unable to initiate Google OAuth sign-in. Verify GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
  OAuthCallback:
    'Google OAuth callback failed. Check your authorized redirect URI in Google Cloud Console.',
  OAuthAccountNotLinked: 'This email is already associated with another sign-in method.',
  CredentialsSignin: 'Invalid email or password for development login.',
  SessionRequired: 'Please sign in to access the MailEngine dashboard.',
  Default: 'An authentication error occurred. Please try again.',
};

function SignInContent() {
  const router = useRouter();
  const { status } = useSession();
  const searchParams = useSearchParams();
  const errorCode = searchParams.get('error');
  const callbackUrl = searchParams.get('callbackUrl') || '/';

  const [loadingProvider, setLoadingProvider] = useState<'google' | 'credentials' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [providers, setProviders] = useState<Record<string, { id: string; name: string }> | null>(
    null
  );

  useEffect(() => {
    if (status === 'authenticated') {
      router.replace(callbackUrl);
    }
  }, [status, router, callbackUrl]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/providers')
      .then(async (res) => {
        if (!res.ok) return {};
        const data = await res.json();
        return data && typeof data === 'object' ? data : {};
      })
      .then((data) => {
        if (active) setProviders(data);
      })
      .catch(() => {
        if (active) setProviders({});
      });
    return () => {
      active = false;
    };
  }, []);

  const displayError =
    localError || (errorCode ? AUTH_ERROR_MESSAGES[errorCode] || AUTH_ERROR_MESSAGES.Default : null);

  const hasGoogle = Boolean(providers?.google);
  const hasCredentials = Boolean(providers?.credentials);

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setLoadingProvider('google');
    try {
      const result = await signIn('google', { callbackUrl });
      if (result?.error) {
        setLocalError(AUTH_ERROR_MESSAGES[result.error] || AUTH_ERROR_MESSAGES.Default);
        setLoadingProvider(null);
      }
    } catch {
      setLocalError('Failed to connect to Google OAuth provider.');
      setLoadingProvider(null);
    }
  };

  const handleDemoSignIn = async () => {
    setLocalError(null);
    setLoadingProvider('credentials');
    try {
      const result = await signIn('credentials', {
        email: 'admin@mailengine.io',
        password: 'admin123',
        redirect: false,
        callbackUrl,
      });
      if (result?.error) {
        setLocalError(AUTH_ERROR_MESSAGES[result.error] || AUTH_ERROR_MESSAGES.CredentialsSignin);
        setLoadingProvider(null);
      } else if (result?.url) {
        router.push(result.url);
      }
    } catch {
      setLocalError('Unable to complete development login.');
      setLoadingProvider(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4">
      <div className="max-w-md w-full enterprise-panel rounded-3xl p-8">
        <div className="flex items-center gap-3 mb-7">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white shadow-soft">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">MailEngine</h1>
            <p className="text-xs text-slate-500 font-medium">Enterprise Email Scheduling System</p>
          </div>
        </div>

        <h2 className="text-2xl font-bold text-slate-900 tracking-tight mb-1.5">
          Welcome back
        </h2>
        <p className="text-slate-500 text-sm mb-6">
          Sign in to manage scheduled email campaigns, sender hourly quotas, and delivery logs.
        </p>

        {displayError && (
          <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{displayError}</span>
          </div>
        )}

        <div className="space-y-3">
          {providers === null ? (
            <div className="py-6 text-center text-xs text-slate-500">
              Checking authentication providers...
            </div>
          ) : (
            <>
              {hasGoogle ? (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loadingProvider !== null}
                  className="w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 py-3 px-4 rounded-xl font-semibold text-sm border border-slate-200 transition-colors shadow-sm"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>
                    {loadingProvider === 'google'
                      ? 'Redirecting to Google...'
                      : 'Continue with Google'}
                  </span>
                </button>
              ) : (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Google OAuth not configured</p>
                    <p className="text-amber-700 mt-0.5">
                      Set <code className="font-mono">GOOGLE_CLIENT_ID</code> and{' '}
                      <code className="font-mono">GOOGLE_CLIENT_SECRET</code> in{' '}
                      <code className="font-mono">apps/frontend/.env.local</code> to enable Google
                      SSO.
                    </p>
                  </div>
                </div>
              )}

              {hasCredentials && (
                <>
                  <div className="relative flex items-center justify-center my-3">
                    <div className="border-t border-slate-200 w-full" />
                    <span className="bg-white/90 px-3 text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
                      Or
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleDemoSignIn}
                    disabled={loadingProvider !== null}
                    className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60 text-white py-3 px-4 rounded-xl font-semibold text-sm transition-all shadow-soft"
                  >
                    <Sparkles className="w-4 h-4 text-violet-100" />
                    <span>
                      {loadingProvider === 'credentials'
                        ? 'Signing in...'
                        : 'Sign in with Dev Admin Account'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </>
          )}
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200/80 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Shield className="w-3.5 h-3.5 text-emerald-500" />
          <span>Protected by NextAuth.js session authentication</span>
        </div>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen text-slate-500 flex items-center justify-center text-sm">
          Loading sign-in...
        </div>
      }
    >
      <SignInContent />
    </Suspense>
  );
}
