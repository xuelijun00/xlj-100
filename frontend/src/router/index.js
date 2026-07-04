import { createRouter, createWebHistory } from 'vue-router'
import Login from '../views/Login.vue'
import NurseDashboard from '../views/NurseDashboard.vue'
import DoctorDashboard from '../views/DoctorDashboard.vue'
import PatientFeedback from '../views/PatientFeedback.vue'

const routes = [
  { path: '/', name: 'Login', component: Login },
  { path: '/nurse', name: 'NurseDashboard', component: NurseDashboard },
  { path: '/doctor', name: 'DoctorDashboard', component: DoctorDashboard },
  { path: '/patient', name: 'PatientFeedback', component: PatientFeedback }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router
