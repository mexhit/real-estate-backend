import { buildRateAlertEmail } from './rate-alert-email';

const base = {
  firstName: 'Ana <b>',
  currency: 'USD',
  previousRate: 81.6,
  newRate: 81.4,
  source: 'iliria98.com',
  fetchedAt: new Date('2026-11-30T10:05:00Z'),
  dashboardUrl: 'https://app.test',
};

describe('buildRateAlertEmail', () => {
  it('describes a fall', () => {
    const { subject, html, text } = buildRateAlertEmail(base);
    expect(subject).toBe('USD fell to 81.40 (−0.20 lek)');
    expect(text).toContain('81.60 → 81.40');
    expect(html).toContain('▼ −0.20 lek');
    expect(html).toContain('Ana &lt;b&gt;');
    expect(html).toContain('11:05');
  });

  it('describes a rise', () => {
    const { subject, html } = buildRateAlertEmail({
      ...base,
      newRate: 81.8,
    });
    expect(subject).toBe('USD rose to 81.80 (+0.20 lek)');
    expect(html).toContain('▲ +0.20 lek');
  });
});
