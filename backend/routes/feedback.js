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

router.post('/submit', authenticate, authorize(['patient']), async (req, res) => {
  try {
    const { patient_id, blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms, medication } = req.body
    
    const today = new Date().toISOString().split('T')[0]
    
    await db.run(`INSERT INTO feedback_raw (patient_id, blood_pressure_systolic, blood_pressure_diastolic, 
                  blood_sugar, symptoms, medication) VALUES (?, ?, ?, ?, ?, ?)`,
                  [patient_id, blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms, medication])
    
    const riskLevel = calculateRiskLevel(blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms)
    
    const existingFollowup = await db.get('SELECT * FROM daily_followup WHERE patient_id = ? AND date = ?', [patient_id, today])
    
    if (existingFollowup) {
      await db.run(`UPDATE daily_followup SET 
                    latest_blood_pressure_systolic = ?, 
                    latest_blood_pressure_diastolic = ?, 
                    latest_blood_sugar = ?, 
                    latest_symptoms = ?, 
                    latest_medication = ?, 
                    risk_level = ?, 
                    status = "pending",
                    updated_at = CURRENT_TIMESTAMP 
                    WHERE patient_id = ? AND date = ?`,
                    [blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms, medication, riskLevel, patient_id, today])
    } else {
      await db.run(`INSERT INTO daily_followup (patient_id, date, latest_blood_pressure_systolic, 
                    latest_blood_pressure_diastolic, latest_blood_sugar, latest_symptoms, 
                    latest_medication, risk_level) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [patient_id, today, blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms, medication, riskLevel])
    }
    
    const followup = await db.get(`SELECT df.*, p.name as patient_name 
                                   FROM daily_followup df 
                                   JOIN patients p ON df.patient_id = p.id 
                                   WHERE df.patient_id = ? AND df.date = ?`, [patient_id, today])
    
    global.io.emit('followup_updated', followup)
    
    res.json(followup)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/history/:patient_id', authenticate, authorize(['patient', 'nurse', 'doctor']), async (req, res) => {
  try {
    const { patient_id } = req.params
    const user = req.user
    
    if (user.role_name === 'patient') {
      const patient = await db.get('SELECT * FROM patients WHERE id = ?', [patient_id])
      if (!patient) {
        return res.status(404).json({ error: '患者不存在' })
      }
    }
    
    const history = await db.query('SELECT * FROM feedback_raw WHERE patient_id = ? ORDER BY created_at DESC', [patient_id])
    
    res.json(history)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/patients', authenticate, authorize(['patient']), async (req, res) => {
  try {
    const patients = await db.query('SELECT id, name FROM patients')
    res.json(patients)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
