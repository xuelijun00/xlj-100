const express = require('express')
const db = require('../db')
const { authenticate, authorize } = require('../middleware/auth')

const router = express.Router()

const calculateRiskLevel = (systolic, diastolic, bloodSugar, symptoms) => {
  let score = 0
  
  if (systolic >= 160 || diastolic >= 100) score += 3
  else if (systolic >= 140 || diastolic >= 90) score += 2
  else if (systolic >= 130 || diastolic >= 85) score += 1
  
  if (bloodSugar >= 8.0) score += 3
  else if (bloodSugar >= 7.0) score += 2
  else if (bloodSugar >= 6.1) score += 1
  
  if (symptoms && (symptoms.includes('头晕') || symptoms.includes('头痛') || symptoms.includes('心慌') || symptoms.includes('胸闷'))) {
    score += 2
  }
  
  if (score >= 6) return 'high'
  if (score >= 3) return 'medium'
  return 'low'
}

router.get('/list', authenticate, async (req, res) => {
  try {
    const { risk_level, status, patient_name, page = 1, pageSize = 10 } = req.query
    const user = req.user
    
    let sql = `SELECT df.*, p.name as patient_name, p.age, p.gender, p.phone, u.name as assigned_doctor_name 
               FROM daily_followup df 
               JOIN patients p ON df.patient_id = p.id 
               LEFT JOIN users u ON df.assigned_doctor_id = u.id 
               WHERE 1=1`
    
    const params = []
    
    if (risk_level) {
      sql += ' AND df.risk_level = ?'
      params.push(risk_level)
    }
    
    if (status) {
      sql += ' AND df.status = ?'
      params.push(status)
    }
    
    if (patient_name) {
      sql += " AND p.name LIKE ?"
      params.push(`%${patient_name}%`)
    }
    
    if (user.role_name === 'nurse') {
      sql += ' AND df.status IN ("pending", "nurse_reviewing", "transferred")'
    } else if (user.role_name === 'doctor') {
      sql += ' AND df.status = "transferred" AND df.assigned_doctor_id = ?'
      params.push(user.id)
    }
    
    sql += ' ORDER BY df.risk_level DESC, df.updated_at DESC'
    
    const offset = (page - 1) * pageSize
    sql += ' LIMIT ? OFFSET ?'
    params.push(pageSize, offset)
    
    const items = await db.query(sql, params)
    
    const countSql = sql.replace(/SELECT.*FROM/, 'SELECT COUNT(*) as count FROM').replace(/ORDER BY.*/, '').replace(/LIMIT.*$/, '')
    const countParams = params.slice(0, -2)
    const countResult = await db.get(countSql, countParams)
    
    res.json({
      items,
      total: countResult?.count || 0,
      page,
      pageSize
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params
    const user = req.user
    
    const followup = await db.get(`SELECT df.*, p.name as patient_name, p.age, p.gender, p.phone, p.address, u.name as assigned_doctor_name 
                                   FROM daily_followup df 
                                   JOIN patients p ON df.patient_id = p.id 
                                   LEFT JOIN users u ON df.assigned_doctor_id = u.id 
                                   WHERE df.id = ?`, [id])
    
    if (!followup) {
      return res.status(404).json({ error: '随访记录不存在' })
    }
    
    if (user.role_name === 'doctor' && followup.assigned_doctor_id !== user.id) {
      return res.status(403).json({ error: '无权查看此记录' })
    }
    
    const feedbackHistory = await db.query('SELECT * FROM feedback_raw WHERE patient_id = ? ORDER BY created_at ASC', [followup.patient_id])
    
    res.json({
      ...followup,
      feedbackHistory
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/:id/review', authenticate, authorize(['nurse']), async (req, res) => {
  try {
    const { id } = req.params
    const { nurse_note, phone_record } = req.body
    
    const followup = await db.get('SELECT * FROM daily_followup WHERE id = ?', [id])
    
    if (!followup) {
      return res.status(404).json({ error: '随访记录不存在' })
    }
    
    if (followup.status !== 'pending') {
      return res.status(400).json({ error: '只能处理待处理状态的记录' })
    }
    
    await db.run('UPDATE daily_followup SET status = "nurse_reviewing", nurse_note = ?, phone_record = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [nurse_note, phone_record, id])
    
    const updated = await db.get(`SELECT df.*, p.name as patient_name 
                                  FROM daily_followup df 
                                  JOIN patients p ON df.patient_id = p.id 
                                  WHERE df.id = ?`, [id])
    
    global.io.emit('followup_updated', updated)
    
    res.json(updated)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/:id/transfer', authenticate, authorize(['nurse']), async (req, res) => {
  try {
    const { id } = req.params
    const { assigned_doctor_id } = req.body
    
    const followup = await db.get('SELECT * FROM daily_followup WHERE id = ?', [id])
    
    if (!followup) {
      return res.status(404).json({ error: '随访记录不存在' })
    }
    
    if (followup.status !== 'nurse_reviewing' && followup.status !== 'pending') {
      return res.status(400).json({ error: '只能转交接待处理或护士审核中的记录' })
    }
    
    const doctor = await db.get('SELECT * FROM users WHERE id = ? AND role_id = 2', [assigned_doctor_id])
    
    if (!doctor) {
      return res.status(400).json({ error: '医生不存在' })
    }
    
    await db.run('UPDATE daily_followup SET status = "transferred", assigned_doctor_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [assigned_doctor_id, id])
    
    const updated = await db.get(`SELECT df.*, p.name as patient_name 
                                  FROM daily_followup df 
                                  JOIN patients p ON df.patient_id = p.id 
                                  WHERE df.id = ?`, [id])
    
    global.io.emit('followup_updated', updated)
    
    res.json(updated)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/:id/complete', authenticate, authorize(['doctor']), async (req, res) => {
  try {
    const { id } = req.params
    const { doctor_conclusion, doctor_note } = req.body
    const user = req.user
    
    const followup = await db.get('SELECT * FROM daily_followup WHERE id = ?', [id])
    
    if (!followup) {
      return res.status(404).json({ error: '随访记录不存在' })
    }
    
    if (followup.status !== 'transferred') {
      return res.status(400).json({ error: '只能处理已转交的记录' })
    }
    
    if (followup.assigned_doctor_id !== user.id) {
      return res.status(403).json({ error: '此记录未分配给您' })
    }
    
    await db.run('UPDATE daily_followup SET status = "doctor_completed", doctor_conclusion = ?, doctor_note = ?, processed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [doctor_conclusion, doctor_note, id])
    
    const updated = await db.get(`SELECT df.*, p.name as patient_name 
                                  FROM daily_followup df 
                                  JOIN patients p ON df.patient_id = p.id 
                                  WHERE df.id = ?`, [id])
    
    global.io.emit('followup_updated', updated)
    
    res.json(updated)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/doctors', authenticate, authorize(['nurse']), async (req, res) => {
  try {
    const doctors = await db.query('SELECT id, name FROM users WHERE role_id = 2')
    res.json(doctors)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
