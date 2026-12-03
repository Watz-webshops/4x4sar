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

## Testen vanaf je telefoon (GitHub Codespaces)
1. Open in je mobiele browser (desktop-weergave) github.com/codespaces en kies *New codespace*.
2. Repo `Watz-webshops/4x4sar`, branch `claude/pensive-tesla-tln116`.
3. De Codespace installeert en start de app zelf. Open daarna poort 3000 (tabblad *Ports*) en kies de demo-login.

## Scripts
`npm test` (matching unit tests), `npm run typecheck`, `npm run lint`, `npm run db:seed`.
Data staat in `.data/` (verwijder die map om opnieuw te beginnen).
