import { api } from './api.js';

/** Admin-only management endpoints: team accounts, newsletter subscribers, blog comments, email (SMTP). */
export const adminService = {
  // Team
  listAdmins: () => api.get('/admin/admins'),
  createAdmin: ({ name, email, password }) => api.post('/admin/admins', { name, email, password }),
  removeAdmin: (id) => api.del(`/admin/admins/${id}`),

  // Newsletter
  listSubscribers: () => api.get('/admin/subscribers'),
  removeSubscriber: (id) => api.del(`/admin/subscribers/${id}`),

  // Blog comments
  listComments: () => api.get('/admin/comments'),
  setCommentHidden: (id, hidden) => api.patch(`/admin/comments/${id}`, { hidden: !!hidden }),
  removeComment: (id) => api.del(`/admin/comments/${id}`),

  // Email (SMTP). The password is never returned — `hasPassword` says whether one is saved.
  getSmtp: () => api.get('/admin/smtp'),
  /** Send `password` only to change it; `clearPassword: true` removes the saved one. */
  updateSmtp: (payload) => api.put('/admin/smtp', payload),
  /** Sends a test email to `to` using `settings` merged over the saved ones (works before saving). */
  testSmtp: (to, settings) => api.post('/admin/smtp/test', { ...settings, to }),

  // Shiprocket (courier). Test and Live credentials are both stored; `mode` picks which is active.
  // Passwords are never returned — each mode's `hasPassword` says whether one is saved.
  getShiprocket: () => api.get('/admin/shiprocket'),
  /** Send `test`/`live` sub-objects with `password` only to change them; `clearPassword: true` removes one. */
  updateShiprocket: (payload) => api.put('/admin/shiprocket', payload),
  /** Tests the connection using `payload` merged over the saved settings for the active (or overridden) mode. */
  testShiprocket: (payload) => api.post('/admin/shiprocket/test', payload),
};
