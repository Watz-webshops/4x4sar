import { seed } from '../src/lib/seed-data';
import { loadEnv } from './load-env';

loadEnv();
seed().then((created) => {
  console.log(created ? 'Seed klaar: demo-gebruikers aangemaakt.' : 'Seed al aanwezig.');
  process.exit(0);
});
