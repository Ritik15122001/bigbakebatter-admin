import { api } from './api.js';

function simpleResource(base) {
  return {
    list: () => api.get(base),
    get: (id) => api.get(`${base}/${id}`),
    create: (payload) => api.post(base, payload),
    update: (id, payload) => api.put(`${base}/${id}`, payload),
    remove: (id) => api.del(`${base}/${id}`),
  };
}

export const categoryService = simpleResource('/categories');
export const flavourService = simpleResource('/flavours');
export const occasionService = simpleResource('/occasions');
export const addonService = simpleResource('/addons');
export const faqService = simpleResource('/faqs');
export const reviewService = {
  ...simpleResource('/reviews'),
  /** Reviews tied to one cake, newest first. */
  listForProduct: (productId) => api.get(`/reviews?product=${encodeURIComponent(productId)}`),
  /**
   * Publish / hide a review. Sends the whole review because the API's update
   * schema fills defaults (e.g. it would unlink the cake) for missing fields.
   */
  setStatus: (r, status) => api.put(`/reviews/${r._id}`, {
    name: r.name, occ: r.occ || '', rating: r.rating, text: r.text, product: r.product || null, status,
  }),
};
export const announcementService = simpleResource('/announcements');
export const addonCategoryService = simpleResource('/addon-categories');
export const couponService = simpleResource('/coupons');
