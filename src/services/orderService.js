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
  createShiprocketShipment: (id, { city, state }) => api.post(`/orders/${id}/fulfillment/shiprocket`, { city, state }),
  retryShiprocketAwb: (id) => api.post(`/orders/${id}/fulfillment/shiprocket/retry-awb`),
};
