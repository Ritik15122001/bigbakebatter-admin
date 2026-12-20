import { api } from './api.js';

export const ORDER_STATUSES = ['New', 'Baking', 'Out for delivery', 'Delivered', 'Cancelled'];

export const orderService = {
  list: (status) => api.get(status && status !== 'All' ? `/orders?status=${encodeURIComponent(status)}` : '/orders'),
  /** → { order, transaction } */
  get: (id) => api.get(`/orders/${id}`),
  updateStatus: (id, status) => api.patch(`/orders/${id}/status`, { status }),
  /** Delivery details / internal note: any of { customer, phone, addr, deliver, slot, msg, adminNote }. */
  update: (id, payload) => api.patch(`/orders/${id}`, payload),

  // Fulfillment: Self (in-house) vs Shiprocket (courier).
  setFulfillmentSelf: (id) => api.patch(`/orders/${id}/fulfillment`, { method: 'Self' }),
  /** → { serviceable, weightKg, couriers: [{ courierId, courierName, rate, etaDays, etd }] } cheapest first */
  getShiprocketCouriers: (id, weightKg) =>
    api.get(`/orders/${id}/fulfillment/shiprocket/couriers${weightKg ? `?weightKg=${encodeURIComponent(weightKg)}` : ''}`),
  /** Charges the Shiprocket wallet. courierId omitted = Shiprocket picks automatically. */
  createShiprocketShipment: (id, { city, state, courierId, packageDims }) =>
    api.post(`/orders/${id}/fulfillment/shiprocket`, { city, state, ...(courierId ? { courierId } : {}), ...(packageDims ? { packageDims } : {}) }),
  retryShiprocketAwb: (id, courierId) => api.post(`/orders/${id}/fulfillment/shiprocket/retry-awb`, courierId ? { courierId } : {}),
  schedulePickup: (id) => api.post(`/orders/${id}/fulfillment/shiprocket/pickup`),
  /** The next three → { url, order } */
  getLabel: (id) => api.post(`/orders/${id}/fulfillment/shiprocket/label`),
  getManifest: (id) => api.post(`/orders/${id}/fulfillment/shiprocket/manifest`),
  getInvoice: (id) => api.post(`/orders/${id}/fulfillment/shiprocket/invoice`),
  cancelShiprocket: (id, { reason, alsoCancelOrder }) => api.post(`/orders/${id}/fulfillment/shiprocket/cancel`, { reason, alsoCancelOrder: !!alsoCancelOrder }),
  syncShiprocket: (id) => api.post(`/orders/${id}/fulfillment/shiprocket/sync`),
};
