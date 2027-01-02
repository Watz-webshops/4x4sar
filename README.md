# Recovery Heroes (4x4sar)

Community-platform: vastgereden 4x4-rijders (Avonturiers) vinden snel hulp van Heroes in de buurt.
Zie het PRD en plan voor details. Dit is **Mijlpaal 1**: de volledige kernflow met demo-gebruikers.

## Snel testen (lokaal, zonder configuratie)

```bash
npm install
npm run setup   # maakt .env, lokale database en demo-gebruikers
npm run dev     # http://localhost:3000
```

Op de landingspagina kies je een demo-login:

| Knop | Gebruiker | Rol |
| --- | --- | --- |
| Avonturier | Ann | plaatst oproepen |
| Hero | Hugo | in bereik van de testlocatie |
| Beide | Bea | avonturier én hero, wissel in de header |
| Hero buiten bereik | Felix | Parijs, ontvangt de oproep niet |

### Scenario
1. Venster A: login als **Avonturier** -> "IK HEB HULP NODIG" -> *Gebruik testlocatie* -> foto kiezen -> versturen.
2. Venster B (ander browserprofiel of incognito): login als **Hero (Hugo)** -> oproep verschijnt binnen enkele seconden -> ETA invullen -> Accepteren.
3. In A verandert de status naar ASSIGNED met ETA. In B: "Ik ben onderweg" -> ... -> "Recovery voltooid".
4. In A: "Bevestig opgelost en sluit".

Meldingen zijn in demo-modus een polling-scherm plus een log in de serverconsole (`[notify] ...`).

## Nieuw in mijlpaal 2
- **Profiel** (`/app/profile`): naam, bijnaam, rollen, voertuigen toevoegen/verwijderen, Hero-profiel (beschikbaarheid, werkgebied, ervaring, max. gewicht, uitrusting, thuislocatie).
- **Publieke incidentpagina** (`/incident/{id}`, zonder login): status, voertuigtype, geanonimiseerde kaart, foto's, tijdlijn, deelknoppen (Facebook, WhatsApp, Messenger, Telegram, kopieer link) en Open Graph. Toont nooit telefoon, e-mail, nummerplaat of exacte GPS (afgedwongen in `src/lib/views.ts`, getest).
- **Reviews** na een afgeronde interventie, in beide richtingen.
- **Ranglijsten** (`/app/leaderboard`): Super Heroes en Unlucky Adventurers, altijd of deze maand; opt-out in je profiel.
- Matching houdt nu ook rekening met het max. recovery-gewicht van de Hero.

Bestaande lokale data blijft werken. Wil je opnieuw beginnen, verwijder dan de map `.data/` en voer `npm run setup` uit.

## Nieuw in mijlpaal 3
- **Echte accounts naast de demo-login**: inloggen of registreren met je e-mailadres (magic link). In testmodus (`DEV_SHOW_MAGIC_LINK=true`) verschijnt de link op het scherm en in de serverconsole (`[mail] ...`); met `RESEND_API_KEY` wordt echt gemaild. Google en Apple verschijnen automatisch zodra `AUTH_GOOGLE_*` / `AUTH_APPLE_*` in `.env` staan.
- **Welkomstscherm** voor nieuwe gebruikers: naam, telefoon, taal, rol (Avonturier / Hero / Beide) en de verplichte disclaimer. De disclaimer moet je opnieuw aanvinken bij je eerste oproep.
- **Verificatie** op het profiel: e-mail (via de magic link) en telefoon (testcode op het scherm).
- **Melden** van incident, foto en gebruiker (`/app/report`) en een **moderatiepagina** `/admin/reports` voor admins. Demo-login "Moderator (Mo)".

Gebruik na een `git pull` eenmalig `npm run setup`: dat voegt `AUTH_SECRET` toe aan je bestaande `.env`.

## Nieuw in mijlpaal 4
- **Escalatie** van een oproep: T+0 de 3 beste Heroes (ronde 1), T+5 min de rest (ronde 2), T+10 min e-mailfallback voor wie nog niet reageerde, T+15 min wordt de avonturier gevraagd de oproep te delen (en WhatsApp als laatste redmiddel, achter `WHATSAPP_ENABLED`, voorlopig enkel logging). Na een acceptatie stopt de escalatie. Op de oproeppagina zie je de stappen; in demo-modus springt de knop **"Demo: ga naar de volgende stap"** meteen naar de volgende stap.
- **Web Push**: zet in de header "Meldingen aanzetten". `npm run setup` genereert de VAPID-sleutels. Op iPhone werkt push alleen als je de app eerst toevoegt aan je beginscherm. Zonder toestel of sleutels valt het systeem terug op de andere kanalen; de **Meldingenlog** op het Hero-scherm toont per kanaal wat er gebeurde.
- **E-mail** via Resend (`RESEND_API_KEY`), anders komt het bericht in de serverconsole.
- **Foto's** staan nu in de database, zodat de app ook zonder schijf (Vercel) werkt.
- **Echte Postgres** (Neon): zet `DATABASE_URL` en de app gebruikt die in plaats van de ingebouwde database. De tabellen worden automatisch aangemaakt.
- `ESCALATION_SCALE=0.02` maakt 5 minuten 6 seconden (handig om de timers echt te zien). `/api/cron/escalate` (met `CRON_SECRET`) kan je elke minuut laten aanroepen door een scheduler; de stappen schuiven ook op zodra iemand een dashboard bekijkt.

### Preview in de browser (Vercel + Neon)
1. Maak een Neon-project en kopieer de connection string.
2. Importeer de repo in Vercel (branch `claude/pensive-tesla-tln116`) en zet deze variabelen: `DATABASE_URL`, `AUTH_SECRET` (willekeurige lange string), `DEMO_MODE=true`, `DEV_SHOW_MAGIC_LINK=true`, `CRON_SECRET`, en voor push `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (de sleutels staan na `npm run setup` in je lokale `.env`).
3. Deploy. Open daarna `/api/demo-login?as=adventurer` of de landingspagina. `DEV_SHOW_MAGIC_LINK` en de demo-login gelden alleen voor een testomgeving: zet ze uit zodra er echte gebruikers zijn.
4. Laat een gratis scheduler (bv. cron-job.org) elke minuut `https://<jouw-app>/api/cron/escalate?secret=<CRON_SECRET>` aanroepen.

Let op: `DEV_SHOW_MAGIC_LINK` wordt in een productiebuild genegeerd, dus voor inloggen via e-mail in zo'n omgeving heb je `RESEND_API_KEY` nodig. De demo-login blijft dan wel werken zolang `DEMO_MODE=true`.

## Nieuw in mijlpaal 5 (hardening en meertaligheid)

- **Talen**: Nederlands, Frans, Engels, Duits (next-intl, zonder taalprefix in de URL). Taalkeuze: cookie `lang` (taalwisselaar op de landingspagina en in het profiel) → taal van de ingelogde gebruiker → `Accept-Language` van de browser → Nederlands. Pushmeldingen en e-mails gaan uit in de taal van de **ontvanger**.
  - Teksten staan in `messages/{nl,fr,en,de}.json`, **gegenereerd** uit `scripts/messages-source.py` (één tabel, vier talen). Pas teksten daar aan en draai `python3 scripts/messages-source.py`. Een unit-test bewaakt dat alle talen dezelfde sleutels en placeholders hebben.
  - De disclaimertekst en de FR/DE/EN-vertalingen zijn niet juridisch nagekeken. Laat de disclaimer controleren voor je live gaat.
  - De moderatiepagina's (`/admin/*`) blijven bewust Nederlands.
- **Rate limits** (tabel `rate_events`): registratie 5/dag/IP, login 20/uur/IP, oproepen 10/dag/gebruiker, foto's 50/dag/gebruiker, met duidelijke melding in de UI.
- **GDPR**: data-export (`/app/profile/export`, JSON) en account verwijderen (anonimiseert naam, e-mail, telefoon, nummerplaten, foto's en pushabonnementen; oproepen blijven anoniem voor statistiek). Bewaartermijn via `RETENTION_DAYS`, opruiming via `/api/cron/maintenance`.
- **Versleutelde persoonsgegevens**: telefoon en nummerplaat met AES-256-GCM (`PII_KEY`, aangemaakt door `npm run setup`). Bewaar deze sleutel: zonder sleutel zijn de gegevens onleesbaar.
- **Beveiligingsheaders**: CSP, HSTS (productie), X-Content-Type-Options, Referrer-Policy, X-Frame-Options.
- **Audit en logging**: `audit_log` (login, registratie, oproep, acceptatie, melding, moderatie, verwijdering) en JSON-logs; admin-pagina's `/admin/audit` en `/admin/kpis`. De KPI's worden op aanvraag berekend uit `incident_events` (geen aparte `kpi_events`-tabel).

## Nieuw in mijlpaal 6 (ontbrekende functies)

- **Meerdere foto's** per oproep (tot 5, met verwijderen) en een optioneel **ontmoetingspunt**. Dat punt ziet alleen de toegewezen Hero, nooit de publieke pagina.
- **Voertuigfoto** en **lier-trekkracht**: een lier die minder dan 1,5x het voertuiggewicht trekt telt niet mee in de matchingscore.
- **Live locatie van de Hero** (opt-in, `/api/hero/location`): een positie jonger dan 2 uur gaat voor op de thuislocatie bij matching.
- **Ratingformule**: Bayesiaans gemiddelde (`src/lib/rating.ts`), zodat één review van 5 sterren niet boven dertig goede uitkomt.
- **Maximum aantal lopende oproepen** per avonturier (`MAX_ACTIVE_INCIDENTS`, standaard 2).
- **Moderatie**: gebruiker blokkeren/deblokkeren en gemelde foto's verwijderen (`/admin/reports`). Een geblokkeerde gebruiker kan de app niet meer gebruiken en krijgt geen oproepen. De adminpagina's zijn nu ook vertaald.
- **Twilio** (SMS-verificatie en WhatsApp als laatste redmiddel): actief zodra `TWILIO_*` is ingesteld, nummers in E.164. Zonder sleutels blijft het bij logging. Alleen een 2xx-antwoord van Twilio telt als verzonden. Niet getest met een echt account.
- **CI** (`.github/workflows/ci.yml`): lint, typecheck, tests, build en controle dat `messages/` klopt met de bron.
- **Escalatie-cron**: Vercel Hobby laat alleen dagelijkse crons toe (`vercel.json`). Voor de 5-minutentik is er `.github/workflows/escalate.yml`; zet de repo-secrets `APP_URL` en `CRON_SECRET`.

Bewust niet gedaan: foto's in S3 (bleef in de database; S3 vraagt een bucket en sleutels) en SSE (polling werkt op serverless platforms zonder permanente verbindingen).

## Testen vanaf je telefoon (GitHub Codespaces)
1. Open in je mobiele browser (desktop-weergave) github.com/codespaces en kies *New codespace*.
2. Repo `Watz-webshops/4x4sar`, branch `claude/pensive-tesla-tln116`.
3. De Codespace installeert en start de app zelf. Open daarna poort 3000 (tabblad *Ports*) en kies de demo-login.

## Scripts
`npm test` (matching unit tests), `npm run typecheck`, `npm run lint`, `npm run db:seed`.
Data staat in `.data/` (verwijder die map om opnieuw te beginnen).

## Milestone 7: live tracking and Android app

**Two-way tracking (web, works now).** While a call is ASSIGNED..RECOVERING, the adventurer and the assigned hero can each press "Deel mijn positie". Each side only sees the other's position, distance and ETA. Only the latest position is stored (`incident_tracks`, no history), it is removed when the call is resolved/closed, on account deletion, and by the maintenance cron after one day. Non-participants get 403. Heroes get navigation buttons (Google Maps, Waze, Apple Maps, `geo:`), which also work from the car through the phone's maps app.

**Android app (`android/`).** Kotlin WebView shell around the web app, with a foreground location service (tracking continues with the screen off), a call watcher for heroes (menu: "Oproepmeldingen") that shows `MessagingStyle` notifications you can answer by voice in Android Auto ("ja" / "nee"), and a server-URL screen. Build: GitHub Actions workflow `Android` (unit tests, lint, debug APK as artifact `recovery-heroes-debug-apk`). Set the repository variable `APP_URL` (or run the workflow manually with `baseUrl`) to bake in your server URL; otherwise change it in the app.

Install: download the artifact from the Actions run, unzip, `adb install app-debug.apk` or open it on the phone ("unknown sources").

Not done / not tested: real GPS and a real device, Android Auto head unit (DHU), FCM push (needs your own Firebase project; polling every 20 s until then), a full Car App Library UI (next step), CarPlay (needs an iOS app and an Apple entitlement).

## Milestone 8: Android Auto screen (Car App Library, category POI)

The app now registers a car service. On the head unit a hero sees: the list of open calls (refreshed every 15 s) and active help; a call screen with Accept / Decline (ETA 30 min by default, nothing to type while driving); an active-help screen with Navigate (opens the navigation app on the exact location) and Share position. Not logged in as a hero: the screen asks to log in on the phone.

Test (needs the Android Auto Desktop Head Unit or a car): install the debug APK, in Android Auto settings enable developer mode and "Unknown sources", start the head unit server, connect the DHU, open Recovery Heroes. The host validator currently allows every host so the DHU works; before a Play release replace it with the allow-list of Google's hosts and apply for the POI category in Play Console.

Not tested here: any real car or DHU rendering, Play approval. CI builds, lints and unit-tests the code only.

## Milestone 9: game layer (web)

XP, levels (Rookie to Legend), six badges and wink-titles for adventurers are derived from existing data (no extra tables): `src/lib/gamification.ts` (pure, tested) and `gamification-data.ts`. XP only counts for RESOLVED/CLOSED calls. Adventurer calls never earn points. Leaderboards "Super Heroes" and "Unlucky Adventurers" sit under `/app/leaderboard`.

## Hero flow after milestone 9 (web, tested in a browser)

- **ETA from the distance.** The accept form suggests an arrival time from the distance (`suggestEta`: distance at 40 km/h plus 5 minutes margin, rounded up to 5, minimum 5). The hero can change it, or add +5/+10/+20/+30 minutes when he cannot leave right away (`EtaField`); an empty value also uses the suggestion. Live tracking replaces it once the hero shares. The Android app still sends a fixed 30 until the big Android update.
- **Accept, or accept and share.** The call card has two buttons; "accept and share location" starts live sharing on the next page, plain accept never shares. Sharing stays optional for the adventurer; the screen explains what it adds (status follows by itself, the other side sees you coming).
- **Automatic status.** With sharing on, ASSIGNED becomes EN_ROUTE when the hero moves (speed at least 5 km/h or 50 m closer) and ARRIVED within 120 m of the vehicle (`autoStatus`). If the hero stays within 300 m for a minute, ARRIVED becomes RECOVERING (`autoRecovering`). Manual steps stay under "No GPS?". The hero has one finishing tap; the adventurer can also tap "I've been helped".
- **Cannot come after all.** Only before arrival (ASSIGNED/EN_ROUTE). The call returns to MATCHING, the hero is marked `WITHDRAWN` (not asked again), the adventurer is told, escalation resumes. API: `POST /api/hero/respond` with `action: "withdraw"` and an optional `reason`.
- **Extra hero on site.** From ARRIVED/RECOVERING the lead hero asks for hands, a stronger winch or more equipment (`src/lib/support.ts`, table `incident_helpers`). The best matching heroes nearby are notified (max 5 at once, one open request at a time, max 2 extra heroes per call). Extra heroes accept the same way as a lead hero: a suggested arrival time with +5/+10/+20/+30, and two buttons ("I will help" or "I will help and share my location"); the adventurer and lead hero see each extra hero's arrival time. Extra heroes who accept get the exact location and navigation links, may leave again, and earn XP for a finished call (no speed or night bonus). The adventurer sees how many joined. Each extra hero can share their own position (role `helper:<userId>` in `incident_tracks`): the adventurer and the lead hero see name, distance and ETA of every extra hero who shares, the extra hero sees the lead hero but never the adventurer's live position. The track is removed when the extra hero leaves, when the call ends and on account deletion.

## Sharing a call

The share message holds text with vehicle and **region**, the link to the call and the link to the app; the **photo** goes in `og:image` of the public page and in the native share sheet when the device supports files (`src/components/ShareButtons.tsx`, `src/lib/share.ts`). The region name comes from an offline list (`src/lib/region.ts`), so no location is sent to a geocoder; the public page only has the anonymized position (radius circle), never the exact spot, name, phone or plate.

- **Preview without sending:** `/app/incident/<id>/share` (owner only) shows the chat message and the link card.
- **Facebook:** the button copies the message and opens Facebook's own share dialog, where the user picks their profile or a group (with search). Facebook ignores prefilled text, so the user pastes it.
- **Limits:** social networks can only build the link card for a publicly reachable URL, not for `localhost`. The native share sheet needs a real phone.

## Improvements after the full review (web, tested in a browser)
- **Cancel a call** at any moment (got free, other help, not possible, mistake). The assigned Hero, extra Heroes and everybody still being asked get a message; a cancelled call gives no XP and does not count in the leaderboard.
- **Heroes who come online later** get calls that are still waiting (`rematchOpenCalls` in `src/lib/escalate.ts`, at most every 20 s, calls up to 24 h old). One-tap **online/offline** on the Hero screen.
- **Messages to the adventurer** when a Hero accepts, arrives or finishes, and to the Hero when the adventurer confirms.
- **One intervention at a time** per Hero; a Hero who was just too late now sees why.
- **Bad reception**: a call that cannot be sent keeps its photos and position, is sent again once there is a connection (never twice, through a request id) and offers a text message with the position. `public/offline.html` replaces the browser error.
- **Privacy**: EXIF data (GPS) is removed from every uploaded photo on the server (`src/lib/photo.ts`). A changed phone number must be verified again.
- **Vehicles**: up to five photos each, shrunk in the browser; "Mijn wagens" on the home screen.
- **Layout**: bottom tab bar, main action within thumb reach, active intervention or call first. Logging out is on the profile page. The test location button only shows in demo mode.

## Contact during a call (web)
- **Chat** between the adventurer, the assigned Hero and accepted extra Heroes, from acceptance until the call ends (`src/lib/chat.ts`). Text is stored encrypted, notifications do not contain it, and a new Hero never sees what was said with one who withdrew. Deleted 30 days after writing once the call is finished (maintenance cron).
- Chat photos (only readable by people on the call, metadata removed), quick replies, "seen by", an unread counter on the call and on the home screen, and a report link.
- **Call and WhatsApp buttons** appear only when the other side switched on "Toon mijn nummer tijdens een oproep" in the profile (off by default), and only between the adventurer and the assigned Hero. They open the phone's own dialer or WhatsApp.

## Vehicles and low-emission zones
Each vehicle has a "Toegelaten in LEZ" checkbox. It is the owner's own statement (rules differ per city and are not checked) and is shown to Heroes next to the vehicle on a call.

## Reviews
After a recovery the adventurer and every Hero who helped (assigned and extra) review each other in pairs (stars, optional text). Heroes do not review each other. Double blind: a pair becomes visible when both wrote, or 14 days after the recovery, and after that nobody can add one (`src/lib/review-rules.ts`, `src/lib/reviews.ts`). Hidden reviews do not count for ratings, XP or badges. Visible ones are on `/app/user/{id}`: for the person, anyone they had a call with, and, when they show up in the leaderboards, every signed-in user. Reviews can be reported and removed by a moderator. An extra Hero who left before the end does not take part, as with XP.

## Avatar
On the profile page the round photo in the header is a button that opens a menu: own photo, any photo of your own vehicles, or clear. It is shown in the header, leaderboards, chat and to the adventurer when you are on your way; without one, the first letter of the name is used. Deleting the photo, the vehicle or the account removes it; an uploaded avatar is deleted from storage once replaced.

## Status of the Android app

The debug APK (0.3.0) has: accept, accept and share, withdraw in the app and on the Android Auto screens. It does not yet have: extra hero requests, the "recovery in progress" step in the car screens, or sharing through the Android share sheet. The plan is to update the whole Android app once in one go.
