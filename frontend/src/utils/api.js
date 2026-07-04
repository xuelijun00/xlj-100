import axios from 'axios'

const instance = axios.create({
  baseURL: '/api',
  timeout: 10000
})

instance.interceptors.request.use(config => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

instance.interceptors.response.use(response => {
  return response.data
}, error => {
  if (error.response?.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    window.location.href = '/'
  }
  return Promise.reject(error)
})

export const login = (data) => instance.post('/auth/login', data)
export const getMe = () => instance.get('/auth/me')

export const getFollowupList = (params) => instance.get('/followup/list', { params })
export const getFollowupDetail = (id) => instance.get(`/followup/${id}`)
export const reviewFollowup = (id, data) => instance.put(`/followup/${id}/review`, data)
export const transferFollowup = (id, data) => instance.put(`/followup/${id}/transfer`, data)
export const completeFollowup = (id, data) => instance.put(`/followup/${id}/complete`, data)
export const getDoctors = () => instance.get('/followup/doctors')

export const submitFeedback = (data) => instance.post('/feedback/submit', data)
export const getFeedbackHistory = (patientId) => instance.get(`/feedback/history/${patientId}`)
export const getPatients = () => instance.get('/feedback/patients')
