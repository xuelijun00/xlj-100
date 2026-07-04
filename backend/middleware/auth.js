const jwt = require('jsonwebtoken')
const config = require('../config')
const db = require('../db')

const authenticate = async (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1]
  
  if (!token) {
    return res.status(401).json({ error: '未授权访问' })
  }
  
  try {
    const decoded = jwt.verify(token, config.jwtSecret)
    const user = await db.get('SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?', [decoded.userId])
    
    if (!user) {
      return res.status(401).json({ error: '用户不存在' })
    }
    
    req.user = user
    next()
  } catch (err) {
    return res.status(401).json({ error: 'token无效' })
  }
}

const authorize = (roles) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: '未授权访问' })
    }
    
    if (!roles.includes(req.user.role_name)) {
      return res.status(403).json({ error: '权限不足' })
    }
    
    next()
  }
}

module.exports = {
  authenticate,
  authorize
}
