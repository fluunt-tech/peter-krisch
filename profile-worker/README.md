# Interim profile requests

The German and English pages use one Cloudflare Worker and send the same current profile PDF. The Worker reads the file on each eligible request from the default branch of a private GitHub repository. The public GitHub Pages build contains no PDF or service credentials.

## Configure the services

1. In Cloudflare Turnstile, create a managed widget for `interim.fluunt.de`. Save the public site key separately from the secret key.
2. In Resend, verify the sender domain and create a sending key scoped to that domain. Set the sender to an address on the verified domain. To make the reply path useful, use a mailbox that accepts replies.
3. Create a GitHub credential with read-only Contents access to just the private repository containing `Profil_Peter_Krisch.pdf` in its root.
4. From this directory, deploy the Worker with `npx wrangler@4 deploy`. Set the following values using `npx wrangler@4 secret put NAME`. Use a securely generated random value for `RATE_LIMIT_KEY`.

| Worker secret | Value |
| --- | --- |
| `TURNSTILE_SECRET_KEY` | Turnstile secret key |
| `RESEND_API_KEY` | Resend sending key |
| `PROFILE_FROM` | Verified sender, for example `FLUUNT Interim <profil@example.com>` |
| `PROFILE_GITHUB_REPO` | Private profile repository in `owner/repository` format |
| `PROFILE_GITHUB_TOKEN` | The GitHub credential from step 3 |
| `RATE_LIMIT_KEY` | Random server-side key for deriving rate-limit identifiers |

5. Add `VITE_INTERIM_PROFILE_ENDPOINT` (the Worker URL with `/profile` appended) and `VITE_INTERIM_PROFILE_TURNSTILE_SITE_KEY` (public key) as Actions variables for the Pages repository. Review the privacy policy for the form and the two providers before enabling the form. Run the “Publish website to GitHub Pages” workflow and verify delivery using an account you control.

The form only appears when both build variables are present. The Worker checks the Turnstile action and hostname and limits submissions to eight per network address per hour, one per recipient per 24 hours, and 80 per 24 hours across the site. Its quota state uses keyed identifiers and timestamps, cleared after the respective window. A failed upstream send still consumes a quota slot. Resend handles the address and email to deliver the attachment.
