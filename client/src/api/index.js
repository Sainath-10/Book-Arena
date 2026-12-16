import { api, toQuery } from './client.js';

export const authApi = {
  register: (body) => api('/auth/register', { method: 'POST', body, skipAuthRefresh: true }),
  login: (body) => api('/auth/login', { method: 'POST', body, skipAuthRefresh: true }),
  logout: () => api('/auth/logout', { method: 'POST', skipAuthRefresh: true }),
  logoutAll: (body) => api('/auth/logout-all', { method: 'POST', body, skipAuthRefresh: true }),
  refresh: () => api('/auth/refresh', { method: 'POST', body: undefined, skipAuthRefresh: true }),
  // `me` deliberately allows the shared 401 handler to refresh first: an access
  // cookie that expired while the tab was closed must not log the user out.
  me: () => api('/auth/me'),
  updateMe: (body) => api('/users/me', { method: 'PATCH', body }),
};

export const facilityApi = {
  list: (params, options = {}) => api(`/facilities${toQuery(params)}`, options),
  getBySlug: (slug, params = {}) => api(`/facilities/${slug}${toQuery(params)}`),
  availability: (facilityId, date) =>
    api(`/facilities/${facilityId}/availability${toQuery({ date })}`),
  reviews: (facilityId, params = {}) =>
    api(`/facilities/${facilityId}/reviews${toQuery(params)}`),
};

export const bookingApi = {
  create: (body) => api('/bookings', { method: 'POST', body }),
  listMine: (params = {}) => api(`/bookings${toQuery(params)}`),
  get: (id) => api(`/bookings/${id}`),
  cancel: (id, body = {}) => api(`/bookings/${id}/cancel`, { method: 'POST', body }),
  confirm: (id) => api(`/bookings/${id}/confirm`, { method: 'POST' }),
};

export const reviewApi = {
  create: (body) => api('/reviews', { method: 'POST', body }),
};

export const hostApi = {
  dashboard: () => api('/host/dashboard'),
  listFacilities: () => api('/host/facilities'),
  createFacility: (body) => api('/host/facilities', { method: 'POST', body }),
  getFacility: (id) => api(`/host/facilities/${id}`),
  updateFacility: (id, body) => api(`/host/facilities/${id}`, { method: 'PATCH', body }),
  deleteFacility: (id) => api(`/host/facilities/${id}`, { method: 'DELETE' }),
  submitFacility: (id) => api(`/host/facilities/${id}/submit`, { method: 'POST' }),
  listCourts: (facilityId) => api(`/host/facilities/${facilityId}/courts`),
  createCourt: (facilityId, body) =>
    api(`/host/facilities/${facilityId}/courts`, { method: 'POST', body }),
  updateCourt: (facilityId, courtId, body) =>
    api(`/host/facilities/${facilityId}/courts/${courtId}`, { method: 'PATCH', body }),
  deleteCourt: (facilityId, courtId) =>
    api(`/host/facilities/${facilityId}/courts/${courtId}`, { method: 'DELETE' }),
  listBookings: (params = {}) => api(`/host/bookings${toQuery(params)}`),
};

export const adminApi = {
  dashboard: () => api('/admin/dashboard'),
  listUsers: (params = {}) => api(`/admin/users${toQuery(params)}`),
  setUserStatus: (id, isActive) =>
    api(`/admin/users/${id}/status`, { method: 'PATCH', body: { isActive } }),
  listFacilities: (params = {}) => api(`/admin/facilities${toQuery(params)}`),
  getFacility: (id) => api(`/admin/facilities/${id}`),
  approveFacility: (id) => api(`/admin/facilities/${id}/approve`, { method: 'POST' }),
  rejectFacility: (id, reason) =>
    api(`/admin/facilities/${id}/reject`, { method: 'POST', body: { reason } }),
  suspendFacility: (id, reason) =>
    api(`/admin/facilities/${id}/suspend`, { method: 'POST', body: { reason } }),
  listBookings: (params = {}) => api(`/admin/bookings${toQuery(params)}`),
  getBooking: (id) => api(`/admin/bookings/${id}`),
};

export const uploadApi = {
  image: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return api('/uploads/image', { method: 'POST', body: formData, isForm: true });
  },
};
