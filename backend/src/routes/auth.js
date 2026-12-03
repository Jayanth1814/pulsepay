const express = require('express');
const bcrypt = require('bcryptjs');
const { db, sanitizeUser } = require('../config/db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

function generateUpiId(fullName, phone) {
  const base = String(fullName)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10) || 'user';
  const suffix = String(phone).slice(-4);
  return `${base}${suffix}@pulsepay`;
}

router.post('/register', async (req, res) => {
  try {
    const { fullName, phone, email, password } = req.body;

    if (!fullName || !phone || !email || !password) {
      return res.status(400).json({ error: 'All fields (fullName, phone, email, password) are required.' });
    }
    if (!/^\d{10}$/.test(String(phone).trim())) {
      return res.status(400).json({ error: 'Phone number must be 10 digits.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existingByEmail = await db.findUserByIdentifier(email);
    const existingByPhone = await db.findUserByIdentifier(phone);
    if (existingByEmail || existingByPhone) {
      return res.status(409).json({ error: 'An account with this email or phone already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const upiId = generateUpiId(fullName, phone);

    const { user, wallet } = await db.createUserWithWallet({
      fullName: fullName.trim(),
      phone: String(phone).trim(),
      email: email.trim().toLowerCase(),
      upiId,
      passwordHash,
    });

    const token = signToken(user);
    return res.status(201).json({
      message: 'Account created successfully',
      token,
      user,
      wallet,
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Failed to create account.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Phone/Email/UPI ID and password are required.' });
    }

    const userRecord = await db.findUserByIdentifier(identifier);
    if (!userRecord) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(password, userRecord.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const user = sanitizeUser(userRecord);
    const wallet = await db.getWalletByUserId(user.id);
    const token = signToken(user);

    return res.json({
      message: 'Login successful',
      token,
      user,
      wallet,
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Failed to sign in.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const userRecord = await db.findUserById(req.user.id);
    if (!userRecord) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const wallet = await db.getWalletByUserId(userRecord.id);
    return res.json({ user: sanitizeUser(userRecord), wallet });
  } catch (err) {
    console.error('Me error:', err);
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

module.exports = router;
