# Moneta — Plaid + Supabase starter

This is a real integration starter, not a deploy-ready production financial product. It implements Supabase email/password auth, Plaid Link token creation/exchange, encrypted Plaid access-token storage, accounts and transaction endpoints, and a dashboard UI.

## Setup

1. Create a Supabase project. In Authentication settings, configure email confirmation and your site URL.
2. Run `supabase/schema.sql` in Supabase SQL Editor.
3. Create a Plaid developer account and use Sandbox credentials. Enable Transactions and US.
4. Copy `.env.example` to `.env.local` and fill in keys. Generate an encryption key:
   `openssl rand -base64 32`
5. Install dependencies and run:
   `npm install`
   `npm run dev`
6. Open `http://localhost:3000`, create an account, and connect with Plaid Link Sandbox credentials. Sandbox institutions include `ins_109508` (First Platypus Bank); use Plaid's Sandbox test credentials from its docs.

## Important production work before real users

- Keep `PLAID_SECRET`, Supabase service role key and encryption key server-only.
- Verify Plaid webhook signatures using Plaid's published verification procedure. The current webhook route is a placeholder: it acknowledges updates but does not queue a background sync. Add a durable job queue and persist each Item's transaction sync cursor before production.
- Implement secure Item removal and token revocation, error recovery, reconnect flow, rate limiting, audit logging, and transaction pagination.
- Add account-level selection and consent/privacy screens.
- Review Plaid product access, pricing, user-permission, privacy, data retention, security and legal requirements. Production access is subject to Plaid approval.
- Add security review, testing, monitoring and appropriate compliance controls. This starter is not a bank and does not move money.
- The UI treats Plaid's positive transaction amounts as outflows and negative as inflows (Plaid convention); check provider data and edge cases before launch.
