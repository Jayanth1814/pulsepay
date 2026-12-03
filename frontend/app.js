const state = {
  token: localStorage.getItem('pulsepay_token') || null,
  user: null,
  wallet: null,
  transactions: [],
  activeAction: 'deposit',
  activeFilter: 'ALL',
  searchQuery: '',
  hideBalance: false,
  selectedReceiptRef: '',
};

const el = (id) => document.getElementById(id);

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  el('toast-container').appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(Number(amount || 0));
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

function setAuthTab(tab) {
  const isLogin = tab === 'login';
  el('tab-login').classList.toggle('active', isLogin);
  el('tab-register').classList.toggle('active', !isLogin);
  el('login-form').classList.toggle('hidden', !isLogin);
  el('register-form').classList.toggle('hidden', isLogin);
}

function renderWallet() {
  if (!state.user) return;
  el('user-name-display').textContent = state.user.full_name;
  el('user-upi-display').textContent = state.user.upi_id;
  if (!state.wallet) return;
  el('wallet-balance-display').textContent = state.hideBalance
    ? '₹ ••••••'
    : formatINR(state.wallet.balance);
  el('toggle-balance-btn').textContent = state.hideBalance ? 'Show' : 'Hide';
}

function setActionMode(mode) {
  state.activeAction = mode;
  document.querySelectorAll('.action-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.action === mode);
  });

  const isTransfer = mode === 'transfer';
  el('recipient-group').classList.toggle('hidden', !isTransfer);
  el('method-group').classList.toggle('hidden', isTransfer);
  el('recipient-input').required = isTransfer;

  const copy = {
    deposit: ['Deposit Funds', 'Add money to your PulsePay wallet and generate a Transaction ID.', 'Confirm Deposit'],
    credit: ['Credit Account', 'Apply an instant credit to your wallet with a verified Transaction ID.', 'Confirm Credit'],
    transfer: ['Send Money', 'Transfer funds instantly to another PulsePay ID or mobile number.', 'Send Money Now'],
  };
  const [title, subtitle, btnText] = copy[mode];
  el('action-panel-title').textContent = title;
  el('action-panel-subtitle').textContent = subtitle;
  el('action-submit-btn').textContent = btnText;
}

function renderTransactions() {
  const container = el('txn-list');
  if (!state.transactions.length) {
    container.innerHTML = '<p class="empty-state">No transactions found for this filter.</p>';
    return;
  }

  container.innerHTML = state.transactions
    .map((t) => {
      const isOutgoing = t.type === 'TRANSFER' && t.sender_id === state.user.id;
      const sign = isOutgoing ? '-' : '+';
      const cls = isOutgoing ? 'out' : 'in';
      const title =
        t.type === 'TRANSFER'
          ? isOutgoing
            ? `Sent to ${t.receiver?.upi_id || 'Recipient'}`
            : `Received from ${t.sender?.upi_id || 'Sender'}`
          : t.type === 'DEPOSIT'
          ? `Deposit (${t.payment_method})`
          : `Credit (${t.payment_method})`;

      const dateStr = new Date(t.created_at).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });

      return `
        <div class="txn-item" data-ref="${t.transaction_ref}">
          <div>
            <div class="txn-title">${title}</div>
            <div class="txn-meta mono">${t.transaction_ref} • ${dateStr}</div>
          </div>
          <div class="txn-amount ${cls}">${sign}${formatINR(t.amount)}</div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('.txn-item').forEach((item) => {
    item.addEventListener('click', () => {
      const txn = state.transactions.find((t) => t.transaction_ref === item.dataset.ref);
      if (txn) openReceipt(txn);
    });
  });
}

function openReceipt(txn) {
  state.selectedReceiptRef = txn.transaction_ref;
  el('receipt-amount').textContent = formatINR(txn.amount);
  el('receipt-type').textContent = `${txn.type} TRANSACTION`;
  el('receipt-ref').textContent = txn.transaction_ref;
  el('receipt-method').textContent = txn.payment_method || 'PulsePay Wallet';
  el('receipt-date').textContent = new Date(txn.created_at).toLocaleString('en-IN');
  el('receipt-note').textContent = txn.note || '—';
  el('receipt-modal').classList.remove('hidden');
}

async function loadTransactions() {
  const params = new URLSearchParams();
  if (state.activeFilter !== 'ALL') params.set('type', state.activeFilter);
  if (state.searchQuery) params.set('search', state.searchQuery);
  const { transactions } = await api(`/api/wallet/transactions?${params.toString()}`);
  state.transactions = transactions;
  renderTransactions();
}

async function enterDashboard() {
  el('auth-view').classList.add('hidden');
  el('dashboard-view').classList.remove('hidden');
  renderWallet();

  const health = await api('/api/health').catch(() => ({ mode: 'demo-json' }));
  el('mode-badge').textContent = health.mode === 'supabase' ? 'Supabase Live' : 'Demo Store';

  await loadTransactions();
}

function logout() {
  state.token = null;
  state.user = null;
  state.wallet = null;
  localStorage.removeItem('pulsepay_token');
  el('dashboard-view').classList.add('hidden');
  el('auth-view').classList.remove('hidden');
}

// Event Listeners
el('tab-login').addEventListener('click', () => setAuthTab('login'));
el('tab-register').addEventListener('click', () => setAuthTab('register'));

el('fill-demo-btn').addEventListener('click', () => {
  el('login-identifier').value = 'aarav@pulsepay';
  el('login-password').value = 'Demo@123';
});

el('fill-recipient-btn').addEventListener('click', () => {
  el('recipient-input').value = 'priya@pulsepay';
});

el('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: el('login-identifier').value,
        password: el('login-password').value,
      }),
    });
    state.token = data.token;
    state.user = data.user;
    state.wallet = data.wallet;
    localStorage.setItem('pulsepay_token', data.token);
    showToast('Signed in successfully');
    await enterDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

el('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: el('reg-name').value,
        phone: el('reg-phone').value,
        email: el('reg-email').value,
        password: el('reg-password').value,
      }),
    });
    state.token = data.token;
    state.user = data.user;
    state.wallet = data.wallet;
    localStorage.setItem('pulsepay_token', data.token);
    showToast(`Account created! Your ID is ${data.user.upi_id}`);
    await enterDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
});

el('logout-btn').addEventListener('click', logout);

el('toggle-balance-btn').addEventListener('click', () => {
  state.hideBalance = !state.hideBalance;
  renderWallet();
});

el('copy-upi-btn').addEventListener('click', async () => {
  if (!state.user) return;
  await navigator.clipboard.writeText(state.user.upi_id);
  showToast('PulsePay ID copied to clipboard');
});

document.querySelectorAll('.action-pill').forEach((btn) => {
  btn.addEventListener('click', () => setActionMode(btn.dataset.action));
});

document.querySelectorAll('.chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    el('amount-input').value = btn.dataset.amount;
  });
});

el('wallet-action-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const amount = Number(el('amount-input').value);
  const note = el('note-input').value.trim();

  try {
    let endpoint = `/api/wallet/${state.activeAction}`;
    const payload = { amount, note };

    if (state.activeAction === 'transfer') {
      payload.recipientIdentifier = el('recipient-input').value.trim();
    } else {
      payload.paymentMethod = el('method-select').value;
    }

    const data = await api(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    state.wallet = data.wallet;
    renderWallet();
    el('wallet-action-form').reset();
    showToast(`${data.message} (${data.transaction.transaction_ref})`);
    await loadTransactions();
    openReceipt(data.transaction);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    state.activeFilter = btn.dataset.filter;
    document.querySelectorAll('.filter-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    await loadTransactions();
  });
});

el('txn-search-input').addEventListener('input', async (e) => {
  state.searchQuery = e.target.value;
  await loadTransactions();
});

el('close-modal-btn').addEventListener('click', () => {
  el('receipt-modal').classList.add('hidden');
});

el('copy-txn-btn').addEventListener('click', async () => {
  if (!state.selectedReceiptRef) return;
  await navigator.clipboard.writeText(state.selectedReceiptRef);
  showToast('Transaction ID copied');
});

// Boot
(async function init() {
  if (!state.token) return;
  try {
    const data = await api('/api/auth/me');
    state.user = data.user;
    state.wallet = data.wallet;
    await enterDashboard();
  } catch {
    logout();
  }
})();
