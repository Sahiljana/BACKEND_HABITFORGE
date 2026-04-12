
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import admin from './firebase.js';
import { Habit } from './models.js';
import { UserProfile } from './profile.js';

dotenv.config();

const app = express();

const allowedOrigins = (process.env.CORS_ORIGINS || 'https://habitforge-webapp.vercel.app,http://localhost:5173,http://localhost:3000')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser and same-origin requests with no Origin header.
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json());

if (!process.env.MONGODB_URI) {
  console.error('Missing MONGODB_URI environment variable');
}

mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

mongoose.connection.on('error', err => {
  console.error('MongoDB runtime error:', err);
});

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// Middleware to verify Firebase token
async function authenticate(req, res, next) {
  const token = req.headers.authorization?.split('Bearer ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// Helper to get or create user profile
async function getOrCreateProfile(userId) {
  let profile = await UserProfile.findOne({ userId });
  if (!profile) {
    profile = new UserProfile({ userId });
    await profile.save();
  }
  return profile;
}

// Get all habits for user
app.get('/api/habits', authenticate, asyncHandler(async (req, res) => {
  const habits = await Habit.find({ userId: req.user.uid });
  // Map _id to id for frontend compatibility
  const mapped = habits.map(h => ({
    ...h.toObject(),
    id: h._id.toString(),
    _id: undefined,
    __v: undefined
  }));
  res.json(mapped);
}));

// Add a new habit
app.post('/api/habits', authenticate, asyncHandler(async (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Name required' });
  const habit = new Habit({
    userId: req.user.uid,
    name,
    description,
    createdAt: new Date(),
    completedDates: [],
    currentStreak: 0,
    bestStreak: 0
  });
  await habit.save();
  if (!habit) return res.status(500).json({ error: 'Failed to create habit' });
  const obj = habit.toObject();
  obj.id = obj._id.toString();
  delete obj._id;
  delete obj.__v;
  res.status(201).json(obj);
}));

// Delete a habit
app.delete('/api/habits/:id', authenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  await Habit.deleteOne({ _id: id, userId: req.user.uid });
  res.json({ success: true });
}));

// Mark habit as complete/incomplete and update user profile
app.patch('/api/habits/:id', authenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const habit = await Habit.findOne({ _id: id, userId: req.user.uid });
  if (!habit) return res.status(404).json({ error: 'Habit not found' });
  const profile = await getOrCreateProfile(req.user.uid);
  const today = new Date().toISOString().split('T')[0];
  let xpGained = 0;
  if (!habit.completedDates.includes(today)) {
    habit.completedDates.push(today);
    habit.completedDates.sort();
    // Calculate new streak
    let newStreak = 1;
    const dates = habit.completedDates.map(date => new Date(date));
    dates.reverse();
    for (let i = 1; i < dates.length; i++) {
      const diffTime = dates[i - 1].getTime() - dates[i].getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      if (diffDays === 1) {
        newStreak++;
      } else {
        break;
      }
    }
    habit.currentStreak = newStreak;
    habit.bestStreak = Math.max(newStreak, habit.bestStreak);
    await habit.save();
    // XP logic
    xpGained = 10;
    profile.xp += xpGained;
    profile.totalXp += xpGained;
    // Level up
    if (profile.xp >= 100) {
      profile.level += Math.floor(profile.xp / 100);
      profile.xp = profile.xp % 100;
    }
    // Badges
    const milestones = [
      { xp: 100, badge: 'bronze' },
      { xp: 300, badge: 'silver' },
      { xp: 600, badge: 'gold' },
      { xp: 1000, badge: 'diamond' }
    ];
    milestones.forEach(milestone => {
      if (profile.totalXp >= milestone.xp && !profile.badges.includes(milestone.badge)) {
        profile.badges.push(milestone.badge);
      }
    });
    await profile.save();
  }
  const obj = habit.toObject();
  obj.id = obj._id.toString();
  delete obj._id;
  delete obj.__v;
  res.json({ habit: obj, profile });
}));

// Reset a habit (clear completions and streaks)
app.post('/api/habits/:id/reset', authenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const habit = await Habit.findOne({ _id: id, userId: req.user.uid });
  if (!habit) return res.status(404).json({ error: 'Habit not found' });
  habit.completedDates = [];
  habit.currentStreak = 0;
  await habit.save();
  const obj = habit.toObject();
  obj.id = obj._id.toString();
  delete obj._id;
  delete obj.__v;
  res.json(obj);
}));

// Get user profile
app.get('/api/profile', authenticate, asyncHandler(async (req, res) => {
  const profile = await getOrCreateProfile(req.user.uid);
  res.json(profile);
}));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/', (req, res) => {
  res.status(200).json({
    message: 'HabitForge Backend is running',
    health: '/api/health',
  });
});

app.use((err, req, res, next) => {
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: err.message });
  }

  console.error('Unhandled API error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
