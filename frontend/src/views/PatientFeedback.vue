<template>
  <div class="feedback-container">
    <header>
      <h1>居家慢病随访 - 患者端</h1>
      <div class="user-info">
        <span>欢迎, {{ user.name }}</span>
        <el-button type="text" @click="logout">退出登录</el-button>
      </div>
    </header>
    
    <div class="feedback-form">
      <h2>今日健康反馈</h2>
      <el-form ref="form" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="选择患者" prop="patient_id">
          <el-select v-model="form.patient_id" placeholder="请选择患者">
            <el-option v-for="patient in patients" :key="patient.id" :label="patient.name" :value="patient.id" />
          </el-select>
        </el-form-item>
        
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="收缩压(mmHg)" prop="blood_pressure_systolic">
              <el-input v-model.number="form.blood_pressure_systolic" type="number" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="舒张压(mmHg)" prop="blood_pressure_diastolic">
              <el-input v-model.number="form.blood_pressure_diastolic" type="number" />
            </el-form-item>
          </el-col>
        </el-row>
        
        <el-form-item label="血糖(mmol/L)" prop="blood_sugar">
          <el-input v-model.number="form.blood_sugar" type="number" />
        </el-form-item>
        
        <el-form-item label="今日症状">
          <el-input v-model="form.symptoms" type="textarea" :rows="3" placeholder="如：头晕、乏力、胸闷等" />
        </el-form-item>
        
        <el-form-item label="用药反馈">
          <el-input v-model="form.medication" type="textarea" :rows="2" placeholder="如：按时服药、偶尔忘记、未服药等" />
        </el-form-item>
        
        <el-form-item>
          <el-button type="primary" @click="handleSubmit" :loading="loading">提交反馈</el-button>
        </el-form-item>
      </el-form>
    </div>
    
    <div class="history-section">
      <h2>反馈历史</h2>
      <el-table :data="history" border>
        <el-table-column prop="created_at" label="提交时间" />
        <el-table-column label="血压" width="140">
          <template #default="scope">
            {{ scope.row.blood_pressure_systolic }}/{{ scope.row.blood_pressure_diastolic }}
          </template>
        </el-table-column>
        <el-table-column prop="blood_sugar" label="血糖" />
        <el-table-column prop="symptoms" label="症状" />
        <el-table-column prop="medication" label="用药" />
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { submitFeedback, getFeedbackHistory, getPatients } from '../utils/api'

const router = useRouter()
const user = ref(JSON.parse(localStorage.getItem('user') || '{}'))

const patients = ref([])
const history = ref([])
const loading = ref(false)

const form = reactive({
  patient_id: '',
  blood_pressure_systolic: '',
  blood_pressure_diastolic: '',
  blood_sugar: '',
  symptoms: '',
  medication: ''
})

const rules = {
  patient_id: [{ required: true, message: '请选择患者', trigger: 'change' }],
  blood_pressure_systolic: [{ required: true, message: '请输入收缩压', trigger: 'blur' }],
  blood_pressure_diastolic: [{ required: true, message: '请输入舒张压', trigger: 'blur' }],
  blood_sugar: [{ required: true, message: '请输入血糖', trigger: 'blur' }]
}

const loadPatients = async () => {
  try {
    patients.value = await getPatients()
    if (patients.value.length > 0) {
      form.patient_id = patients.value[0].id
      loadHistory(patients.value[0].id)
    }
  } catch (err) {
    ElMessage.error('加载患者列表失败')
  }
}

const loadHistory = async (patientId) => {
  try {
    history.value = await getFeedbackHistory(patientId)
  } catch (err) {
    ElMessage.error('加载反馈历史失败')
  }
}

const handleSubmit = async () => {
  loading.value = true
  try {
    await submitFeedback(form)
    ElMessage.success('提交成功')
    form.blood_pressure_systolic = ''
    form.blood_pressure_diastolic = ''
    form.blood_sugar = ''
    form.symptoms = ''
    form.medication = ''
    loadHistory(form.patient_id)
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '提交失败')
  } finally {
    loading.value = false
  }
}

const logout = () => {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  router.push('/')
}

onMounted(() => {
  if (!localStorage.getItem('token')) {
    router.push('/')
    return
  }
  if (user.value.role !== 'patient') {
    router.push('/')
    return
  }
  loadPatients()
})
</script>

<style scoped>
.feedback-container {
  padding: 20px;
  max-width: 800px;
  margin: 0 auto;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
  padding-bottom: 10px;
  border-bottom: 1px solid #eee;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 15px;
}

.feedback-form {
  background: #fff;
  padding: 30px;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
  margin-bottom: 30px;
}

.feedback-form h2 {
  margin-bottom: 20px;
  color: #333;
}

.history-section {
  background: #fff;
  padding: 30px;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
}

.history-section h2 {
  margin-bottom: 20px;
  color: #333;
}
</style>
