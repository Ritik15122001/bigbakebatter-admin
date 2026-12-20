// Courier-reported states. Once the courier has the parcel it can no longer be cancelled from the admin.
export const PROBLEM = ['RTO initiated', 'RTO delivered', 'Lost', 'Damaged', 'Undelivered', 'Pickup issue'];
export const WITH_COURIER = ['Picked up', 'In transit', 'Out for delivery', 'Delivered'];

/** none | noawb | ready | transit | problem | cancelled — what the order's Shiprocket shipment is doing. */
export const stageOf = (f) => {
  if (!f || f.method !== 'Shiprocket' || !f.shiprocketShipmentId) return 'none';
  if (f.currentStatus === 'Cancelled') return 'cancelled';
  if (PROBLEM.includes(f.currentStatus)) return 'problem';
  if (WITH_COURIER.includes(f.currentStatus)) return 'transit';
  return f.awbCode ? 'ready' : 'noawb';
};
