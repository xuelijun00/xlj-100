<template>
  <div class="dashboard">
    <header>
      <h1>居家慢病随访工作台 - 医生端</h1>
      <div class="user-info">
        <span>欢迎, {{ user.name }}</span>
        <el-button type="text" @click="logout">退出登录</el-button>
      </div>
    </header>
    
    <div class="filter-bar">
      <el-select v-model="filters.risk_level" placeholder="风险等级" clearable>
        <el-option label="低风险" value="low" />
        <el-option label="中风险" value="medium" />
        <el-option label="高风险" value="high" />
      </el-select>
      <el-select v-model="filters.status" placeholder="处理状态" clearable>
        <el-option label="待处理" value="pending" />
        <el-option label="护士审核中" value="nurse_reviewing" />
        <el-option label="已转交医生" value="transferred" />
        <el-option label="医生已处理" value="doctor_completed" />
      </el-select>
      <el-input v-model="filters.patient_name" placeholder="患者姓名" clearable style="width: 200px" />
      <el-button type="primary" @click="loadList">搜索</el-button>
    </div>
    
    <el-table :data="tableData" border>
      <el-table-column prop="patient_name" label="患者姓名" />
      <el-table-column prop="age" label="年龄" />
      <el-table-column prop="gender" label="性别" />
      <el-table-column label="血压" width="140">
        <template #default="scope">
          {{ scope.row.latest_blood_pressure_systolic }}/{{ scope.row.latest_blood_pressure_diastolic }}
        </template>
      </el-table-column>
      <el-table-column prop="latest_blood_sugar" label="血糖" />
      <el-table-column prop="latest_symptoms" label="症状" />
      <el-table-column prop="risk_level" label="风险等级" width="100">
        <template #default="scope">
          <el-tag :type="getRiskType(scope.row.risk_level)">
            {{ getRiskLabel(scope.row.risk_level) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="status" label="状态" width="120">
        <template #default="scope">
          <el-tag :type="getStatusType(scope.row.status)">
            {{ getStatusLabel(scope.row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="nurse_note" label="护士备注" />
      <el-table-column prop="updated_at" label="更新时间" width="180" />
      <el-table-column label="操作" width="150">
        <template #default="scope">
          <el-button size="small" @click="viewDetail(scope.row)">查看</el-button>
          <el-button v-if="scope.row.status === 'transferred'" size="small" type="primary" @click="showCompleteDialog(scope.row)">处理</el-button>
        </template>
      </el-table-column>
    </el-table>
    
    <div class="pagination">
      <el-pagination
        @size-change="handleSizeChange"
        @current-change="handleCurrentChange"
        :current-page="currentPage"
        :page-sizes="[10, 20, 50]"
        :page-size="pageSize"
        :total="total"
        layout="total, sizes, prev, pager, next, jumper"
      />
    </div>
    
    <el-dialog v-model="detailDialogVisible" title="随访详情" width="800px">
      <div v-if="currentFollowup" class="detail-content">
        <el-row :gutter="20">
          <el-col :span="12">
            <h4>患者信息</h4>
            <p>姓名: {{ currentFollowup.patient_name }}</p>
            <p>年龄: {{ currentFollowup.age }} 岁</p>
            <p>性别: {{ currentFollowup.gender }}</p>
            <p>电话: {{ currentFollowup.phone }}</p>
            <p>地址: {{ currentFollowup.address }}</p>
          </el-col>
          <el-col :span="12">
            <h4>最新随访数据</h4>
            <p>血压: {{ currentFollowup.latest_blood_pressure_systolic }}/{{ currentFollowup.latest_blood_pressure_diastolic }}</p>
            <p>血糖: {{ currentFollowup.latest_blood_sugar }}</p>
            <p>症状: {{ currentFollowup.latest_symptoms }}</p>
            <p>用药: {{ currentFollowup.latest_medication }}</p>
            <p>风险等级: <el-tag :type="getRiskType(currentFollowup.risk_level)">{{ getRiskLabel(currentFollowup.risk_level) }}</el-tag></p>
            <p>状态: <el-tag :type="getStatusType(currentFollowup.status)">{{ getStatusLabel(currentFollowup.status) }}</el-tag></p>
          </el-col>
        </el-row>
        
        <div v-if="currentFollowup.nurse_note || currentFollowup.phone_record" style="margin-top: 20px">
          <h4>护士记录</h4>
          <p>备注: {{ currentFollowup.nurse_note }}</p>
          <p>电话沟通记录: {{ currentFollowup.phone_record }}</p>
        </div>
        
        <div v-if="currentFollowup.doctor_conclusion || currentFollowup.doctor_note" style="margin-top: 20px">
          <h4>医生结论</h4>
          <p>结论: {{ currentFollowup.doctor_conclusion }}</p>
          <p>备注: {{ currentFollowup.doctor_note }}</p>
        </div>
        
        <div v-if="feedbackHistory.length > 0" style="margin-top: 20px">
          <h4>反馈历史</h4>
          <el-table :data="feedbackHistory" border size="small">
            <el-table-column prop="created_at" label="时间" />
            <el-table-column label="血压">
              <template #default="scope">{{ scope.row.blood_pressure_systolic }}/{{ scope.row.blood_pressure_diastolic }}</template>
            </el-table-column>
            <el-table-column prop="blood_sugar" label="血糖" />
            <el-table-column prop="symptoms" label="症状" />
            <el-table-column prop="medication" label="用药" />
          </el-table>
        </div>
      </div>
    </el-dialog>
    
    <el-dialog v-model="completeDialogVisible" title="处理随访记录" width="600px">
      <el-form ref="completeForm" :model="completeForm" label-width="100px">
        <el-form-item label="随访结论">
          <el-input v-model="completeForm.doctor_conclusion" type="textarea" :rows="4" placeholder="请输入本次随访结论" />
        </el-form-item>
        <el-form-item label="医生备注">
          <el-input v-model="completeForm.doctor_note" type="textarea" :rows="3" placeholder="请填写备注信息" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="completeDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleComplete">确认处理</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { io } from 'socket.io-client'
import { 
  getFollowupList, 
  getFollowupDetail, 
  completeFollowup 
} from '../utils/api'

const router = useRouter()
const user = ref(JSON.parse(localStorage.getItem('user') || '{}'))

const tableData = ref([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(10)

const filters = reactive({
  risk_level: '',
  status: '',
  patient_name: ''
})

const detailDialogVisible = ref(false)
const completeDialogVisible = ref(false)

const currentFollowup = ref(null)
const feedbackHistory = ref([])

const completeForm = reactive({
  doctor_conclusion: '',
  doctor_note: ''
})

let socket = null

const getRiskType = (level) => {
  const types = { low: 'success', medium: 'warning', high: 'danger' }
  return types[level] || 'info'
}

const getRiskLabel = (level) => {
  const labels = { low: '低风险', medium: '中风险', high: '高风险' }
  return labels[level] || level
}

const getStatusType = (status) => {
  const types = {
    pending: 'info',
    nurse_reviewing: 'warning',
    transferred: 'primary',
    doctor_completed: 'success'
  }
  return types[status] || 'info'
}

const getStatusLabel = (status) => {
  const labels = {
    pending: '待处理',
    nurse_reviewing: '护士审核中',
    transferred: '已转交医生',
    doctor_completed: '医生已处理'
  }
  return labels[status] || status
}

const loadList = async () => {
  try {
    const result = await getFollowupList({
      ...filters,
      page: currentPage.value,
      pageSize: pageSize.value
    })
    tableData.value = result.items
    total.value = result.total
  } catch (err) {
    ElMessage.error('加载列表失败')
  }
}

const viewDetail = async (row) => {
  try {
    const result = await getFollowupDetail(row.id)
    currentFollowup.value = result
    feedbackHistory.value = result.feedbackHistory || []
    detailDialogVisible.value = true
  } catch (err) {
    ElMessage.error('查看详情失败')
  }
}

const showCompleteDialog = (row) => {
  currentFollowup.value = row
  completeForm.doctor_conclusion = row.doctor_conclusion || ''
  completeForm.doctor_note = row.doctor_note || ''
  completeDialogVisible.value = true
}

const handleComplete = async () => {
  if (!completeForm.doctor_conclusion) {
    ElMessage.warning('请填写随访结论')
    return
  }
  try {
    await completeFollowup(currentFollowup.value.id, completeForm)
    ElMessage.success('处理成功')
    completeDialogVisible.value = false
    loadList()
  } catch (err) {
    ElMessage.error(err.response?.data?.error || '处理失败')
  }
}

const handleSizeChange = (size) => {
  pageSize.value = size
  loadList()
}

const handleCurrentChange = (page) => {
  currentPage.value = page
  loadList()
}

const logout = () => {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  router.push('/')
}

const initSocket = () => {
  socket = io('http://localhost:3000')
  socket.on('followup_updated', () => {
    loadList()
  })
}

onMounted(() => {
  if (!localStorage.getItem('token')) {
    router.push('/')
    return
  }
  if (user.value.role !== 'doctor') {
    router.push('/')
    return
  }
  loadList()
  initSocket()
})

onUnmounted(() => {
  if (socket) {
    socket.disconnect()
  }
})
</script>

<style scoped>
.dashboard {
  padding: 20px;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  padding-bottom: 10px;
  border-bottom: 1px solid #eee;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 15px;
}

.filter-bar {
  display: flex;
  gap: 15px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

.detail-content h4 {
  margin-bottom: 10px;
  color: #333;
}

.detail-content p {
  margin: 5px 0;
  color: #666;
}
</style>
