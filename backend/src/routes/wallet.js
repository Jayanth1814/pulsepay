const express = require('express');
const crypto = require('crypto');
const { db } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function generateTransactionRef() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TXN${datePart}${randomPart}`;
}

function parsePositiveAmount(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Number(num.toFixed(2));
}

async function handleFundAddition(req, res, type) {
  try {
    const amount = parsePositiveAmount(req.body.amount);
    if (!amount || amount > 100000) {
      return res.status(400).json({ error: 'Amount must be between 1 and 100,000.' });
    }

    const wallet = await db.getWalletByUserId(req.user.id);
    if (!wallet) {
      return res.status(404).json({ error: 'Wallet not found.' });
    }

    const newBalance = Number(wallet.balance) + amount;
    const updatedWallet = await db.updateWalletBalance(req.user.id, newBalance);

    const transaction = await db.createTransaction({
      transactionRef: generateTransactionRef(),
      senderId: null,
      receiverId: req.user.id,
      type,
      amount,
      paymentMethod: req.body.paymentMethod || (type === 'DEPOSIT' ? 'Bank Account' : 'Wallet Credit'),
      status: 'SUCCESS',
      note: req.body.note || (type === 'DEPOSIT' ? 'Added funds to wallet' : 'Account credit'),
    });

    return res.status(201).json({
      message: `${type === 'DEPOSIT' ? 'Deposit' : 'Credit'} successful`,
      wallet: updatedWallet,
      transaction,
    });
  } catch (err) {
    console.error(`${type} error:`, err);
    return res.status(500).json({ error: `Failed to process ${type.toLowerCase()}.` });
  }
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const wallet = await db.getWalletByUserId(req.user.id);
    if (!wallet) {
      return res.status(404).json({ error: 'Wallet not found.' });
    }
    return res.json({ wallet });
  } catch (err) {
    console.error('Get wallet error:', err);
    return res.status(500).json({ error: 'Failed to load wallet.' });
  }
});

router.post('/deposit', requireAuth, (req, res) => handleFundAddition(req, res, 'DEPOSIT'));
router.post('/credit', requireAuth, (req, res) => handleFundAddition(req, res, 'CREDIT'));

router.post('/transfer', requireAuth, async (req, res) => {
  try {
    const { recipientIdentifier, amount: rawAmount, note } = req.body;
    const amount = parsePositiveAmount(rawAmount);

    if (!recipientIdentifier || !amount) {
      return res.status(400).json({ error: 'Recipient (UPI ID or phone) and a valid amount are required.' });
    }

    const recipient = await db.findUserByIdentifier(recipientIdentifier);
    if (!recipient) {
      return res.status(404).json({ error: 'Recipient not found. Try priya@pulsepay or 9123456780.' });
    }
    if (recipient.id === req.user.id) {
      return res.status(400).json({ error: 'You cannot transfer money to your own account.' });
    }

    const senderWallet = await db.getWalletByUserId(req.user.id);
    const recipientWallet = await db.getWalletByUserId(recipient.id);
    if (!senderWallet || !recipientWallet) {
      return res.status(404).json({ error: 'Wallet record missing.' });
    }
    if (Number(senderWallet.balance) < amount) {
      return res.status(400).json({ error: 'Insufficient wallet balance.' });
    }

    const updatedSenderWallet = await db.updateWalletBalance(
      req.user.id,
      Number(senderWallet.balance) - amount
    );
    await db.updateWalletBalance(recipient.id, Number(recipientWallet.balance) + amount);

    const transaction = await db.createTransaction({
      transactionRef: generateTransactionRef(),
      senderId: req.user.id,
      receiverId: recipient.id,
      type: 'TRANSFER',
      amount,
      paymentMethod: 'PulsePay UPI',
      status: 'SUCCESS',
      note: note || `Transfer to ${recipient.upi_id}`,
    });

    return res.status(201).json({
      message: 'Transfer successful',
      wallet: updatedSenderWallet,
      transaction,
    });
  } catch (err) {
    console.error('Transfer error:', err);
    return res.status(500).json({ error: 'Failed to process transfer.' });
  }
});

router.get('/transactions', requireAuth, async (req, res) => {
  try {
    const { type, search } = req.query;
    const transactions = await db.getTransactionsForUser(req.user.id, { type, search });
    return res.json({ transactions });
  } catch (err) {
    console.error('Transactions error:', err);
    return res.status(500).json({ error: 'Failed to load transactions.' });
  }
});

router.get('/transactions/:ref', requireAuth, async (req, res) => {
  try {
    const transaction = await db.getTransactionByRef(req.user.id, req.params.ref);
    if (!transaction) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    return res.json({ transaction });
  } catch (err) {
    console.error('Transaction detail error:', err);
    return res.status(500).json({ error: 'Failed to load transaction.' });
  }
});

module.exports = router;
