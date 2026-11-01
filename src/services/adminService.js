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
};
