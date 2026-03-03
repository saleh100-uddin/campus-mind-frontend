import axios from 'axios';

// In production: REACT_APP_API_URL is set in Vercel environment variables
// In development: falls back to localhost
export const BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';
export const WS_URL   = BASE_URL.replace('https://', 'wss://').replace('http://', 'ws://');

const API = axios.create({ baseURL: `${BASE_URL}/api` });

API.interceptors.request.use(c => {
  const t = localStorage.getItem('token');
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});

API.interceptors.response.use(r => r, e => {
  if (e.response?.status === 401) { localStorage.clear(); window.location.href = '/'; }
  return Promise.reject(e);
});

export const authAPI = {
  login:             d => API.post('/auth/login', d),
  registerStudent:   d => API.post('/auth/register/student', d),
  registerOrganizer: d => API.post('/auth/register/organizer', d),
  getConfig:         () => API.get('/config'),
};

export const studentAPI = {
  getProfile:         () => API.get('/student/profile'),
  updateProfile:      d  => API.put('/student/profile', d),
  getEvents:          () => API.get('/student/events'),
  getNotifications:   () => API.get('/student/notifications'),
  markRead:           id => API.put(`/student/notifications/${id}/read`),
  markAllRead:        () => API.put('/student/notifications/read-all'),
  getRecommendations: () => API.get('/student/recommendations'),
  getWaitlists:       () => API.get('/student/waitlists'),
  leaveWaitlist:      id => API.delete(`/student/waitlist/${id}`),
  getAlerts:          () => API.get('/student/alerts'),
};

export const eventAPI = {
  getAll:           params => API.get('/events', { params }),
  getDetail:        id     => API.get(`/events/${id}`),
  register:         d      => API.post('/events/register', d),
  cancelReg:        id     => API.delete(`/events/register/${id}`),
  checkIn:          d      => API.post('/events/checkin', d),
  addReview:        (id,d) => API.post(`/events/${id}/review`, d),
  getDiscussions:   id     => API.get(`/events/${id}/discussions`),
  postDiscussion:   (id,d) => API.post(`/events/${id}/discussions`, d),
  getAnnouncements: id     => API.get(`/events/${id}/announcements`),
  getQRPassUrl:     (sid, eid) => `${BASE_URL}/api/qr/pass/${sid}/${eid}`,
  verifyQR:         token  => API.get(`/qr/verify/${token}`),
  checkInByQR:      token  => API.post(`/qr/checkin/${token}`),
  setAlert:         id     => API.post(`/events/${id}/alert`),
  removeAlert:      id     => API.delete(`/events/${id}/alert`),
  getAlertStatus:   id     => API.get(`/events/${id}/alert/status`),
};

export const leaderboardAPI = {
  get: (limit = 20) => API.get(`/leaderboard?limit=${limit}`),
};

export const chatAPI = {
  getHistory:          (student_id, since_id) => API.get(`/chat/history/${student_id}?since_id=${since_id || 0}`),
  sendRest:            d  => API.post('/chat/send', d),
  markStudentRead:     id => API.put(`/chat/mark-read/student/${id}`),
  sendPasswordViaRest: student_id => API.post(`/chat/send-password/${student_id}`),
};

export const organizerAPI = {
  getProfile:       () => API.get('/organizer/profile'),
  getEvents:        () => API.get('/organizer/events'),
  createEvent:      d  => API.post('/organizer/events', d),
  getParticipants:  id => API.get(`/organizer/events/${id}/participants`),
  getAnalytics:     id => API.get(`/organizer/events/${id}/analytics`),
  exportCSVUrl:     id => `${BASE_URL}/api/organizer/events/${id}/export-csv`,
  sendAnnouncement: (id, d) => API.post(`/organizer/events/${id}/announce`, d),
};

export const adminAPI = {
  getDashboard:     () => API.get('/admin/dashboard'),
  getStudents:      () => API.get('/admin/students'),
  getOrganizers:    () => API.get('/admin/organizers'),
  getPendingEvents: () => API.get('/admin/events/pending'),
  getApprovedEvents:() => API.get('/admin/events/approved'),
  getAllEvents:      () => API.get('/admin/events/all'),
  approveEvent:     d  => API.post('/admin/events/approve', d),
  toggleUser:       id => API.put(`/admin/users/${id}/toggle`),
};

export default API;
