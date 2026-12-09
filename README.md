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

## Testen vanaf je telefoon (GitHub Codespaces)
1. Open in je mobiele browser (desktop-weergave) github.com/codespaces en kies *New codespace*.
2. Repo `Watz-webshops/4x4sar`, branch `claude/pensive-tesla-tln116`.
3. De Codespace installeert en start de app zelf. Open daarna poort 3000 (tabblad *Ports*) en kies de demo-login.

## Scripts
`npm test` (matching unit tests), `npm run typecheck`, `npm run lint`, `npm run db:seed`.
Data staat in `.data/` (verwijder die map om opnieuw te beginnen).
