import express from 'express';
import cors from 'cors';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import { MongoClient } from 'mongodb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

const dataPath = path.join(__dirname, 'data.json');
const mongoUri = process.env.MONGODB_URI;
const mongoDbName = process.env.MONGODB_DB_NAME || 'ielts_hub';
const superadminEmail = process.env.SUPERADMIN_EMAIL?.toLowerCase();
const superadminPassword = process.env.SUPERADMIN_PASSWORD;
let mongoClient = null;
let mongoDb = null;

async function getMongoDb() {
  if (!mongoUri) return null;
  if (mongoDb) return mongoDb;

  mongoClient = new MongoClient(mongoUri);
  await mongoClient.connect();
  mongoDb = mongoClient.db(mongoDbName);
  await mongoDb.collection('users').createIndex({ email: 1 }, { unique: true });
  return mongoDb;
}

async function readData() {
  try {
    const db = await getMongoDb();
    if (db) {
      const users = await db.collection('users').find({}).toArray();
      return { users };
    }
  } catch (err) {
    console.error("Failed to read from MongoDB, falling back to local file:", err.message);
  }

  // Fallback to local data.json
  try {
    const data = await fs.readFile(dataPath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      const initialData = { users: [] };
      try {
        await fs.writeFile(dataPath, JSON.stringify(initialData, null, 2));
      } catch (writeErr) {}
      return initialData;
    }
    throw error;
  }
}

async function writeData(data) {
  try {
    const db = await getMongoDb();
    if (db) {
      const users = data.users || [];
      const collection = db.collection('users');

      if (users.length > 0) {
        await collection.bulkWrite(
          users.map((user) => ({
            replaceOne: {
              filter: { email: user.email },
              replacement: user,
              upsert: true
            }
          }))
        );
      }
      console.log("Successfully saved data to MongoDB!");
    }
  } catch (err) {
    console.error("Failed to write to MongoDB:", err.message);
  }

  // Local backup write (ignores errors on Vercel read-only filesystem)
  try {
    await fs.writeFile(dataPath, JSON.stringify(data, null, 2));
  } catch (err) {
    // Silent ignore on serverless read-only filesystem
  }
}

async function migrateLocalUsersToMongo() {
  if (!mongoUri) return;

  try {
    const db = await getMongoDb();
    const localData = await fs.readFile(dataPath, 'utf8');
    const users = JSON.parse(localData).users || [];
    if (users.length === 0) return;

    await db.collection('users').bulkWrite(
      users.map((user) => ({
        replaceOne: {
          filter: { email: user.email },
          replacement: user,
          upsert: true
        }
      }))
    );
    console.log(`Migrated ${users.length} users to MongoDB.`);
  } catch (err) {
    console.error("MongoDB migration failed:", err.message);
  }
}

// Format time utility
const formatTime = (minutes) => {
  if (minutes === 0) return '0m';
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

// Today's date string
const todayStr = () => new Date().toISOString().slice(0, 10);

app.get('/api/leaderboard', async (req, res) => {
  try {
    const data = await readData();
    let users = data.users || [];

    const colorMap = { 1: 'gold', 2: 'silver', 3: 'bronze' };
    const typeMap  = { 1: 'first', 2: 'second', 3: 'third' };

    const getTopData = (sortKey) => {
      const sorted = [...users].sort((a, b) => (b[sortKey] || 0) - (a[sortKey] || 0));

      const formatScore = (u) => {
        let score = u[sortKey] || 0;
        if (sortKey === 'time') return formatTime(score);
        if (sortKey === 'streak') return `${score} days`;
        return score;
      };

      // Top 3 for podium
      const topPlayers = sorted
        .slice(0, 3)
        .map((u, index) => {
          const rank = index + 1;
          return {
            rank,
            name: u.name,
            email: u.email,
            avatar: u.avatar || null,
            score: formatScore(u),
            color: colorMap[rank],
            type: typeMap[rank],
            hasCrown: rank === 1
          };
        });

      // All users (rank 1-15) for the scrollable list below podium
      const listPlayers = sorted.slice(0, 15).map((u, index) => ({
        rank: index + 1,
        name: u.name,
        email: u.email,
        avatar: u.avatar || null,
        score: formatScore(u)
      }));

      return { topPlayers, listPlayers };
    };

    const tabData = {
      Stars:  getTopData('stars'),
      Time:   getTopData('time'),
      Streak: getTopData('streak'),
      Coins:  getTopData('coins')
    };

    res.json(tabData);
  } catch (error) {
    console.error('Error fetching leaderboard:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Endpoint to update user stats
app.post('/api/users/update', async (req, res) => {
  try {
    const { email, name, stats } = req.body;
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const data = await readData();
    const today = todayStr();
    let userIndex = data.users.findIndex(u => u.email === email);

    if (userIndex === -1) {
      // New user — initialize
      data.users.push({
        email,
        name: name || 'User',
        stars: stats?.stars || 0,
        time: stats?.time || 0,
        streak: stats?.stars ? 1 : 0,
        coins: stats?.coins || 0,
        practices: stats?.practices || 0,
        lastPracticeDate: today
      });
    } else {
      const u = data.users[userIndex];
      if (name) u.name = name;
      if (stats?.avatar) u.avatar = stats.avatar;
      if (stats?.stars) u.stars = (u.stars || 0) + stats.stars;
      if (stats?.time) u.time = (u.time || 0) + stats.time;
      if (stats?.coins) u.coins = (u.coins || 0) + stats.coins;
      if (stats?.practices) u.practices = (u.practices || 0) + stats.practices;

      // Streak: only increment once per day
      if (stats?.practices && stats.practices > 0) {
        if (u.lastPracticeDate !== today) {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          const yStr = yesterday.toISOString().slice(0, 10);

          if (u.lastPracticeDate === yStr) {
            // Consecutive day — increment streak
            u.streak = (u.streak || 0) + 1;
          } else {
            // Streak broken — reset
            u.streak = 1;
          }
          u.lastPracticeDate = today;
        }
        // If same day, no streak change
      }
    }

    await writeData(data);
    res.json({ success: true });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Endpoint to register user (idempotent – only creates if not exists)
app.post('/api/users/register', async (req, res) => {
  try {
    const { email, name, stars, time, coins, streak, practices } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const data = await readData();
    const exists = data.users.find(u => u.email === email);

    if (!exists) {
      const today = todayStr();
      data.users.push({
        email,
        name: name || 'User',
        avatar: req.body.avatar || null,
        stars: stars || 0,
        time: time || 0,
        streak: streak || 0,
        coins: coins || 0,
        practices: practices || 0,
        lastPracticeDate: today
      });
      await writeData(data);
    } else {
      // Update name and avatar if changed
      let changed = false;
      if (name && exists.name !== name) { exists.name = name; changed = true; }
      if (req.body.avatar && exists.avatar !== req.body.avatar) { exists.avatar = req.body.avatar; changed = true; }
      if (changed) {
        await writeData(data);
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error registering user:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
// Admin Endpoint: Get all registered users
app.get('/api/admin/users', async (req, res) => {
  try {
    const data = await readData();
    res.json(data.users || []);
  } catch (error) {
    console.error('Error fetching admin users:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body;
  if (!superadminEmail || !superadminPassword) {
    return res.status(503).json({ error: 'Admin login is not configured' });
  }
  if (email?.toLowerCase() !== superadminEmail || password !== superadminPassword) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  res.json({ success: true });
});

// Admin Endpoint: Update a specific user's membership plan
app.post('/api/admin/update-plan', async (req, res) => {
  try {
    const { email, plan } = req.body;
    if (!email || !plan) {
      return res.status(400).json({ error: 'Email and plan are required' });
    }
    const data = await readData();
    const user = data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (user) {
      user.plan = plan;
      await writeData(data);
      return res.json({ success: true });
    }
    res.status(404).json({ error: 'User not found' });
  } catch (error) {
    console.error('Error updating user plan:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

if (mongoUri) {
  await migrateLocalUsersToMongo();
}

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});

export default app;

