const sqlite3 = require('sqlite3').verbose()
const path = require('path')
const config = require('./config')
const bcrypt = require('bcryptjs')

const dbPath = path.resolve(__dirname, config.dbPath)

let db

const init = async () => {
  return new Promise((resolve, reject) => {
    const dir = path.dirname(dbPath)
    const fs = require('fs')
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    
    db = new sqlite3.Database(dbPath, async (err) => {
      if (err) {
        reject(err)
        return
      }
      try {
        await createTables()
        await initSampleData()
        resolve()
      } catch (e) {
        reject(e)
      }
    })
  })
}

const runAsync = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) {
        reject(err)
        return
      }
      resolve({ lastID: this.lastID, changes: this.changes })
    })
  })
}

const createTables = async () => {
  await runAsync(`CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    description TEXT
  )`)
  
  await runAsync(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role_id INTEGER NOT NULL,
    FOREIGN KEY (role_id) REFERENCES roles(id)
  )`)
  
  await runAsync(`CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    age INTEGER,
    gender TEXT,
    phone TEXT,
    address TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`)
  
  await runAsync(`CREATE TABLE IF NOT EXISTS feedback_raw (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL,
    blood_pressure_systolic INTEGER,
    blood_pressure_diastolic INTEGER,
    blood_sugar REAL,
    symptoms TEXT,
    medication TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES patients(id)
  )`)
  
  await runAsync(`CREATE TABLE IF NOT EXISTS daily_followup (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    latest_blood_pressure_systolic INTEGER,
    latest_blood_pressure_diastolic INTEGER,
    latest_blood_sugar REAL,
    latest_symptoms TEXT,
    latest_medication TEXT,
    risk_level TEXT DEFAULT 'low',
    status TEXT DEFAULT 'pending',
    nurse_note TEXT,
    phone_record TEXT,
    assigned_doctor_id INTEGER,
    doctor_conclusion TEXT,
    doctor_note TEXT,
    processed_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES patients(id),
    FOREIGN KEY (assigned_doctor_id) REFERENCES users(id),
    UNIQUE(patient_id, date)
  )`)
  
  await runAsync(`CREATE INDEX IF NOT EXISTS idx_followup_status ON daily_followup(status)`)
  await runAsync(`CREATE INDEX IF NOT EXISTS idx_followup_risk_level ON daily_followup(risk_level)`)
  await runAsync(`CREATE INDEX IF NOT EXISTS idx_followup_patient_date ON daily_followup(patient_id, date)`)
  await runAsync(`CREATE INDEX IF NOT EXISTS idx_followup_assigned_doctor ON daily_followup(assigned_doctor_id)`)
}

const initSampleData = async () => {
  const row = await get('SELECT COUNT(*) as count FROM roles')
  
  if (row && row.count > 0) {
    return
  }
  
  await runAsync("INSERT INTO roles (name, description) VALUES ('nurse', '护士')")
  await runAsync("INSERT INTO roles (name, description) VALUES ('doctor', '医生')")
  await runAsync("INSERT INTO roles (name, description) VALUES ('patient', '患者')")
  
  const nursePassword = bcrypt.hashSync('123456', 10)
  const doctorPassword = bcrypt.hashSync('123456', 10)
  const patientPassword = bcrypt.hashSync('123456', 10)
  
  await runAsync(`INSERT INTO users (username, password, name, role_id) VALUES ('nurse1', '${nursePassword}', '张护士', 1)`)
  await runAsync(`INSERT INTO users (username, password, name, role_id) VALUES ('doctor1', '${doctorPassword}', '李医生', 2)`)
  await runAsync(`INSERT INTO users (username, password, name, role_id) VALUES ('patient1', '${patientPassword}', '王大爷', 3)`)
  await runAsync(`INSERT INTO users (username, password, name, role_id) VALUES ('patient2', '${patientPassword}', '刘大妈', 3)`)
  await runAsync(`INSERT INTO users (username, password, name, role_id) VALUES ('patient3', '${patientPassword}', '赵大叔', 3)`)
  
  await runAsync("INSERT INTO patients (name, age, gender, phone, address) VALUES ('王大爷', 65, '男', '13800138001', '幸福小区1栋101')")
  await runAsync("INSERT INTO patients (name, age, gender, phone, address) VALUES ('刘大妈', 62, '女', '13800138002', '幸福小区2栋202')")
  await runAsync("INSERT INTO patients (name, age, gender, phone, address) VALUES ('赵大叔', 58, '男', '13800138003', '幸福小区3栋303')")
  
  const today = new Date().toISOString().split('T')[0]
  
  await runAsync(`INSERT INTO feedback_raw (patient_id, blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms, medication) VALUES (1, 145, 95, 7.2, '头晕、乏力', '按时服药')`)
  await runAsync(`INSERT INTO feedback_raw (patient_id, blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms, medication) VALUES (1, 150, 100, 7.5, '头晕加重', '按时服药')`)
  
  await runAsync(`INSERT INTO feedback_raw (patient_id, blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms, medication) VALUES (2, 130, 85, 6.8, '胸闷', '偶尔忘记服药')`)
  
  await runAsync(`INSERT INTO feedback_raw (patient_id, blood_pressure_systolic, blood_pressure_diastolic, blood_sugar, symptoms, medication) VALUES (3, 160, 110, 8.5, '头痛、心慌', '未服药')`)
  
  await runAsync(`INSERT INTO daily_followup (patient_id, date, latest_blood_pressure_systolic, latest_blood_pressure_diastolic, latest_blood_sugar, latest_symptoms, latest_medication, risk_level, status) VALUES (1, '${today}', 150, 100, 7.5, '头晕加重', '按时服药', 'high', 'pending')`)
  await runAsync(`INSERT INTO daily_followup (patient_id, date, latest_blood_pressure_systolic, latest_blood_pressure_diastolic, latest_blood_sugar, latest_symptoms, latest_medication, risk_level, status) VALUES (2, '${today}', 130, 85, 6.8, '胸闷', '偶尔忘记服药', 'medium', 'pending')`)
  await runAsync(`INSERT INTO daily_followup (patient_id, date, latest_blood_pressure_systolic, latest_blood_pressure_diastolic, latest_blood_sugar, latest_symptoms, latest_medication, risk_level, status, assigned_doctor_id) VALUES (3, '${today}', 160, 110, 8.5, '头痛、心慌', '未服药', 'high', 'transferred', 2)`)
}

const query = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err)
        return
      }
      resolve(rows)
    })
  })
}

const get = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err)
        return
      }
      resolve(row)
    })
  })
}

const run = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) {
        reject(err)
        return
      }
      resolve({ lastID: this.lastID, changes: this.changes })
    })
  })
}

module.exports = {
  init,
  query,
  get,
  run
}
