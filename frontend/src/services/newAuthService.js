import { apiClient } from './apiClient'

export const newAuthService = {
  register: (data) => apiClient.post('/api/auth/register', data),
  login: (data) => apiClient.post('/api/auth/login', data),
  verifyEmail: (token) => apiClient.post('/api/auth/verify-email', { token }),
  resendVerification: (email) => apiClient.post('/api/auth/resend-verification', { email }),
  logout: () => apiClient.post('/api/auth/logout'),
  me: () => apiClient.get('/api/auth/me'),
  updateProfile: (data) => apiClient.patch('/api/auth/me', data),
  changePassword: (data) => apiClient.post('/api/auth/change-password', data),
  refresh: () => apiClient.post('/api/auth/refresh'),
}
