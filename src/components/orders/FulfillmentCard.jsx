import { useEffect, useState } from 'react';
import {
  Card, Button, Status, KeyValue, Timeline, Alert, Drawer, Dialog, Field, Input, Textarea, Checkbox, Segmented, useConfirm, toast,
} from '../../ui';
import { CopyValue } from '../../ui/ext-sales';
import { PROBLEM, WITH_COURIER, stageOf } from './shipStage';
import { orderService } from '../../services/orderService';
import { money, fmtDateTime } from '../../utils/format';

const MODES = [{ value: 'Self', label: 'Self delivery' }, { value: 'Shiprocket', label: 'Shiprocket' }];

const toneOf = (s) => (s === 'Delivered' ? 'green' : PROBLEM.includes(s) ? 'red' : s === 'Cancelled' ? 'gray' : WITH_COURIER.includes(s) ? 'violet' : 'amber');

const ago = (v) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} d ago`;
};

const ACTION_LABEL = {
  created: 'Shipment created', awb: 'AWB assigned', 'awb-failed': 'AWB assignment failed', pickup: 'Pickup scheduled', label: 'Label generated',
  manifest: 'Manifest generated', invoice: 'Invoice generated', cancel: 'Shipment cancelled', status: 'Courier update', self: 'Switched to self delivery',
};

/** Opens a document in a new tab without tripping popup blockers (the tab is opened before the request is made). */
async function openDocument(request, label) {
  const tab = window.open('', '_blank');
  try {
    const res = await request();
    if (tab) tab.location.href = res.url; else window.open(res.url, '_blank');
    return res.order;
  } catch (err) {
    tab?.close();
    toast.error(`Could not get the ${label}`, err.message);
    return null;
  }
}

export default function FulfillmentCard({ order, onSaved }) {
  const f = order.fulfillment || {};
  const stage = stageOf(f);
  const [busy, setBusy] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const confirm = useConfirm();

  const run = async (key, work, okTitle) => {
    setBusy(key);
    try {
      const updated = await work();
      if (updated) { onSaved(updated); if (okTitle) toast.success(okTitle, order.code); }
    } catch (err) {
      toast.error('That did not work', err.message);
    } finally {
      setBusy('');
    }
  };

  const method = f.method || 'Self';
  const changeMode = async (next) => {
    if (next === method) return;
    if (next === 'Shiprocket') { setDrawerOpen(true); return; }
    if (stage !== 'none' && stage !== 'cancelled') {
      toast.error('Cancel the shipment first', 'A live Shiprocket shipment exists. Use "Cancel shipment" below, then switch to self delivery.');
      return;
    }
    run('mode', () => orderService.setFulfillmentSelf(order._id), 'Set to self-delivery');
  };

  const pickup = async () => {
    const ok = await confirm({
      title: 'Schedule the courier pickup?',
      message: `${f.courierName || 'The courier'} will be asked to collect ${order.code} from your pickup address. Make sure the cake is packed and ready.`,
      confirmLabel: 'Schedule pickup',
    });
    if (ok) run('pickup', () => orderService.schedulePickup(order._id), 'Pickup scheduled');
  };

  const doc = (key, request, label) => async () => {
    setBusy(key);
    const updated = await openDocument(() => request(order._id), label);
    setBusy('');
    if (updated) onSaved(updated);
  };

  const refresh = () => run('sync', () => orderService.syncShiprocket(order._id), 'Tracking refreshed');
  const retry = () => run('retry', () => orderService.retryShiprocketAwb(order._id), 'AWB assigned');

  const scans = (f.scans || []).map((s, i) => ({
    title: s.activity, meta: `${fmtDateTime(s.at)}${s.location ? ` · ${s.location}` : ''}`, tone: i === 0 ? toneOf(f.currentStatus) : 'gray', icon: i === 0 ? 'truck' : 'check',
  }));
  const lastScan = f.scans?.[0];

  return (
    <Card title="Fulfillment" icon="truck">
      <div className="u-stack tight">
        <Field label="Who delivers this order?">
          <Segmented items={MODES} value={method} onChange={busy ? () => {} : changeMode} />
        </Field>

        {stage === 'none' && method === 'Self' && <span className="u-small u-muted">Delivered in-house — no courier involved.</span>}

        {stage === 'noawb' && (
          <div className="u-stack tight">
            <Alert tone="red" icon="alert" title="AWB assignment failed">
              {f.lastError || 'Shiprocket order created, but no courier was assigned yet.'}
            </Alert>
            <div className="ff-actions">
              <Button variant="primary" icon="truck" loading={busy === 'retry'} disabled={!!busy} onClick={retry}>Retry AWB assignment</Button>
              <Button variant="danger" icon="ban" disabled={!!busy} onClick={() => setCancelOpen(true)}>Cancel Shiprocket order</Button>
            </div>
          </div>
        )}

        {['ready', 'transit', 'problem'].includes(stage) && (
          <>
            <KeyValue
              items={[
                ['Courier', f.courierName || '—'],
                ['AWB', <CopyValue key="awb" value={f.awbCode} label="AWB copied" />],
                ['Status', <Status key="st" tone={toneOf(f.currentStatus)}>{f.currentStatus || 'AWB assigned'}</Status>],
                ...(f.freightCharge ? [['Freight', money(f.freightCharge)]] : []),
                ...(f.etd ? [['Expected delivery', f.etd]] : []),
                ...(f.pickupScheduledAt ? [['Pickup', fmtDateTime(f.pickupScheduledAt)]] : []),
                ['Assigned', f.assignedAt ? fmtDateTime(f.assignedAt) : '—'],
              ]}
            />
            {f.lastError && stage !== 'problem' && <Alert tone="red" icon="alert">{f.lastError}</Alert>}
            {stage === 'problem' && (
              <Alert tone="red" icon="alert" title={`Shipment problem: ${f.currentStatus}`}>
                {lastScan ? `Last scan: ${lastScan.activity}${lastScan.location ? ` · ${lastScan.location}` : ''}. ` : ''}
                Raise a ticket from the Shiprocket dashboard (Support → Raise a ticket) and quote AWB {f.awbCode}.
              </Alert>
            )}

            <div className="ff-actions">
              {f.trackingUrl && (
                <Button as="a" href={f.trackingUrl} target="_blank" rel="noopener noreferrer" iconRight="external">Track</Button>
              )}
              {stage === 'ready' && !f.pickupScheduledAt && (
                <Button variant="primary" icon="truck" loading={busy === 'pickup'} disabled={!!busy} onClick={pickup}>Schedule pickup</Button>
              )}
              {stage !== 'problem' && (
                <>
                  <Button icon="download" loading={busy === 'label'} disabled={!!busy} onClick={doc('label', orderService.getLabel, 'label')}>Label</Button>
                  <Button icon="file" loading={busy === 'invoice'} disabled={!!busy} onClick={doc('invoice', orderService.getInvoice, 'invoice')}>Invoice</Button>
                  <Button icon="file" loading={busy === 'manifest'} disabled={!!busy} onClick={doc('manifest', orderService.getManifest, 'manifest')}>Manifest</Button>
                </>
              )}
              <Button icon="refresh" loading={busy === 'sync'} disabled={!!busy} onClick={refresh}>Refresh tracking</Button>
              {stage === 'ready' && (
                <Button variant="danger" icon="ban" disabled={!!busy} onClick={() => setCancelOpen(true)}>Cancel shipment</Button>
              )}
            </div>
            <span className="u-small u-faint">{f.lastSyncedAt ? `Last updated ${ago(f.lastSyncedAt)}` : 'Not synced yet — tracking updates arrive automatically once the courier scans the parcel.'}</span>

            {scans.length > 0 && <Timeline items={scans.slice(0, 8)} />}
          </>
        )}

        {stage === 'cancelled' && (
          <div className="u-stack tight">
            <Alert tone="gray" icon="ban" title="Shipment cancelled">
              {f.cancelledAt ? fmtDateTime(f.cancelledAt) : ''}{f.cancelledBy ? ` · by ${f.cancelledBy}` : ''}
              {f.cancelReason ? ` — “${f.cancelReason}”` : ''}
              {f.awbCode && <> · Old AWB <s>{f.awbCode}</s></>}
            </Alert>
            <div className="ff-actions">
              <Button variant="primary" icon="truck" disabled={!!busy} onClick={() => setDrawerOpen(true)}>Ship again with Shiprocket</Button>
              <Button icon="user" loading={busy === 'mode'} disabled={!!busy} onClick={() => changeMode('Self')}>Switch to self delivery</Button>
            </div>
          </div>
        )}

        {method === 'Shiprocket' && f.history?.length > 0 && (
          <details className="ff-history">
            <summary>Shipment activity ({f.history.length})</summary>
            <ul>
              {f.history.map((h, i) => (
                <li key={i}>
                  <b>{ACTION_LABEL[h.action] || h.action}</b>
                  {h.note && <span> — {h.note}</span>}
                  <span className="u-faint"> · {fmtDateTime(h.at)}{h.by ? ` · ${h.by}` : ''}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {drawerOpen && (
        <ShiprocketDrawer order={order} onClose={() => setDrawerOpen(false)} onSaved={(o) => { onSaved(o); setDrawerOpen(false); }} />
      )}
      {cancelOpen && <CancelDialog
        open
        fulfillment={f}
        onClose={() => setCancelOpen(false)}
        onDone={(o) => { setCancelOpen(false); onSaved(o); toast.success('Shipment cancelled', order.code); }}
        orderId={order._id}
      />}
    </Card>
  );
}

function CancelDialog({ open, fulfillment: f, orderId, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [alsoOrder, setAlsoOrder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (reason.trim().length < 3) { setError('Give a short reason (at least 3 characters).'); return; }
    setSaving(true);
    try {
      onDone(await orderService.cancelShiprocket(orderId, { reason: reason.trim(), alsoCancelOrder: alsoOrder }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={saving ? () => {} : onClose}
      tone="red"
      icon="alert"
      title="Cancel this shipment?"
      width={460}
      actions={
        <>
          <Button onClick={onClose} disabled={saving}>Keep shipment</Button>
          <Button variant="danger" loading={saving} onClick={submit}>Cancel shipment</Button>
        </>
      }
    >
      <div className="u-stack tight" style={{ textAlign: 'left' }}>
        <span>
          {f.awbCode
            ? `This cancels AWB ${f.awbCode} with ${f.courierName || 'the courier'}. The freight charge is usually refunded to your Shiprocket wallet. This can't be undone; you'd need to create a new shipment to ship again.`
            : "This cancels the Shiprocket order. This can't be undone; you'd need to create a new shipment to ship again."}
        </span>
        <Field label="Reason" required error={error}>
          {(id) => <Textarea id={id} rows={2} maxLength={200} value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} error={error} />}
        </Field>
        {f.awbCode && <Checkbox checked={alsoOrder} onChange={setAlsoOrder} label="Also cancel the Shiprocket order" />}
      </div>
    </Dialog>
  );
}

const DIM_DEFAULTS = { length: '10', breadth: '10', height: '10' };

function ShiprocketDrawer({ order, onClose, onSaved }) {
  const confirm = useConfirm();
  const [form, setForm] = useState({ city: '', state: '' });
  const [dims, setDims] = useState({ ...DIM_DEFAULTS, weightKg: String(order.shippingWeightKg || 1) });
  const [courierId, setCourierId] = useState('auto');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const weight = Number(dims.weightKg) > 0 ? Number(dims.weightKg) : order.shippingWeightKg || 1;
  // `quote.weight` records what the list was fetched for; a mismatch means a (re)quote is in flight.
  const [quote, setQuote] = useState({ weight: null, error: '', list: [] });
  const couriers = { loading: !!order.pincode && quote.weight !== weight, error: quote.error, list: quote.list };

  // Re-quote whenever the weight changes (debounced) — rates depend on it.
  useEffect(() => {
    if (!order.pincode) return undefined;
    let live = true;
    const t = setTimeout(() => {
      orderService.getShiprocketCouriers(order._id, weight)
        .then((r) => {
          if (!live) return;
          setQuote({ weight, error: '', list: r.couriers || [] });
          setCourierId((cur) => (cur !== 'auto' && r.couriers?.some((c) => String(c.courierId) === cur) ? cur : r.couriers?.[0] ? String(r.couriers[0].courierId) : 'auto'));
        })
        .catch((err) => { if (live) setQuote({ weight, error: err.message, list: [] }); });
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [order._id, order.pincode, weight]);

  const set = (k) => (e) => setForm((v) => ({ ...v, [k]: e.target.value }));
  const setDim = (k) => (e) => setDims((v) => ({ ...v, [k]: e.target.value }));

  const save = async () => {
    const e = {};
    if (!form.city.trim()) e.city = 'Enter the city';
    if (!form.state.trim()) e.state = 'Enter the state';
    if (!order.pincode) e.pincode = 'This order has no delivery pincode on file — it was likely placed before Shiprocket was set up.';
    ['length', 'breadth', 'height', 'weightKg'].forEach((k) => { if (!(Number(dims[k]) > 0)) e.dims = 'Enter the package size and weight as numbers above zero.'; });
    setErrors(e);
    if (Object.keys(e).length) return;

    const picked = couriers.list.find((c) => String(c.courierId) === courierId);
    const ok = await confirm({
      title: 'Create the shipment?',
      message: `This books ${picked ? `${picked.courierName} (${money(picked.rate)})` : 'a courier chosen by Shiprocket'} and charges your Shiprocket wallet straight away.`,
      confirmLabel: 'Create shipment',
    });
    if (!ok) return;

    setSaving(true);
    try {
      const updated = await orderService.createShiprocketShipment(order._id, {
        ...form,
        courierId: courierId === 'auto' ? undefined : Number(courierId),
        packageDims: { length: Number(dims.length), breadth: Number(dims.breadth), height: Number(dims.height), weightKg: Number(dims.weightKg) },
      });
      toast.success(updated.fulfillment?.awbCode ? 'Shiprocket shipment created' : 'Order created — AWB needs a retry', order.code);
      onSaved(updated);
    } catch (err) {
      toast.error('Could not create the shipment', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Ship via Shiprocket"
      description={`Order ${order.code}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={save}>Create Shiprocket shipment</Button>
        </>
      }
    >
      <div className="u-stack">
        <Alert tone="amber" icon="alert">Creating the shipment charges your Shiprocket wallet.</Alert>
        <KeyValue items={[['Pincode', order.pincode || <span key="p" className="u-small u-faint">Not set on this order</span>]]} />
        <div className="u-form-grid two">
          <Field label="City" required error={errors.city}>
            {(fid) => <Input id={fid} value={form.city} onChange={set('city')} error={errors.city} />}
          </Field>
          <Field label="State" required error={errors.state}>
            {(fid) => <Input id={fid} value={form.state} onChange={set('state')} error={errors.state} />}
          </Field>
        </div>

        <Field label="Package size & weight" hint="Defaults to a 10 × 10 × 10 cm box. Adjust to the real box — couriers bill on the larger of actual and volumetric weight." error={errors.dims}>
          <div className="ff-dims">
            <Input suffix="cm" aria-label="Length" value={dims.length} onChange={setDim('length')} inputMode="decimal" />
            <Input suffix="cm" aria-label="Breadth" value={dims.breadth} onChange={setDim('breadth')} inputMode="decimal" />
            <Input suffix="cm" aria-label="Height" value={dims.height} onChange={setDim('height')} inputMode="decimal" />
            <Input suffix="kg" aria-label="Weight" value={dims.weightKg} onChange={setDim('weightKg')} inputMode="decimal" />
          </div>
        </Field>

        <Field label="Courier">
          <div className="ff-couriers" role="radiogroup" aria-label="Courier">
            {couriers.loading && <span className="u-small u-faint">Getting live rates…</span>}
            {couriers.list.map((c, i) => (
              <label key={c.courierId} className={`ff-courier ${courierId === String(c.courierId) ? 'on' : ''}`}>
                <input type="radio" name="courier" checked={courierId === String(c.courierId)} onChange={() => setCourierId(String(c.courierId))} />
                <span className="ff-courier-name">{c.courierName}{i === 0 && <em>Cheapest</em>}</span>
                <span className="ff-courier-eta">{c.etd || (c.etaDays ? `${c.etaDays} days` : '')}</span>
                <b>{money(c.rate)}</b>
              </label>
            ))}
            <label className={`ff-courier ${courierId === 'auto' ? 'on' : ''}`}>
              <input type="radio" name="courier" checked={courierId === 'auto'} onChange={() => setCourierId('auto')} />
              <span className="ff-courier-name">Auto (let Shiprocket choose)</span>
              <span className="ff-courier-eta" />
              <span />
            </label>
          </div>
          {!couriers.loading && couriers.error && <span className="u-small u-faint">Couldn't get live rates ({couriers.error}). You can still use Auto.</span>}
          {!couriers.loading && !couriers.error && couriers.list.length === 0 && order.pincode && (
            <span className="u-small u-faint">No courier quotes for this pincode right now — you can still use Auto.</span>
          )}
        </Field>
        {errors.pincode && <Alert tone="red" icon="alert">{errors.pincode}</Alert>}
      </div>
    </Drawer>
  );
}
