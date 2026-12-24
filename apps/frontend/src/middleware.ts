import { withAuth } from 'next-auth/middleware';

export default withAuth({
  pages: {
    signIn: '/auth/signin',
  },
});

export const config = {
  matcher: [
    /*
     * Protect all dashboard routes except:
     * - /api/auth/* (NextAuth endpoints)
     * - /auth/* (sign-in & error pages)
     * - /_next/* (Next.js internals)
     * - /favicon.ico, public static files
     */
    '/((?!api/auth|auth|_next/static|_next/image|favicon.ico).*)',
  ],
};
