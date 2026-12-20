import { useState } from 'react';
import {
  Page, Card, Button, Field, Input, Loader, Alert, Cell, Status, Drawer, useAsync, useConfirm, toast,
} from '../ui';
import { PasswordInput, StrengthMeter } from '../ui/ext-web';
import { adminService } from '../services/adminService';
import { useAuthStore } from '../store/authStore';
import { fmtDate } from '../utils/format';

const EMAIL_RX = /^\S+@\S+\.\S+$/;
const MIN = 8;

export default function Team() {
  const me = useAuthStore((s) => s.user);
  const confirm = useConfirm();
  const { data, setData, loading, error, reload } = useAsync(adminService.listAdmins);
  const [adding, setAdding] = useState(false);

  const remove = async (admin) => {
    const ok = await confirm({
      title: `Remove ${admin.name}?`,
      message: `${admin.email} will no longer be able to sign in to the admin panel. Their account is deleted.`,
      confirmLabel: 'Remove', danger: true,
    });
    if (!ok) return;
    try {
      await adminService.removeAdmin(admin._id);
      setData((list) => list.filter((a) => a._id !== admin._id));
      toast.success('Admin removed', admin.email);
    } catch (e) {
      toast.error('Could not remove', e.message);
    }
  };

  return (
    <Page
      title="Team & account"
      description="Who can sign in to this admin panel, and your own password."
      actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add admin</Button>}
    >
      <div className="u-grid main-side">
        <Card title="Team" subtitle="Everyone here has full access.">
          <Loader loading={loading && !data} error={!data ? error : ''} onRetry={reload} rows={3}>
            <div className="u-list">
              {(data || []).map((a) => (
                <div className="u-list-item" key={a._id}>
                  <Cell avatar={a.name} title={a.name} sub={`${a.email} · added ${fmtDate(a.createdAt)}`} />
                  <span className="u-spacer" />
                  {a._id === me?._id
                    ? <Status size="sm" tone="green">You</Status>
                    : <Button size="sm" variant="ghost" icon="trash" onClick={() => remove(a)}>Remove</Button>}
                </div>
              ))}
            </div>
          </Loader>
        </Card>
        <PasswordCard />
      </div>

      {adding && (
        <AddAdmin
          onClose={() => setAdding(false)}
          onAdded={(admin) => { setData((list) => [...(list || []), admin]); setAdding(false); }}
        />
      )}
    </Page>
  );
}

function AddAdmin({ onClose, onAdded }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const errors = {
    name: form.name.trim().length < 2 ? 'Enter their name' : '',
    email: !EMAIL_RX.test(form.email.trim()) ? 'Enter a valid email' : '',
    password: form.password.length < MIN ? `At least ${MIN} characters` : '',
  };
  const err = (k) => (tried ? errors[k] : '');

  const save = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    setSaving(true);
    try {
      const admin = await adminService.createAdmin({ ...form, name: form.name.trim(), email: form.email.trim() });
      toast.success('Admin added', admin.email);
      onAdded(admin);
    } catch (e) {
      toast.error('Could not add admin', e.message);
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Add admin"
      description="They can sign in straight away with this email and password."
      footer={
        <>
          <span className="u-spacer" />
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" icon="check" onClick={save} loading={saving}>Add admin</Button>
        </>
      }
    >
      <div className="u-stack">
        <Field label="Name" required error={err('name')}>
          {(id) => <Input id={id} value={form.name} onChange={set('name')} error={err('name')} autoComplete="off" />}
        </Field>
        <Field label="Email" required error={err('email')}>
          {(id) => <Input id={id} type="email" value={form.email} onChange={set('email')} error={err('email')} autoComplete="off" />}
        </Field>
        <Field label="Temporary password" required error={err('password')} hint="Ask them to change it after signing in.">
          {(id) => <PasswordInput id={id} value={form.password} onChange={set('password')} error={err('password')} autoComplete="new-password" />}
        </Field>
        <StrengthMeter password={form.password} />
        <Alert tone="amber" icon="alert">Admins can see customer details and change prices. Only add people you trust.</Alert>
      </div>
    </Drawer>
  );
}

function PasswordCard() {
  const changePassword = useAuthStore((s) => s.changePassword);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [saving, setSaving] = useState(false);
  const short = next !== '' && next.length < MIN;

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await changePassword(current, next);
      setCurrent('');
      setNext('');
      toast.success('Password changed', 'Other devices have been signed out.');
    } catch (err) {
      toast.error('Could not change password', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <form onSubmit={submit}>
        <div className="u-stack team-pw">
          <h3 className="team-pw-title">Your password</h3>
          <Field label="Current password">
            {(id) => <PasswordInput id={id} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />}
          </Field>
          <Field label="New password" error={short ? `At least ${MIN} characters` : ''}>
            {(id) => <PasswordInput id={id} value={next} onChange={(e) => setNext(e.target.value)} error={short} autoComplete="new-password" />}
          </Field>
          <StrengthMeter password={next} />
          <div><Button type="submit" variant="primary" loading={saving} disabled={!current || next.length < MIN}>Change password</Button></div>
        </div>
      </form>
    </Card>
  );
}
