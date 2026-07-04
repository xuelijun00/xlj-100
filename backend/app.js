const express = require('express')
const cors = require('cors')
const http = require('http')
const { Server } = require('socket.io')
const config = require('./config')
const db = require('./db')
const authRoutes = require('./routes/auth')
const followupRoutes = require('./routes/followup')
const feedbackRoutes = require('./routes/feedback')

const app = express()
const server = http.createServer(app)
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
})

app.use(cors())
app.use(express.json())

app.use('/api/auth', authRoutes)
app.use('/api/followup', followupRoutes)
app.use('/api/feedback', feedbackRoutes)

io.on('connection', (socket) => {
  socket.on('join-room', (room) => {
    socket.join(room)
  })
  
  socket.on('disconnect', () => {})
})

global.io = io

db.init().then(() => {
  server.listen(config.port, () => {
    console.log(`Server running on port ${config.port}`)
  })
})
