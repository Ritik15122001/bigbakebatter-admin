import { useMemo, useState } from 'react';
import {
  Page, Card, Button, Field, Input, Segmented, FormSection, Alert, Status, Loader, KeyValue, toast, useAsync,
} from '../ui';
import { SaveBar, PasswordInput } from '../ui/ext-web';
import { useUnloadGuard } from '../ui/ext-web-utils';
import { adminService } from '../services/adminService';
import { fmtDateTime, fmtRelative } from '../utils/format';

const MODES = [{ value: 'test', label: 'Test (sandbox)' }, { value: 'live', label: 'Live' }];
const EMAIL_RX = /^\S+@\S+\.\S+$/;
const PIN_RX = /^\d{6}$/;

const emptyCreds = () => ({ email: '', pickupLocation: '', pickupPincode: '' });

const toForm = (d = {}) => ({
  mode: d.mode || 'test',
  test: { ...emptyCreds(), ...d.test },
  live: { ...emptyCreds(), ...d.live },
});

function validateCreds(c) {
  const e = {};
  if (c.email && !EMAIL_RX.test(c.email.trim())) e.email = 'Enter a valid email address';
  if (c.pickupPincode && !PIN_RX.test(c.pickupPincode.trim())) e.pickupPincode = 'Enter a 6-digit pincode';
  return e;
}

export default function ShiprocketSettings() {
  const { data, setData, loading, error, reload } = useAsync(adminService.getShiprocket);
  return (
    <Page
      title="Shiprocket"
      description="Connect your Shiprocket account to quote live delivery rates at checkout and create shipments from the Orders page. Keep Test and Live credentials both on file and switch between them any time."
    >
      <Loader loading={loading && !data} error={!data ? error : ''} onRetry={reload} rows={8}>
        {data && <ShiprocketForm key={data.updatedAt || 'new'} saved={data} onSaved={setData} />}
      </Loader>
    </Page>
  );
}

function ShiprocketForm({ saved, onSaved }) {
  const initial = useMemo(() => toForm(saved), [saved]);
  const [form, setForm] = useState(initial);
  const [passwords, setPasswords] = useState({ test: '', live: '' });
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial) || passwords.test !== '' || passwords.live !== '';
  useUnloadGuard(dirty);

  const errors = { test: validateCreds(form.test), live: validateCreds(form.live) };
  const err = (mode, k) => (showErrors || form[mode][k] !== initial[mode][k] ? errors[mode][k] : '');

  const setField = (mode, k) => (e) => {
    setForm((f) => ({ ...f, [mode]: { ...f[mode], [k]: e.target.value } }));
    setTestResult(null);
  };
  const setPassword = (mode) => (e) => {
    setPasswords((p) => ({ ...p, [mode]: e.target.value }));
    setTestResult(null);
  };

  const payloadOf = (mode) => ({
    email: form[mode].email.trim(),
    pickupLocation: form[mode].pickupLocation.trim(),
    pickupPincode: form[mode].pickupPincode.trim(),
    ...(passwords[mode] ? { password: passwords[mode] } : {}),
  });

  const save = async () => {
    const allErrors = { ...errors.test, ...errors.live };
    if (Object.keys(allErrors).length) {
      setShowErrors(true);
      toast.error('Check the highlighted fields', Object.values(allErrors)[0]);
      return;
    }
    setSaving(true);
    try {
      const res = await adminService.updateShiprocket({ mode: form.mode, test: payloadOf('test'), live: payloadOf('live') });
      toast.success('Shiprocket settings saved', `Now using ${res.mode === 'live' ? 'Live' : 'Test'} credentials.`);
      onSaved(res);
    } catch (e) {
      toast.error('Could not save', e.message);
    } finally {
      setSaving(false);
    }
  };

  const removePassword = async (mode) => {
    try {
      const res = await adminService.updateShiprocket({ [mode]: { clearPassword: true } });
      onSaved(res);
      toast.success('Saved password removed');
    } catch (e) {
      toast.error('Could not remove', e.message);
    }
  };

  const testConnection = async () => {
    const activeErrors = errors[form.mode];
    if (Object.keys(activeErrors).length) { setShowErrors(true); return; }
    if (!form[form.mode].email.trim()) { setTestResult({ ok: false, message: 'Enter the Shiprocket email first.' }); return; }
    if (!form[form.mode].pickupPincode.trim()) { setTestResult({ ok: false, message: 'Enter the pickup pincode first.' }); return; }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await adminService.testShiprocket({ mode: form.mode, [form.mode]: payloadOf(form.mode) });
      setTestResult({ ok: true, message: res.message });
      toast.success('Connected to Shiprocket', res.message);
    } catch (e) {
      setTestResult({ ok: false, message: e.message });
    } finally {
      setTesting(false);
    }
  };

  const last = saved.lastTest?.at ? saved.lastTest : null;
  const statusTone = last?.ok === false ? 'red' : last?.ok ? 'green' : 'gray';
  const statusText = last?.ok === false ? 'Last test failed' : last?.ok ? 'Connected' : 'Not tested yet';

  const credsSection = (mode, title) => (
    <Card>
      <FormSection title={title} description={mode === 'test' ? 'Use this while you set everything up — no real shipments or charges.' : 'Used for real customer orders once you switch the mode above.'}>
        <Field label="API email" required={form.mode === mode} error={err(mode, 'email')}>
          {(id) => <Input id={id} type="email" value={form[mode].email} onChange={setField(mode, 'email')} error={err(mode, 'email')} placeholder="you@example.com" autoComplete="off" />}
        </Field>
        <Field label="Password" hint={saved[mode]?.hasPassword ? 'A password is saved. Leave this empty to keep it, or type a new one to replace it.' : 'From Shiprocket → Settings → API, not your dashboard login.'}>
          {(id) => <PasswordInput id={id} value={passwords[mode]} onChange={setPassword(mode)} placeholder={saved[mode]?.hasPassword ? '•••••••• (saved)' : 'Password'} autoComplete="new-password" />}
        </Field>
        {saved[mode]?.hasPassword && (
          <div><Button size="sm" variant="ghost" icon="trash" onClick={() => removePassword(mode)}>Remove saved password</Button></div>
        )}
        <div className="u-form-grid two">
          <Field label="Pickup location" required={form.mode === mode} hint="Nickname from Shiprocket → Settings → Pickup Addresses.">
            {(id) => <Input id={id} value={form[mode].pickupLocation} onChange={setField(mode, 'pickupLocation')} placeholder="Primary" />}
          </Field>
          <Field label="Pickup pincode" required={form.mode === mode} error={err(mode, 'pickupPincode')}>
            {(id) => <Input id={id} inputMode="numeric" maxLength={6} value={form[mode].pickupPincode} onChange={setField(mode, 'pickupPincode')} error={err(mode, 'pickupPincode')} placeholder="110001" />}
          </Field>
        </div>
      </FormSection>
    </Card>
  );

  return (
    <div className="u-stack">
      <div className="u-grid main-side">
        <div className="u-stack">
          <Card>
            <div className="u-row between" style={{ gap: 12, flexWrap: 'wrap' }}>
              <Field label="Mode" hint="Switch any time — both credential sets stay saved.">
                <Segmented items={MODES} value={form.mode} onChange={(v) => { setForm((f) => ({ ...f, mode: v })); setTestResult(null); }} />
              </Field>
              <Status tone={statusTone}>{statusText}</Status>
            </div>
          </Card>

          {credsSection('test', 'Test credentials')}
          {credsSection('live', 'Live credentials')}
        </div>

        <div className="u-stack">
          <Card title="Test connection" icon="truck" subtitle="Checks the active mode's credentials work. Uses what's on this page, even if not saved yet.">
            <div className="u-stack tight" style={{ gap: 12 }}>
              <Button variant="primary" icon="truck" loading={testing} onClick={testConnection} block>Test connection</Button>
              {testResult && (
                <Alert tone={testResult.ok ? 'green' : 'red'} icon={testResult.ok ? 'check' : 'alert'} title={testResult.ok ? 'It works' : 'Test failed'}>
                  {testResult.message}
                </Alert>
              )}
              {last && !testResult && (
                <KeyValue items={[
                  ['Last test', <span key="t">{fmtRelative(last.at)} <span className="u-muted">· {fmtDateTime(last.at)}</span></span>],
                  ['Result', <Status key="r" tone={last.ok ? 'green' : 'red'}>{last.ok ? 'Connected' : 'Failed'}</Status>],
                  !last.ok && last.message && ['Error', <span key="e" className="u-small">{last.message}</span>],
                ]} />
              )}
            </div>
          </Card>

          <Card title="Tips" icon="info">
            <ul className="u-small u-muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>
              <li>Use Shiprocket&apos;s Sandbox settings (Dashboard → Additional Settings → Sandbox) for Test credentials — no real shipments or billing.</li>
              <li>The pickup location must be an exact nickname already registered in your Shiprocket dashboard, not the address itself.</li>
              <li>Checkout delivery rates and new shipments always use whichever mode is selected above.</li>
            </ul>
          </Card>
        </div>
      </div>

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={save}
        onDiscard={() => { setForm(initial); setPasswords({ test: '', live: '' }); setShowErrors(false); setTestResult(null); }}
        saveLabel="Save Shiprocket settings"
        note={dirty ? 'Changes apply once saved.' : saved.updatedBy ? `Last saved by ${saved.updatedBy}` : undefined}
      />
    </div>
  );
}
