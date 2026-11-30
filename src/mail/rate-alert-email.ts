export type RateAlertEmailParams = {
  firstName: string;
  currency: string;
  previousRate: number;
  newRate: number;
  source: string;
  fetchedAt: Date;
  dashboardUrl: string;
};

const BRAND = '#0F3D3E';
const ACCENT = '#F5B83D';
const UP = '#15803D';
const DOWN = '#B91C1C';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const formatRate = (value: number) => value.toFixed(2);

const formatTime = (at: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Tirane',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);

export function buildRateAlertEmail(params: RateAlertEmailParams): {
  subject: string;
  html: string;
  text: string;
} {
  const { currency, previousRate, newRate, source, fetchedAt } = params;
  const change = Math.round((newRate - previousRate) * 100) / 100;
  const rose = change > 0;
  const color = rose ? UP : DOWN;
  const arrow = rose ? '▲' : '▼';
  const verb = rose ? 'rose' : 'fell';
  const sign = rose ? '+' : '−';
  const changeText = `${sign}${formatRate(Math.abs(change))}`;
  const when = formatTime(fetchedAt);

  const subject = `${currency} ${verb} to ${formatRate(newRate)} (${changeText} lek)`;
  const text = [
    `Hi ${params.firstName},`,
    '',
    `The ${currency} sell rate ${verb}: ${formatRate(previousRate)} → ${formatRate(newRate)} lek (${changeText}).`,
    `Source: ${source}`,
    `Time: ${when} (Tirana)`,
    '',
    `Open the dashboard: ${params.dashboardUrl}`,
    '',
    'You get this because you turned on a rate alert. You can change or turn it off in the app.',
  ].join('\n');

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#EEF2F2;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(`${currency} ${verb} ${changeText} lek to ${formatRate(newRate)}`)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F2;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:100%;max-width:480px;background:#FFFFFF;border-radius:16px;overflow:hidden;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#1F2937;">
        <tr><td style="background:${BRAND};padding:22px 28px;">
          <span style="font-size:20px;font-weight:700;color:#FFFFFF;letter-spacing:-0.3px;">Listwise</span>
          <span style="float:right;font-size:12px;font-weight:700;color:${BRAND};background:${ACCENT};border-radius:999px;padding:4px 10px;">Rate alert</span>
        </td></tr>
        <tr><td style="padding:28px 28px 8px;">
          <p style="margin:0 0 4px;font-size:14px;color:#6B7280;">Hi ${escapeHtml(params.firstName)},</p>
          <h1 style="margin:0;font-size:22px;line-height:1.3;color:${BRAND};">${escapeHtml(currency)} sell rate ${verb}</h1>
        </td></tr>
        <tr><td style="padding:16px 28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F8F8;border-radius:12px;">
            <tr><td align="center" style="padding:24px 12px;">
              <div style="font-size:15px;color:#9CA3AF;text-decoration:line-through;">${formatRate(previousRate)}</div>
              <div style="font-size:42px;font-weight:700;line-height:1.2;color:${BRAND};">${formatRate(newRate)} <span style="font-size:16px;font-weight:600;color:#6B7280;">lek</span></div>
              <div style="margin-top:10px;display:inline-block;font-size:14px;font-weight:700;color:${color};background:${rose ? '#DCFCE7' : '#FEE2E2'};border-radius:999px;padding:5px 14px;">${arrow} ${changeText} lek</div>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:4px 28px 8px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
            <tr>
              <td style="padding:8px 0;color:#6B7280;border-top:1px solid #E5E7EB;">Rate source</td>
              <td align="right" style="padding:8px 0;font-weight:600;border-top:1px solid #E5E7EB;">${escapeHtml(source)}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:#6B7280;border-top:1px solid #E5E7EB;">Time (Tirana)</td>
              <td align="right" style="padding:8px 0;font-weight:600;border-top:1px solid #E5E7EB;">${escapeHtml(when)}</td>
            </tr>
          </table>
        </td></tr>
        <tr><td align="center" style="padding:20px 28px 28px;">
          <a href="${escapeHtml(params.dashboardUrl)}" style="display:inline-block;background:${BRAND};color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;border-radius:10px;padding:12px 26px;">Open dashboard</a>
        </td></tr>
        <tr><td style="background:#F6F8F8;padding:16px 28px;font-size:12px;line-height:1.5;color:#9CA3AF;">
          You are receiving this because you turned on a rate alert. You can change the margin or turn it off in the app.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}
