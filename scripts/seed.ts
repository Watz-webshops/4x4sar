import { seed } from '../src/lib/seed-data';
seed().then((created) => {
  console.log(created ? 'Seed klaar: demo-gebruikers aangemaakt.' : 'Seed al aanwezig.');
  process.exit(0);
});
