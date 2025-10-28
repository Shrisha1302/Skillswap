require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const nodemailer = require('nodemailer');
const http = require('http');
const WebSocket = require('ws');
const twilio = require('twilio');

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB connection
mongoose.connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('MongoDB connected'))
  .catch(err => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
  });

// User Schema with profile fields including unique username
const userSchema = new mongoose.Schema({
  name: String,
  username: { type: String, unique: true, sparse: true },
  email: { type: String, unique: true },
  password: String,
  avatar: String,
  gender: String,
  dob: String,
  age: Number,
  bio: String,
  knownSkills: [String],
  learnSkills: [String],
});
const User = mongoose.model('User', userSchema);

// Message schema for persistent chat storage
const messageSchema = new mongoose.Schema({
  senderId: { type: String, required: true }, // userId string
  receiverId: { type: String, required: true }, // userId string
  text: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});
const Message = mongoose.model('Message', messageSchema);

// Nodemailer transporter setup
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Twilio setup (can be disabled!)
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioNumber = process.env.TWILIO_PHONE_NUMBER;
const twilioClient = twilio(accountSid, authToken);

async function sendSms(to, body) {
  try {
    if (!to || !body) return;
    const message = await twilioClient.messages.create({
      from: twilioNumber,
      to,
      body
    });
    console.log(`SMS sent to ${to}: SID ${message.sid}`);
  } catch (err) {
    console.error('Failed to send SMS:', err);
  }
}

// OTP store
const otpStore = new Map();

// JWT authenticate middleware
const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ message: 'Authorization header missing' });
  const token = authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Token missing' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

// Registration route
app.post('/register', async (req, res) => {
  try {
    let { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: 'Please provide all fields' });
    email = email.trim().toLowerCase();

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: 'User already exists' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({ name, email, password: hashedPassword });
    await newUser.save();

    res.status(201).json({ message: 'User registered successfully' });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// Login route
app.post('/login', async (req, res) => {
  try {
    let { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Please enter email and password' });
    email = email.trim().toLowerCase();

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Do register first!' });

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) return res.status(400).json({ message: 'Do register first!' });

    const token = jwt.sign({ id: user._id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1h' });
    res.json({ token, name: user.name });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// Request OTP route
app.post('/api/request-otp', async (req, res) => {
  let { email } = req.body;
  if (!email) return res.status(400).json({ message: 'Email is required' });
  email = email.trim().toLowerCase();

  const user = await User.findOne({ email });
  if (!user) return res.status(400).json({ message: 'Email not registered' });

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  otpStore.set(email, { otp, expiry: Date.now() + 5 * 60 * 1000 });

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'Your OTP for SkillSwap password reset',
      text: `Your OTP is: ${otp}. It will expire in 5 minutes.`
    });
    res.json({ message: 'OTP sent' });
  } catch (err) {
    console.error('OTP send error:', err);
    res.status(500).json({ message: 'Failed to send OTP' });
  }
});

// Verify OTP and login route
app.post('/api/verify-otp', async (req, res) => {
  let { email, otp } = req.body;
  if (!email || !otp) return res.status(400).json({ message: 'Email and OTP are required' });
  email = email.trim().toLowerCase();

  const record = otpStore.get(email);
  if (!record) return res.status(400).json({ message: 'No OTP requested for this email' });
  if (Date.now() > record.expiry) {
    otpStore.delete(email);
    return res.status(400).json({ message: 'OTP expired' });
  }
  if (record.otp !== otp) return res.status(400).json({ message: 'Invalid OTP' });

  otpStore.delete(email);
  const user = await User.findOne({ email });
  if (!user) return res.status(400).json({ message: 'User not found' });

  const token = jwt.sign({ id: user._id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1h' });
  res.json({ token, name: user.name });
});

// GET /api/profile returns current user profile data including username
app.get('/api/profile', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/profile to update user profile including username uniqueness check
app.post('/api/profile', authenticate, async (req, res) => {
  try {
    const {
      avatar,
      username,
      gender,
      dob,
      age,
      bio,
      knownSkills,
      learnSkills,
    } = req.body;

    if (!bio) {
      return res.status(400).json({ message: 'Bio is required' });
    }

    if (username) {
      const usernameExists = await User.findOne({ username: username.trim(), _id: { $ne: req.userId } });
      if (usernameExists) {
        return res.status(400).json({ message: 'Username already taken' });
      }
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.avatar = avatar || user.avatar;
    user.username = username ? username.trim() : user.username;
    user.gender = gender || user.gender;
    user.dob = dob || user.dob;
    user.age = age || user.age;
    user.bio = bio || user.bio;
    user.knownSkills = Array.isArray(knownSkills) ? knownSkills : user.knownSkills;
    user.learnSkills = Array.isArray(learnSkills) ? learnSkills : user.learnSkills;

    await user.save();

    res.json({ message: 'Profile saved successfully' });
  } catch (error) {
    console.error('Profile save error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

const mongooseTypes = mongoose.Types;

// SEARCH API for users by ID or username (fixed for invalid ObjectId)
app.get('/api/search-user', authenticate, async (req, res) => {
  const query = req.query.q;
  if (!query) return res.json([]);

  let conditions = [{ username: { $regex: query, $options: 'i' } }];
  if (mongooseTypes.ObjectId.isValid(query)) {
    conditions.unshift({ _id: query });
  }

  try {
    const users = await User.find({ $or: conditions }).select('username _id avatar').limit(8);
    res.json(users);
  } catch (error) {
    console.error('User search error:', error);
    res.status(500).json({ message: 'Server error during search' });
  }
});

// New added route for fetching profile by user id (used in chat header)
app.get('/api/profile/:id', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('username avatar');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// New route to get recent chats summary for chat list
app.get('/api/recent-chats', authenticate, async (req, res) => {
  try {
    const userId = req.userId;
    const messages = await Message.aggregate([
      {
        $match: {
          $or: [
            { senderId: userId },
            { receiverId: userId }
          ]
        }
      },
      { $sort: { timestamp: -1 } },
      {
        $project: {
          otherUserId: {
            $cond: [{ $eq: ['$senderId', userId] }, '$receiverId', '$senderId']
          },
          text: '$text',
          timestamp: '$timestamp'
        }
      },
      {
        $group: {
          _id: '$otherUserId',
          lastMessage: { $first: '$text' },
          time: { $first: '$timestamp' }
        }
      }
    ]);

    const recentChats = await Promise.all(messages.map(async chat => {
      const user = await User.findById(chat._id).select('username avatar');
      return {
        otherUserId: chat._id,
        lastMessage: chat.lastMessage,
        time: chat.time,
        username: user ? user.username : '',
        avatar: user ? user.avatar : ''
      };
    }));

    res.json(recentChats);
  } catch (error) {
    console.error('Recent chats error:', error);
    res.status(500).json({ message: 'Failed to load chats.' });
  }
});

// PERSISTENT CHAT: Save new messages when sent and load history
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

let clients = new Map();

wss.on('connection', (ws) => {
  ws.on('message', async (messageStr) => {
    try {
      const data = JSON.parse(messageStr);
      if (data.type === 'register') {
        ws.userId = data.userId;
        clients.set(ws.userId, ws);
      } else if (data.type === 'message') {
        // Save the message to database
        await Message.create({
          senderId: data.from,
          receiverId: data.to,
          text: data.text,
          timestamp: data.time || Date.now()
        });
        // Relay to recipient
        const recipientWs = clients.get(data.to);
        if (recipientWs && recipientWs.readyState === WebSocket.OPEN) {
          recipientWs.send(JSON.stringify({
            type: 'message',
            from: data.from,
            text: data.text,
            time: data.time || Date.now()
          }));
        }
      }
    } catch (err) {
      console.error('Error processing message:', err);
    }
  });

  ws.on('close', () => {
    if (ws.userId) clients.delete(ws.userId);
  });
});

// API to get chat history with another user
app.get('/api/messages/:otherUserId', authenticate, async (req, res) => {
  const userId = req.userId;
  const otherUserId = req.params.otherUserId;
  try {
    const messages = await Message.find({
      $or: [
        { senderId: userId, receiverId: otherUserId },
        { senderId: otherUserId, receiverId: userId }
      ]
    }).sort('timestamp');
    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: 'Failed to load chat.' });
  }
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  // Show both port and link!
  console.log(`Server running at http://localhost:${PORT}`);
});

