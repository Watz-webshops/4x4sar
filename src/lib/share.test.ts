import { describe, expect, it } from 'vitest';
import { buildShareMessage } from './share';

describe('buildShareMessage', () => {
  it('has text, incident link and app link in that order', () => {
    const m = buildShareMessage('🆘 Recovery nodig – regio Brussel.', 'https://x.test/incident/1', 'Word Hero:', 'https://x.test/');
    expect(m.split('\n')).toEqual(['🆘 Recovery nodig – regio Brussel.', 'https://x.test/incident/1', '', 'Word Hero: https://x.test/']);
  });
});
