# নাচোল ২০ লিটার জার পানি — Order & Operations System

Next.js (App Router) + PostgreSQL (Drizzle). Bangla UI, mobile first, installable (PWA manifest).

## Roadmap → where it lives

| Stage | Feature | Route |
|---|---|---|
| 0 Survey | Bangla registration/survey form, consent, geolocation | `/register` |
| 0 Survey | Results: % per price, demand per price, by type/area | `/admin/survey` |
| 1 MVP | Customer login (phone + SMS OTP), order form with live capacity | `/login`, `/account` |
| 1 MVP | Today's orders, capacity bar, customer list/profile, CSV export, orders on behalf of customers | `/admin`, `/admin/orders`, `/admin/customers` |
| 1 MVP | SMS: new-order alert to owner + confirmation to customer | `/admin/sms` |
| 2 Ops | Delivery staff screen (own login, today's route only, offline queue) | `/admin/delivery` |
| 2 Ops | Jar ledger and deposits, dues, monthly statement, reminders, manual bKash/Nagad TrxID verification | customer profile, `/admin/billing` |
| 2 Ops | Subscriptions with pause/resume | `/admin/subscriptions` |
| 3 Quality | Production, wash/rejection, stock, lab tests (public page), maintenance | `/admin/production`, `/admin/quality`, `/quality` |
| 3 Growth | Expenses, cost/profit per jar, demand vs capacity advice | `/admin/expenses`, `/admin/reports` |

Daily jar cap = `(measured L/h × hours + tank litres) / 20 − safety margin` (editable in `/admin/settings`).
Set **Survey mode** there to run Stage 0 (no orders or payments taken).

## Environment variables

| Name | Purpose | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL | from `.env` |
| `ADMIN_PASSWORD` | admin login | `admin123` (**change it**) |
| `DELIVERY_PASSWORD` | delivery staff login | `delivery123` (**change it**) |
| `SESSION_SECRET` | signs session cookies | dev value (**change it**) |
| `SMS_API_URL` | provider HTTP GET URL with `{to}` and `{message}` placeholders | unset → SMS only logged; OTP shown on screen (demo mode) |
| `ADMIN_WHATSAPP_NUMBER` | default admin WhatsApp recipient if unset in `/admin/settings` | unset → uses WhatsApp number saved in `/admin/settings` |
| `WHATSAPP_CLOUD_TOKEN` & `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp Cloud API v21.0 credentials | unset → simulated log unless another provider is set |
| `WHATSAPP_TEMPLATE_NAME` & `WHATSAPP_TEMPLATE_LANG` | optional approved Meta template fallback outside 24h window | unset (`en_US`) |
| `CALLMEBOT_API_KEY` | CallMeBot free WhatsApp alert key | unset |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` | Twilio WhatsApp API credentials | unset |
| `WHATSAPP_WEBHOOK_URL` & `WHATSAPP_WEBHOOK_TOKEN` | custom WhatsApp gateway / webhook endpoint | unset |
| `CLOUDINARY_URL` (or `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) | persistent cloud storage for uploaded lab reports (PDF/images) | unset → local `storage/reports` |

## Privacy (PDP Act 2026)

Consent timestamp stored, optional separate promo consent, deletion requests (customer account or `/privacy`),
admin "anonymise" action that keeps only financial rows, delivery staff see only today's route.
Have a local lawyer confirm the details.
