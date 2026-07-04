const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const config = require('../config')
const db = require('../db')

const router = express.Router()

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body
    
    const user = await db.get('SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.username = ?', [username])
    
    if (!user) {
      return res.status(401).json({ error: '用户名或密码错误' })
    }
    
    const validPassword = bcrypt.compareSync(password, user.password)
    
    if (!validPassword) {
      return res.status(401).json({ error: '用户名或密码错误' })
    }
    
    const token = jwt.sign({ userId: user.id, role: user.role_name }, config.jwtSecret, { expiresIn: config.jwtExpiresIn })
    
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role_name
      }
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/me', async (req, res) => {
  try {
    const token = req.headers['authorization']?.split(' ')[1]
    
    if (!token) {
      return res.status(401).json({ error: '未授权访问' })
    }
    
    const decoded = jwt.verify(token, config.jwtSecret)
    const user = await db.get('SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?', [decoded.userId])
    
    if (!user) {
      return res.status(401).json({ error: '用户不存在' })
    }
    
    res.json({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role_name
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
