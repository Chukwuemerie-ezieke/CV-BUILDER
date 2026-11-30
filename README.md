# Harmony CV Builder

A free AI CV and resume builder from **Harmony Digital Consults Ltd**: *Better technology. Clearer futures.*

People write their CV with a live A4 preview, improve it with AI, match it to a job advert, and download it as Word (.docx), print-ready HTML for PDF, or plain text. Before they can download, they leave their contact details with NDPA-compliant consent, which makes the tool a lead source for Harmony's career services.

## What's in this repo

| Path | What it does |
| --- | --- |
| `index.html` | The whole app: editor, live preview, three CV layouts, AI buttons, lead form and exports. No build step. |
| `functions/api/ai.js` | `POST /api/ai`: writes summaries, polishes bullets, suggests skills and matches a CV to a job advert. Prompts are kept on the server, so the endpoint isn't an open AI proxy. |
| `functions/api/lead.js` | `POST /api/lead`: saves a lead only when the consent box is ticked. `GET` exports a CSV and `DELETE` erases a lead; both need the admin token. |

## Deploy on Cloudflare Pages

1. In Cloudflare, open **Workers & Pages**, choose **Create**, then **Pages**, then **Connect to Git**, and pick this repo.
2. Build settings: no framework, leave the build command empty, and set the output directory to `/`.
3. Under **Settings**, go to **Variables and secrets** and add:
   - `ANTHROPIC_API_KEY` (secret, required)
   - `MODEL` (optional, default `claude-haiku-5-5`)
   - `LEADS_ADMIN_TOKEN` (secret: a long random string, needed to export or delete leads)
4. Under **Settings**, go to **Bindings** and add KV namespaces:
   - `LEADS` (required)
   - `RATE` (optional: limits each visitor to 40 AI requests a day, stored only as a hashed IP that expires daily)
5. Optional: add a custom domain such as `cv.harmonydigitalconsults.com.ng`, and a Cloudflare rate-limiting rule on `/api/*`.

Each push to `main` redeploys the site.

## Getting your leads

```bash
curl -H "Authorization: Bearer $LEADS_ADMIN_TOKEN" https://YOUR-DOMAIN/api/lead > leads.csv
```

Erase someone on request (NDPA right to erasure):

```bash
curl -X DELETE -H "Authorization: Bearer $LEADS_ADMIN_TOKEN" "https://YOUR-DOMAIN/api/lead?email=person@example.com"
```

Only send tips and offers to people marked **Yes** in the *Marketing consent* column. Everyone else agreed only to receive their download and a follow-up about career services.

## NDPA compliance notes

- Consent is explicit and unbundled. The required box covers delivery and follow-up. Marketing has its own optional box, unticked by default.
- Each lead records the consent wording version and a timestamp. If you change the privacy wording in `index.html`, also update `CONSENT_VERSION`.
- No IP address, CV content or device data is stored. CV text stays in the visitor's browser and goes to the AI provider only when they press an AI button. The privacy notice discloses this cross-border transfer (Anthropic, United States).
- The privacy notice sets a retention period of 24 months. Delete older records on that schedule.
- Check with a licensed Data Protection Compliance Organisation whether your volume of data subjects means you must register with the NDPC and file annual compliance audits.

## Brand

The app uses Harmony Digital Consults' brand: deep teal `#003e51`, teal `#01696F`, accent `#0a8f8f`, gold `#e4b139`, and the Plus Jakarta Sans font. The logo is embedded in `index.html`.

## Contact

Harmony Digital Consults Ltd, No. 13 Stadium Rd, Ekwulobia, Anambra State
info@harmonydigitalconsults.com.ng · https://harmonydigitalconsults.com.ng
