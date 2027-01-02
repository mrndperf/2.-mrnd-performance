MR.ND PERFORMANCE — DOMAIN & PRODUCTION CHECKLIST
===================================================

Canonical domain
- mrnd-performance.fr
- Registrar: Infomaniak
- Purchase is visible in the user's Infomaniak console.
- Expiration shown in the console: 2 January 2028.
- DNS connection to Netlify is NOT yet confirmed.

Do not guess DNS values
1. Add mrnd-performance.fr as a custom domain to the intended Netlify site.
2. Copy the exact DNS records/target Netlify provides.
3. Add those records in Infomaniak > Domain > Zone DNS.
4. Configure the www subdomain as a redirect or alias according to Netlify's recommendation.
5. Wait for DNS propagation and verify Netlify TLS/HTTPS.
6. Only then authenticate mrnd-performance.fr in Resend for transactional sending.

Current Netlify site
- Site name: mrnd-performance
- Current primary URL: https://mrnd-performance.netlify.app
- Production branch: main
- New work branch: rebuild/v1-foundation
- Do not merge or publish the rebuild until reviewed and tested.
- Netlify team access controls currently indicate SSO required for all project deploys. Before public launch, review the visitor-access setting so customers can access the shop without a team login.

Environment variables
- SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are already present in Netlify (values masked).
- STRIPE_SECRET_KEY is present for some deploy contexts (values masked); test/live mode needs confirmation.
- STRIPE_WEBHOOK_SECRET is not configured.
- SUPABASE_BUCKET still has a legacy value; V1 quote/admin functions target mrnd-ecu-private explicitly and do not depend on this variable. Avoid using legacy upload functions without reviewing their configuration.
- RESEND_API_KEY and RESEND_FROM_EMAIL are still missing. A public Supabase publishable key is embedded where needed; service-role credentials remain server-only.

Data/storage
- Supabase project: givaymbezlenfmajgrss, region eu-west-1.
- New private bucket: mrnd-ecu-private, max 8 MiB.
- Old private bucket: ecu clients, preserved and untouched.
- Database schema migration applied and verified; tables have RLS enabled.

No customer orders or production sales should be switched on until Stripe webhook verification, admin authorization, upload/download security, email delivery, legal terms and end-to-end testing are complete.
