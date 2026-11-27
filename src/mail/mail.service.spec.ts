import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

describe('MailService', () => {
  const params = {
    to: 'a@b.com',
    firstName: 'Ana <b>',
    link: 'https://app/accept-invite?token=x',
    expiresInDays: 7,
  };
  const config = (values: Record<string, string>) =>
    ({ get: (key: string) => values[key] }) as unknown as ConfigService;
  const full = {
    MJ_APIKEY_PUBLIC: 'pub',
    MJ_APIKEY_PRIVATE: 'priv',
    SENDER_EMAIL: 'from@x.com',
  };

  afterEach(() => jest.restoreAllMocks());

  it('posts the invitation to Mailjet with basic auth and an escaped name', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true } as Response);

    await new MailService(config(full)).sendInvitation(params);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.mailjet.com/v3.1/send');
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: `Basic ${Buffer.from('pub:priv').toString('base64')}`,
    });
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.Messages[0].To[0].Email).toBe('a@b.com');
    expect(body.Messages[0].HTMLPart).toContain('Ana &lt;b&gt;');
    expect(body.Messages[0].HTMLPart).toContain(params.link);
  });

  it('throws when Mailjet is not configured', async () => {
    await expect(
      new MailService(config({})).sendInvitation(params),
    ).rejects.toThrow('Mailjet is not configured');
  });

  it('throws when Mailjet rejects the send', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: false, status: 401 } as Response);
    await expect(
      new MailService(config(full)).sendInvitation(params),
    ).rejects.toThrow('401');
  });
});
