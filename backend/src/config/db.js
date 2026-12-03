const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const isPlaceholder =
  !supabaseUrl ||
  !supabaseKey ||
  supabaseUrl.includes('your-project-id') ||
  supabaseKey.includes('your-supabase');

const useDemoMode = process.env.DEMO_MODE === 'true' || isPlaceholder;
const supabase = !useDemoMode ? createClient(supabaseUrl, supabaseKey) : null;

const DEMO_DB_PATH = path.join(__dirname, '..', '..', 'data', 'demo-db.json');

function ensureDemoDb() {
  const dir = path.dirname(DEMO_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(DEMO_DB_PATH)) {
    const now = new Date().toISOString();
    const demoPassHash = bcrypt.hashSync('Demo@123', 10);
    const user1Id = crypto.randomUUID();
    const user2Id = crypto.randomUUID();

    const seed = {
      users: [
        {
          id: user1Id,
          full_name: 'Aarav Sharma',
          phone: '9876543210',
          email: 'aarav@example.com',
          upi_id: 'aarav@pulsepay',
          password_hash: demoPassHash,
          created_at: now,
        },
        {
          id: user2Id,
          full_name: 'Priya Nair',
          phone: '9123456780',
          email: 'priya@example.com',
          upi_id: 'priya@pulsepay',
          password_hash: demoPassHash,
          created_at: now,
        },
      ],
      wallets: [
        { id: crypto.randomUUID(), user_id: user1Id, balance: 12500.0, currency: 'INR', updated_at: now },
        { id: crypto.randomUUID(), user_id: user2Id, balance: 8400.0, currency: 'INR', updated_at: now },
      ],
      transactions: [
        {
          id: crypto.randomUUID(),
          transaction_ref: 'TXN202612030001',
          sender_id: null,
          receiver_id: user1Id,
          type: 'DEPOSIT',
          amount: 10000.0,
          payment_method: 'HDFC Bank ••4821',
          status: 'SUCCESS',
          note: 'Initial wallet deposit',
          created_at: now,
        },
        {
          id: crypto.randomUUID(),
          transaction_ref: 'TXN202612030002',
          sender_id: null,
          receiver_id: user1Id,
          type: 'CREDIT',
          amount: 2500.0,
          payment_method: 'PulsePay Rewards',
          status: 'SUCCESS',
          note: 'Welcome cashback credit',
          created_at: now,
        },
      ],
    };
    fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(seed, null, 2));
  }
}

function readDemoDb() {
  ensureDemoDb();
  return JSON.parse(fs.readFileSync(DEMO_DB_PATH, 'utf8'));
}

function writeDemoDb(data) {
  fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(data, null, 2));
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

const db = {
  isDemoMode: () => useDemoMode,

  async findUserByIdentifier(identifier) {
    const clean = String(identifier).trim().toLowerCase();
    if (useDemoMode) {
      const store = readDemoDb();
      return (
        store.users.find(
          (u) =>
            u.email.toLowerCase() === clean ||
            u.phone === clean ||
            u.upi_id.toLowerCase() === clean
        ) || null
      );
    }

    const { data, error } = await supabase
      .from('users')
      .select('*')
      .or(`email.eq.${clean},phone.eq.${clean},upi_id.eq.${clean}`)
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async findUserById(id) {
    if (useDemoMode) {
      const store = readDemoDb();
      return store.users.find((u) => u.id === id) || null;
    }

    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async createUserWithWallet({ fullName, phone, email, upiId, passwordHash }) {
    const now = new Date().toISOString();
    if (useDemoMode) {
      const store = readDemoDb();
      const user = {
        id: crypto.randomUUID(),
        full_name: fullName,
        phone,
        email: email.toLowerCase(),
        upi_id: upiId.toLowerCase(),
        password_hash: passwordHash,
        created_at: now,
      };
      const wallet = {
        id: crypto.randomUUID(),
        user_id: user.id,
        balance: 0.0,
        currency: 'INR',
        updated_at: now,
      };
      store.users.push(user);
      store.wallets.push(wallet);
      writeDemoDb(store);
      return { user: sanitizeUser(user), wallet };
    }

    const { data: user, error: userErr } = await supabase
      .from('users')
      .insert({
        full_name: fullName,
        phone,
        email: email.toLowerCase(),
        upi_id: upiId.toLowerCase(),
        password_hash: passwordHash,
      })
      .select('id, full_name, phone, email, upi_id, created_at')
      .single();

    if (userErr) throw userErr;

    const { data: wallet, error: walletErr } = await supabase
      .from('wallets')
      .insert({ user_id: user.id, balance: 0.0, currency: 'INR' })
      .select('*')
      .single();

    if (walletErr) throw walletErr;
    return { user, wallet };
  },

  async getWalletByUserId(userId) {
    if (useDemoMode) {
      const store = readDemoDb();
      return store.wallets.find((w) => w.user_id === userId) || null;
    }

    const { data, error } = await supabase
      .from('wallets')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (data) return data;

    const { data: created, error: createErr } = await supabase
      .from('wallets')
      .insert({ user_id: userId, balance: 0.0, currency: 'INR' })
      .select('*')
      .single();

    if (createErr) throw createErr;
    return created;
  },

  async updateWalletBalance(userId, newBalance) {
    const rounded = Number(Number(newBalance).toFixed(2));
    const now = new Date().toISOString();

    if (useDemoMode) {
      const store = readDemoDb();
      const wallet = store.wallets.find((w) => w.user_id === userId);
      if (!wallet) throw new Error('Wallet not found');
      wallet.balance = rounded;
      wallet.updated_at = now;
      writeDemoDb(store);
      return wallet;
    }

    const { data, error } = await supabase
      .from('wallets')
      .update({ balance: rounded, updated_at: now })
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error) throw error;
    return data;
  },

  async createTransaction({ transactionRef, senderId, receiverId, type, amount, paymentMethod, status, note }) {
    const now = new Date().toISOString();
    const record = {
      id: crypto.randomUUID(),
      transaction_ref: transactionRef,
      sender_id: senderId || null,
      receiver_id: receiverId || null,
      type,
      amount: Number(Number(amount).toFixed(2)),
      payment_method: paymentMethod || 'WALLET',
      status: status || 'SUCCESS',
      note: note || '',
      created_at: now,
    };

    if (useDemoMode) {
      const store = readDemoDb();
      store.transactions.unshift(record);
      writeDemoDb(store);
      return record;
    }

    const { data, error } = await supabase
      .from('transactions')
      .insert({
        transaction_ref: record.transaction_ref,
        sender_id: record.sender_id,
        receiver_id: record.receiver_id,
        type: record.type,
        amount: record.amount,
        payment_method: record.payment_method,
        status: record.status,
        note: record.note,
      })
      .select('*')
      .single();

    if (error) throw error;
    return data;
  },

  async getTransactionsForUser(userId, { type, search } = {}) {
    if (useDemoMode) {
      const store = readDemoDb();
      const userMap = new Map(store.users.map((u) => [u.id, sanitizeUser(u)]));
      let list = store.transactions
        .filter((t) => t.sender_id === userId || t.receiver_id === userId)
        .map((t) => ({
          ...t,
          sender: t.sender_id ? userMap.get(t.sender_id) || null : null,
          receiver: t.receiver_id ? userMap.get(t.receiver_id) || null : null,
        }));

      if (type && type !== 'ALL') {
        list = list.filter((t) => t.type === type);
      }
      if (search) {
        const q = search.trim().toLowerCase();
        list = list.filter(
          (t) =>
            t.transaction_ref.toLowerCase().includes(q) ||
            (t.note && t.note.toLowerCase().includes(q)) ||
            (t.payment_method && t.payment_method.toLowerCase().includes(q))
        );
      }
      return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    let query = supabase
      .from('transactions')
      .select(
        `*,
         sender:users!transactions_sender_id_fkey(id, full_name, phone, upi_id),
         receiver:users!transactions_receiver_id_fkey(id, full_name, phone, upi_id)`
      )
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
      .order('created_at', { ascending: false });

    if (type && type !== 'ALL') {
      query = query.eq('type', type);
    }

    const { data, error } = await query;
    if (error) throw error;

    if (search) {
      const q = search.trim().toLowerCase();
      return data.filter(
        (t) =>
          t.transaction_ref.toLowerCase().includes(q) ||
          (t.note && t.note.toLowerCase().includes(q)) ||
          (t.payment_method && t.payment_method.toLowerCase().includes(q))
      );
    }
    return data;
  },

  async getTransactionByRef(userId, ref) {
    const list = await this.getTransactionsForUser(userId);
    return list.find((t) => t.transaction_ref === ref) || null;
  },
};

module.exports = { db, sanitizeUser };
