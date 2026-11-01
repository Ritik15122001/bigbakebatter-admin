import { useMemo, useState } from 'react';
import {
  Page, Card, Button, Field, Input, Switch, Segmented, FormSection, Alert, Status, Loader, KeyValue, toast, useAsync, useConfirm,
} from '../ui';
import { SaveBar, PasswordInput } from '../ui/ext-web';
import { useUnloadGuard } from '../ui/ext-web-utils';
import { adminService } from '../services/adminService';
import { useAuthStore } from '../store/authStore';
import { fmtDateTime, fmtRelative } from '../utils/format';

const SECURITY = [
  { value: 'ssl', label: 'SSL / TLS', port: 465 },
  { value: 'starttls', label: 'STARTTLS', port: 587 },
  { value: 'none', label: 'None', port: 25 },
];
const DEFAULT_PORTS = SECURITY.map((s) => s.port);

/** Common providers — one click fills the server, port and security. */
const PRESETS = [
  { name: 'Gmail', host: 'smtp.gmail.com', port: 587, security: 'starttls', tip: 'Turn on 2-step verification, then create an App password (Google Account → Security → App passwords) and use it as the password.' },
  { name: 'Outlook / Microsoft 365', host: 'smtp.office365.com', port: 587, security: 'starttls', tip: 'Use your full email as the username. SMTP AUTH must be allowed for the mailbox in Microsoft 365 admin.' },
  { name: 'Zoho Mail', host: 'smtp.zoho.in', port: 465, security: 'ssl', tip: 'Use smtp.zoho.com if your Zoho account is not on the India data centre. An app-specific password is recommended.' },
  { name: 'Hostinger', host: 'smtp.hostinger.com', port: 465, security: 'ssl', tip: 'Use the full mailbox address and its password from hPanel → Emails.' },
  { name: 'GoDaddy', host: 'smtpout.secureserver.net', port: 465, security: 'ssl', tip: 'Use the full mailbox address and its password.' },
  { name: 'Brevo', host: 'smtp-relay.brevo.com', port: 587, security: 'starttls', tip: 'Use the SMTP login and SMTP key from Brevo → SMTP & API.' },
  { name: 'SendGrid', host: 'smtp.sendgrid.net', port: 587, security: 'starttls', username: 'apikey', tip: 'The username is literally "apikey"; the password is your SendGrid API key. Verify your sender address in SendGrid first.' },
];

const EMAIL_RX = /^\S+@\S+\.\S+$/;
const HOST_RX = /^[a-z0-9.-]+$/i;

const toForm = (d = {}) => ({
  enabled: !!d.enabled,
  host: d.host || '',
  port: String(d.port ?? 587),
  security: d.security || 'starttls',
  username: d.username || '',
  fromName: d.fromName ?? 'BigBakeBatter',
  fromEmail: d.fromEmail || '',
  replyTo: d.replyTo || '',
  notifyEmail: d.notifyEmail || '',
});

function validate(f) {
  const e = {};
  if (f.host && !HOST_RX.test(f.host.trim())) e.host = 'Enter just the server name, e.g. smtp.gmail.com';
  const port = Number(f.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) e.port = 'Port must be a number from 1 to 65535';
  ['fromEmail', 'replyTo', 'notifyEmail'].forEach((k) => { if (f[k] && !EMAIL_RX.test(f[k].trim())) e[k] = 'Enter a valid email address'; });
  if (f.enabled && !f.host.trim()) e.host = 'Required to send email';
  if (f.enabled && !f.fromEmail.trim()) e.fromEmail = 'Required to send email';
  return e;
}

const payloadOf = (f) => ({
  enabled: f.enabled,
  host: f.host.trim(),
  port: Number(f.port),
  security: f.security,
  username: f.username.trim(),
  fromName: f.fromName.trim(),
  fromEmail: f.fromEmail.trim(),
  replyTo: f.replyTo.trim(),
  notifyEmail: f.notifyEmail.trim(),
});

export default function EmailSettings() {
  const { data, setData, loading, error, reload } = useAsync(adminService.getSmtp);
  return (
    <Page
      title="Email (SMTP)"
      description="Connect a mailbox so the website can send emails. Your password is stored encrypted and is never shown again after saving."
    >
      <Loader loading={loading && !data} error={!data ? error : ''} onRetry={reload} rows={8}>
        {data && <EmailForm key={data.updatedAt || 'new'} saved={data} onSaved={setData} />}
      </Loader>
    </Page>
  );
}

function EmailForm({ saved, onSaved }) {
  const confirm = useConfirm();
  const adminEmail = useAuthStore((s) => s.user?.email) || '';
  const initial = useMemo(() => toForm(saved), [saved]);
  const [form, setForm] = useState(initial);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [testTo, setTestTo] = useState(adminEmail);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null); // { ok, message }
  const [tip, setTip] = useState(() => PRESETS.find((p) => p.host === saved.host)?.tip || '');

  const dirty = JSON.stringify(form) !== JSON.stringify(initial) || password !== '';
  useUnloadGuard(dirty);
  const errors = useMemo(() => validate(form), [form]);
  const err = (k) => (showErrors || form[k] !== initial[k] ? errors[k] : '');

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setTestResult(null); };
  const setVal = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setTestResult(null); };

  const setSecurity = (security) => setForm((f) => {
    // Move the port along with the security mode unless a custom port was typed.
    const port = DEFAULT_PORTS.includes(Number(f.port)) ? String(SECURITY.find((s) => s.value === security).port) : f.port;
    return { ...f, security, port };
  });

  const applyPreset = (p) => {
    setForm((f) => ({ ...f, host: p.host, port: String(p.port), security: p.security, username: p.username ?? f.username }));
    setTip(p.tip);
    setTestResult(null);
  };

  const save = async () => {
    if (Object.keys(errors).length) {
      setShowErrors(true);
      toast.error('Check the highlighted fields', Object.values(errors)[0]);
      return;
    }
    setSaving(true);
    try {
      const res = await adminService.updateSmtp({ ...payloadOf(form), ...(password ? { password } : {}) });
      toast.success('Email settings saved', res.enabled ? 'The website will send emails with these settings.' : 'Email sending is switched off.');
      onSaved(res); // remounts the form with the saved values
    } catch (e) {
      toast.error('Could not save', e.message);
    } finally {
      setSaving(false);
    }
  };

  const removePassword = async () => {
    const ok = await confirm({ title: 'Remove the saved password?', message: 'Emails will fail until you enter a password again (unless your server needs no login).', confirmLabel: 'Remove', danger: true });
    if (!ok) return;
    try {
      onSaved(await adminService.updateSmtp({ clearPassword: true }));
      toast.success('Saved password removed');
    } catch (e) {
      toast.error('Could not remove', e.message);
    }
  };

  const sendTest = async () => {
    if (!EMAIL_RX.test(testTo.trim())) { setTestResult({ ok: false, message: 'Enter the email address to send the test to.' }); return; }
    const missing = !form.host.trim() ? 'the SMTP server' : !form.fromEmail.trim() ? 'the From email' : '';
    if (missing) { setTestResult({ ok: false, message: `Enter ${missing} first.` }); return; }
    if (errors.host || errors.port || errors.fromEmail) { setShowErrors(true); return; }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await adminService.testSmtp(testTo.trim(), { ...payloadOf(form), ...(password ? { password } : {}) });
      setTestResult({ ok: true, message: `${res.message}. Check the inbox (and the spam folder).` });
      toast.success('Test email sent', testTo.trim());
    } catch (e) {
      setTestResult({ ok: false, message: e.message });
    } finally {
      setTesting(false);
    }
  };

  const last = saved.lastTest?.at ? saved.lastTest : null;
  const statusTone = !saved.enabled ? 'gray' : last?.ok === false ? 'red' : 'green';
  const statusText = !saved.enabled ? 'Off' : last?.ok === false ? 'Last test failed' : 'On';

  return (
    <div className="u-stack">
      <div className="u-grid main-side">
        <div className="u-stack">
          <Card>
            <div className="u-row between" style={{ gap: 12, flexWrap: 'wrap' }}>
              <Switch
                checked={form.enabled}
                onChange={(v) => setVal('enabled', v)}
                label="Send emails from the website"
                description="When off, nothing is sent even if the details below are filled in."
              />
              <Status tone={statusTone}>{statusText}</Status>
            </div>
          </Card>

          <Card>
            <FormSection title="Mail server" description="Pick your provider to fill these in, or enter the details your email host gave you.">
              <div className="u-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                {PRESETS.map((p) => (
                  <Button key={p.name} size="sm" variant={form.host === p.host ? 'primary' : undefined} onClick={() => applyPreset(p)}>{p.name}</Button>
                ))}
              </div>
              {tip && <Alert tone="blue" icon="info">{tip}</Alert>}
              <Field label="SMTP server" required={form.enabled} error={err('host')} hint="e.g. smtp.gmail.com — no https:// or port.">
                {(id) => <Input id={id} value={form.host} onChange={set('host')} error={err('host')} placeholder="smtp.yourprovider.com" autoComplete="off" spellCheck={false} />}
              </Field>
              <div className="u-form-grid two">
                <Field label="Security">
                  <Segmented items={SECURITY.map(({ value, label }) => ({ value, label }))} value={form.security} onChange={setSecurity} />
                </Field>
                <Field label="Port" error={err('port')} hint="465 for SSL, 587 for STARTTLS.">
                  {(id) => <Input id={id} type="number" inputMode="numeric" value={form.port} onChange={set('port')} error={err('port')} />}
                </Field>
              </div>
              {form.security === 'none' && (
                <Alert tone="amber" icon="alert">Without encryption your password is sent in plain text. Only use this for a local test server.</Alert>
              )}
            </FormSection>
          </Card>

          <Card>
            <FormSection title="Login" description="The account the website signs in with to send mail.">
              <Field label="Username" hint="Usually your full email address.">
                {(id) => <Input id={id} value={form.username} onChange={set('username')} placeholder="orders@yourdomain.com" autoComplete="off" spellCheck={false} />}
              </Field>
              <Field
                label="Password"
                hint={saved.hasPassword ? 'A password is saved. Leave this empty to keep it, or type a new one to replace it.' : 'For Gmail and Outlook use an app password, not your normal password.'}
              >
                {(id) => <PasswordInput id={id} value={password} onChange={(e) => { setPassword(e.target.value); setTestResult(null); }} placeholder={saved.hasPassword ? '•••••••• (saved)' : 'Password or app password'} autoComplete="new-password" />}
              </Field>
              {saved.hasPassword && (
                <div><Button size="sm" variant="ghost" icon="trash" onClick={removePassword}>Remove saved password</Button></div>
              )}
            </FormSection>
          </Card>

          <Card>
            <FormSection title="Sender" description="How your emails appear in the customer's inbox.">
              <div className="u-form-grid two">
                <Field label="From name">
                  {(id) => <Input id={id} value={form.fromName} onChange={set('fromName')} placeholder="BigBakeBatter" />}
                </Field>
                <Field label="From email" required={form.enabled} error={err('fromEmail')} hint="Usually must be the same as the login, or an alias of it.">
                  {(id) => <Input id={id} type="email" value={form.fromEmail} onChange={set('fromEmail')} error={err('fromEmail')} placeholder="orders@yourdomain.com" />}
                </Field>
              </div>
              <Field label="Reply-to email" error={err('replyTo')} hint="Optional. Where customer replies go, if different from the From email.">
                {(id) => <Input id={id} type="email" value={form.replyTo} onChange={set('replyTo')} error={err('replyTo')} placeholder="hello@yourdomain.com" />}
              </Field>
            </FormSection>
          </Card>

          <Card>
            <FormSection title="Notifications" description="Where alerts for the shop team should be sent.">
              <Field label="Admin notification email" error={err('notifyEmail')} hint="Optional. Used for alerts like new orders and enquiries.">
                {(id) => <Input id={id} type="email" value={form.notifyEmail} onChange={set('notifyEmail')} error={err('notifyEmail')} placeholder={adminEmail || 'you@yourdomain.com'} />}
              </Field>
            </FormSection>
          </Card>
        </div>

        <div className="u-stack">
          <Card title="Send a test email" icon="mail" subtitle="Check the settings work before you rely on them. Uses what's on this page, even if not saved yet.">
            <div className="u-stack tight" style={{ gap: 12 }}>
              <Field label="Send to">
                {(id) => <Input id={id} type="email" value={testTo} onChange={(e) => { setTestTo(e.target.value); setTestResult(null); }} placeholder="you@example.com" />}
              </Field>
              <Button variant="primary" icon="mail" loading={testing} onClick={sendTest} block>Send test email</Button>
              {testResult && (
                <Alert tone={testResult.ok ? 'green' : 'red'} icon={testResult.ok ? 'check' : 'alert'} title={testResult.ok ? 'It works' : 'Test failed'}>
                  {testResult.message}
                </Alert>
              )}
              {last && !testResult && (
                <KeyValue items={[
                  ['Last test', <span key="t">{fmtRelative(last.at)} <span className="u-muted">· {fmtDateTime(last.at)}</span></span>],
                  ['Result', <Status key="r" tone={last.ok ? 'green' : 'red'}>{last.ok ? 'Sent' : 'Failed'}</Status>],
                  last.to && ['Sent to', last.to],
                  !last.ok && last.message && ['Error', <span key="e" className="u-small">{last.message}</span>],
                ]} />
              )}
            </div>
          </Card>

          <Card title="Tips" icon="info">
            <ul className="u-small u-muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>
              <li>Gmail and Outlook block normal passwords for apps — create an <b>app password</b>.</li>
              <li>Port <b>465</b> goes with SSL/TLS, port <b>587</b> with STARTTLS.</li>
              <li>The From email usually has to belong to the account you log in with, or emails get rejected.</li>
              <li>If tests pass but emails land in spam, ask your domain host to add SPF and DKIM records.</li>
            </ul>
          </Card>
        </div>
      </div>

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={save}
        onDiscard={() => { setForm(initial); setPassword(''); setShowErrors(false); setTestResult(null); }}
        saveLabel="Save email settings"
        note={dirty ? 'Changes apply once saved.' : saved.updatedBy ? `Last saved by ${saved.updatedBy}` : undefined}
      />
    </div>
  );
}
