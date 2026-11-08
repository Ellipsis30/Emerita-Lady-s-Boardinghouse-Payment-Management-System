/* ────────────────────────── Constants ──────────────────────────────── */
    const hostName = (window.location.hostname && window.location.hostname !== '') ? window.location.hostname : 'localhost';
    const BASE = (window.location.port === '5000' || window.location.origin.includes(':5000')) 
      ? window.location.origin 
      : `${window.location.protocol === 'https:' ? 'https:' : 'http:'}//${hostName}:5000`;
    const $ = id => document.getElementById(id);

    /* ────────────────────────── Navigation & Modals ────────────────────── */
    function selectNav(item) {
      closeSectionModal();
      document.querySelectorAll('.sidebar-link, .side-item').forEach(el => el.classList.remove('active'));
      const btn = $('nav-' + item);
      if (btn) btn.classList.add('active');
    }

    function openSectionModal(paneId, title, tag) {
      const pageMap = {
        'pane-statement': 'billing-statement.html',
        'pane-billing': 'billing-statement.html',
        'pane-qr': 'pay-now.html',
        'pane-pay': 'pay-now.html',
        'pane-receipts': 'receipts.html',
        'pane-lease': 'unit-lease.html',
        'pane-reservation': 'reservation.html',
        'pane-notifications': 'notifications.html',
        'pane-profile': 'profile.html'
      };

      if (!$('section-modal')) {
        if (pageMap[paneId]) {
          window.location.href = pageMap[paneId];
        }
        return;
      }

      document.querySelectorAll('.modal-pane').forEach(p => p.style.display = 'none');
      const pane = $(paneId);
      if (pane) pane.style.display = 'block';
      if (title && $('modal-title')) $('modal-title').textContent = title;
      if (tag && $('modal-tag')) $('modal-tag').textContent = tag;
      $('section-modal').classList.add('show');

      // Update side nav active state
      document.querySelectorAll('.sidebar-link, .side-item').forEach(el => el.classList.remove('active'));
      const token = getToken();
      if (paneId === 'pane-statement') {
        $('nav-billing')?.classList.add('active');
        if (token) loadStatement(token);
      }
      else if (paneId === 'pane-qr' || paneId === 'pane-pay') {
        $('nav-pay')?.classList.add('active');
        handlePaymentTypeChanged();
      }
      else if (paneId === 'pane-receipts') {
        $('nav-receipts')?.classList.add('active');
        if (token) loadReceipts(token);
      }
      else if (paneId === 'pane-lease') {
        $('nav-lease')?.classList.add('active');
        if (token) loadLease(token);
      }
      else if (paneId === 'pane-reservation') {
        $('nav-reservation')?.classList.add('active');
        if (token) loadAvailableUnits(token);
      }
      else if (paneId === 'pane-profile') {
        $('nav-profile')?.classList.add('active');
        if (token) loadProfile(token);
      }
    }

    function closeSectionModal() {
      const modal = $('section-modal');
      if (modal) modal.classList.remove('show');
      document.querySelectorAll('.sidebar-link, .side-item').forEach(el => el.classList.remove('active'));
      $('nav-dashboard')?.classList.add('active');
    }

    function handleBackdropClick(e) {
      if ($('section-modal') && e.target === $('section-modal')) {
        closeSectionModal();
      }
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSectionModal();
      }
    });

    /* ────────────────────────── Toast helper ───────────────────────────── */
    function showToast(msg, duration = 3000) {
      const t = $('toast');
      t.textContent = msg;
      t.classList.add('show');
      setTimeout(() => t.classList.remove('show'), duration);
    }

    /* ────────────────────────── Auth gate ──────────────────────────────── */
    const gate = $('auth-gate');

    function getToken() {
      return localStorage.getItem('tenant_token') || null;
    }

    function initDashboard(token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const name = payload.firstName
          ? `${payload.firstName} ${payload.lastName || ''}`.trim()
          : payload.email || 'Tenant';
        const initials = name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
        const nameEl = $('tenant-display-name');
        if (nameEl) nameEl.textContent = name;
        const initEl = $('avatar-initials');
        if (initEl) initEl.textContent = initials;
      } catch {
        const nameEl = $('tenant-display-name');
        if (nameEl) nameEl.textContent = 'Tenant';
        const initEl = $('avatar-initials');
        if (initEl) initEl.textContent = 'T';
      }

      if (gate) gate.style.display = 'none';
      fetchPaymentTypes(token);
      loadCutoff(token);
      loadDueAlert(token);
      loadBilling(token);
      loadStatement(token);
      loadReceipts(token);
      loadNotifications(token);
      loadProfile(token);
      loadLease(token);
      loadAvailableUnits(token);

      // Pay Now page: load the landlady's uploaded QR codes and prefill from the URL.
      if ($('flow-digital-qr')) {
        const params = new URLSearchParams(window.location.search);
        const type = params.get('type');
        const select = $('qr-payment-type');
        if (type && select) select.value = type;
        handlePaymentTypeChanged();
        switchQrSource('gcash');
        fetchLandladyQrSettings();
        const ref = params.get('ref');
        const refInput = $('pay-reference-input');
        if (ref && refInput) refInput.value = ref;
      }

      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('payment') === 'success') {
        const paidRef = urlParams.get('ref') || '';
        showToast('✓ Payment completed and verified successfully!' + (paidRef ? ' (' + paidRef + ')' : ''), 5000);
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }

    /* ────────────────────────── T-012: Cut-off notice ──────────────────── */
    async function loadCutoff(token) {
      const banner = $('cutoff-banner');
      if (!banner) return;
      try {
        const res = await fetch(`${BASE}/api/tenant/cutoff`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) { forceLogout(); return; }
        let data = res.ok ? await res.json() : null;

        if (!data || !data.show) {
          banner.classList.remove('show');
          banner.style.display = 'none';
          return;
        }

        banner.classList.add('show');
        banner.style.display = 'flex';
        if ($('cutoff-title')) $('cutoff-title').textContent = 'Unpaid bill: service cut-off notice';
        if ($('cutoff-sub')) $('cutoff-sub').textContent = data.cutOffDate
          ? `Cut-off date: ${fmtDate(data.cutOffDate)} · ${data.daysLeft < 0 ? `${Math.abs(data.daysLeft)} day(s) past cut-off` : `${data.daysLeft} day(s) left`}`
          : (data.message || 'Your bill remains unpaid. Please pay to avoid service cut-off.');
        if ($('cutoff-amount')) $('cutoff-amount').textContent = data.amountDue != null
          ? `Amount due: ₱${Number(data.amountDue).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
          : 'Amount due: ₱1,800.00';

        localStorage.setItem('tenant_cutoff_notice', JSON.stringify(data));
        syncStatsWithCutoff(data);
      } catch (err) {
        console.error('[CUTOFF ERROR]', err);
        banner.classList.remove('show');
        banner.style.display = 'none';
      }
    }

    function syncStatsWithCutoff(cutoffData) {
      if (!cutoffData) return;
      const daysLeftVal = cutoffData.daysLeft;
      const daysEl = $('stat-days');
      if (daysEl) {
        daysEl.textContent = daysLeftVal == null ? '—' : daysLeftVal < 0 ? `${Math.abs(daysLeftVal)} overdue` : daysLeftVal;
        daysEl.className = `stat-value ${daysLeftVal == null ? '' : daysLeftVal < 0 || daysLeftVal <= 1 ? 'red' : 'indigo'}`;
      }
      const amountEl = $('stat-amount');
      if (amountEl) {
        amountEl.textContent = cutoffData.amountDue != null
          ? `₱${Number(cutoffData.amountDue).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
          : '—';
      }
      const dueDateEl = $('stat-due-date');
      if (dueDateEl) {
        dueDateEl.textContent = cutoffData.dueDate
          ? fmtDate(cutoffData.dueDate)
          : cutoffData.cutOffDate ? fmtDate(cutoffData.cutOffDate) : '—';
      }
    }

    /* ────────────────────────── T-009: Due-date stats ─────────────────── */
    async function loadDueAlert(token) {
      try {
        const res = await fetch(`${BASE}/api/tenant/alerts/due-date`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 401) {
          showToast('Session expired or revoked. Please log in again.');
          forceLogout();
          return;
        }

        let data = res.ok ? await res.json() : null;
        if (!data) return;
        renderAlert(data);
        renderStats(data);
      } catch (err) {
        console.error('[DUE ALERT ERROR]', err);
      }
    }

    function renderAlert({ show, isPaid, urgency, daysLeft, dueDate, amountDue }) {
      const banner = $('due-alert');
      if (!banner) return;

      const isDismissedForSession = sessionStorage.getItem('dismissed_due_alert') === 'true';

      if (!show || isPaid || isDismissedForSession) {
        banner.style.display = 'none';
        banner.classList.remove('show');
        const isCutoffActive = $('cutoff-banner')?.classList.contains('show') && $('cutoff-banner')?.style.display !== 'none';
        if (isPaid && !isCutoffActive) {
          const statDays = $('stat-days');
          if (statDays) {
            statDays.textContent = '✓ Paid';
            statDays.className   = 'stat-value green';
          }
          localStorage.removeItem('tenant_cutoff_notice');
        }
        return;
      }

      banner.style.display = 'flex';
      const bellBadge = $('bell-badge');
      if (bellBadge) {
        bellBadge.style.display = 'flex';
        bellBadge.textContent = '!';
      }
      const isOverdue = urgency === 'overdue' || (daysLeft !== null && daysLeft < 0);
      const isCritical = urgency === 'critical' || daysLeft === 0;

      let urgencyClass = 'approaching';
      if (isOverdue) urgencyClass = 'overdue';
      else if (isCritical) urgencyClass = 'critical';

      banner.className = `due-alert show ${urgencyClass}`;

      if ($('alert-icon')) {
        $('alert-icon').innerHTML = (isOverdue || isCritical)
          ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
             </svg>`
          : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
             </svg>`;
      }

      if ($('alert-title')) {
        $('alert-title').textContent = isOverdue
          ? '⚠ Rent Overdue!'
          : isCritical
            ? '🚨 Rent Due Today!'
            : '🔔 Rent Due Soon';
      }

      if ($('alert-sub')) {
        $('alert-sub').textContent = isOverdue
          ? `Your rent was due on ${fmtDate(dueDate)} — ${Math.abs(daysLeft)} day(s) overdue.`
          : isCritical
            ? `Your rent is due TODAY (${fmtDate(dueDate)}).`
            : `Your rent is due in ${daysLeft} day(s) on ${fmtDate(dueDate)}.`;
      }

      if ($('alert-amount')) {
        $('alert-amount').textContent = amountDue != null
          ? `Amount due: ₱${amountDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
          : '';
      }
    }

    function renderStats({ show, isPaid, daysLeft, dueDate, amountDue }) {
      const banner = $('cutoff-banner');
      const isCutoffActive = banner && banner.classList.contains('show') && banner.style.display !== 'none';

      // If cut-off banner is active, the stats strip MUST reflect the unpaid cut-off notice!
      if (isCutoffActive) {
        const savedCutoff = localStorage.getItem('tenant_cutoff_notice');
        if (savedCutoff) {
          try {
            syncStatsWithCutoff(JSON.parse(savedCutoff));
            return;
          } catch (_) {}
        }
        return;
      }

      const daysEl = $('stat-days');
      if (!daysEl) return;
      if (isPaid) {
        daysEl.textContent = '✓ Paid';
        daysEl.className   = 'stat-value green';
      } else if (daysLeft === null) {
        daysEl.textContent = '—';
        daysEl.className   = 'stat-value';
      } else {
        daysEl.textContent = daysLeft < 0 ? `${Math.abs(daysLeft)} overdue` : daysLeft;
        daysEl.className   = `stat-value ${daysLeft < 0 ? 'red' : daysLeft <= 1 ? 'red' : daysLeft <= 3 ? 'indigo' : 'green'}`;
      }

      if ($('stat-amount')) {
        $('stat-amount').textContent = amountDue != null
          ? `₱${amountDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
          : isPaid ? '₱0.00' : '—';
      }

      if ($('stat-due-date')) {
        $('stat-due-date').textContent = dueDate ? fmtDate(dueDate) : '—';
      }
    }

    /* ────────────────── T-010: Detailed Billing & Penalties ─────────────── */
    async function loadBilling(token) {
      const el = $('billing-detail');
      if (!el) return;
      try {
        const res = await fetch(`${BASE}/api/tenant/billing`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 404) {
          el.innerHTML = `<div style="text-align:center;padding:24px 0;color:var(--muted);font-size:14px;">
            No billing breakdown yet.</div>`;
          return;
        }

        if (!res.ok) {
          throw new Error('Failed to load billing');
        }

        const b = await res.json();
        renderBillingDetail(b);
      } catch (err) {
        console.error('[BILLING ERROR]', err);
        if (el) {
          el.innerHTML = `<div style="text-align:center;padding:24px 0;color:var(--muted);font-size:14px;">
            Could not load billing breakdown. Make sure the server is running.</div>`;
        }
      }
    }

    function renderBillingDetail(bill) {
      const el = $('billing-detail');
      if (!el) return;
      const isPastGrace = bill.graceStatus === 'past grace period';
      const statusBadge = bill.status === 'overdue' ? 'badge overdue' : 'badge unpaid';

      let utilRows = '';
      if (bill.utilityCharges && bill.utilityCharges.length > 0) {
        utilRows = bill.utilityCharges.map(u => `
          <span class="util-pill">
            <span>${u.name || 'Utility'}:</span>
            <strong>₱${(u.amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</strong>
          </span>
        `).join('');
      } else {
        utilRows = '<span style="color:var(--muted);font-size:13px;">No utility charges</span>';
      }

      el.innerHTML = `
        <div class="billing-row">
          <span class="billing-label">Billing Month</span>
          <span class="billing-val">${bill.billingMonth || 'Current Cycle'}</span>
        </div>
        <div class="billing-row">
          <span class="billing-label">Status</span>
          <span class="billing-val"><span class="${statusBadge}">${bill.status ? bill.status.toUpperCase() : 'PENDING'}</span></span>
        </div>
        <div class="billing-row">
          <span class="billing-label">Due Date</span>
          <span class="billing-val">${fmtDate(bill.dueDate)}</span>
        </div>
        <div class="billing-row">
          <span class="billing-label">Base Rent</span>
          <span class="billing-val">₱${bill.rentAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span>
        </div>
        <div class="billing-row" style="flex-direction:column;align-items:flex-start;gap:6px;">
          <div style="display:flex;justify-content:space-between;width:100%;">
            <span class="billing-label">Utility Charges</span>
            <span class="billing-val">₱${bill.utilitiesTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span>
          </div>
          <div>${utilRows}</div>
        </div>
        <div class="billing-row">
          <span class="billing-label">Grace Period Status</span>
          <span class="billing-val">
            <span class="badge ${isPastGrace ? 'overdue' : 'approaching'}">
              ${isPastGrace ? 'Past Grace Period' : 'Within Grace Period'} (${bill.gracePeriodDays} days allowed)
            </span>
          </span>
        </div>
        <div class="billing-row">
          <span class="billing-label">Dynamic Penalty (${bill.daysLate} day(s) late @ ₱${bill.penaltyPerDay}/day)</span>
          <span class="billing-val" style="color:${bill.penalty > 0 ? 'var(--red)' : 'var(--text)'}">
            ${bill.penalty > 0 ? `+ ₱${bill.penalty.toLocaleString('en-PH', { minimumFractionDigits: 2 })}` : '₱0.00'}
          </span>
        </div>
        <div class="billing-row" style="background:#f8fafc;margin:8px -20px -20px -20px;padding:16px 20px;border-top:2px solid var(--border);border-radius:0 0 12px 12px;">
          <span class="billing-label" style="font-size:15px;font-weight:700;color:var(--text);">Total Amount Due</span>
          <span class="billing-val" style="font-size:18px;color:var(--indigo);font-weight:800;">
            ₱${bill.totalDue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
          </span>
        </div>
      `;
    }

    /* ────────────────────────── T-021: Receipt history ────────────────── */
    let receiptPage = 1;
    let receiptPages = 1;

    $('receipt-apply')?.addEventListener('click', () => loadReceipts(getToken(), 1));
    $('receipt-clear')?.addEventListener('click', () => {
      if ($('receipt-month')) $('receipt-month').value = '';
      if ($('receipt-year')) $('receipt-year').value = '';
      loadReceipts(getToken(), 1);
    });
    $('receipt-previous')?.addEventListener('click', () => loadReceipts(getToken(), receiptPage - 1));
    $('receipt-next')?.addEventListener('click', () => loadReceipts(getToken(), receiptPage + 1));
    $('receipt-list')?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-receipt-id]');
      if (button) loadReceiptDetail(button.dataset.receiptId, getToken());
    });
    $('receipt-close')?.addEventListener('click', () => $('receipt-dialog')?.close());

    async function loadReceipts(token, page = 1) {
      if (!token) return;
      const listEl = $('receipt-list');
      if (!listEl) return;
      const params = new URLSearchParams({ page: String(Math.max(1, page)), limit: '10' });
      const month = $('receipt-month')?.value || '';
      const year = $('receipt-year')?.value?.trim() || '';
      if (month) params.set('month', month);
      if (year) params.set('year', year);
      listEl.innerHTML = '<div style="padding:20px 0;color:var(--muted);font-size:13px;">Loading receipts…</div>';

      try {
        const res = await fetch(`${BASE}/api/tenant/receipts?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) { forceLogout(); return; }
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Could not load receipts.');
        receiptPage = data.pagination.page;
        receiptPages = Math.max(1, data.pagination.pages);
        renderReceipts(data.payments || []);
        $('receipt-page-label').textContent = `Page ${receiptPage} of ${receiptPages}`;
        $('receipt-previous').disabled = receiptPage <= 1;
        $('receipt-next').disabled = receiptPage >= receiptPages;
      } catch (err) {
        console.warn('[RECEIPTS] Could not load receipts:', err.message);
        receiptPage = 1;
        receiptPages = 1;
        renderReceipts([]);
        $('receipt-page-label').textContent = 'Page 1 of 1';
        $('receipt-previous').disabled = true;
        $('receipt-next').disabled = true;
      }
    }

    function renderReceipts(payments) {
      if (!payments || !payments.length) {
        $('receipt-list').innerHTML = '<div style="padding:20px 0;color:var(--muted);font-size:13px;">No approved receipts yet.</div>';
        return;
      }
      $('receipt-list').innerHTML = payments.map((payment) => {
        const date = payment.paymentDate || payment.paidAt || payment.createdAt;
        const reference = payment.receiptNumber || payment.referenceNumber || 'Receipt';
        const amount = Number(payment.amount || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });
        const methodIcon = (payment.method || '').toLowerCase() === 'cash' ? '💵' : '📲';
        const methodLabel = (payment.method || '').toLowerCase() === 'cash' ? 'Cash' : 'GCash / Maya';
        return `<div class="receipt-row"><div class="receipt-main"><div class="receipt-title">${escapeHtml(reference)}</div><div class="receipt-meta">${fmtDate(date)} · ${methodIcon} ${methodLabel} · Approved</div></div><div class="receipt-amount">${amount}</div><button class="receipt-button" type="button" data-receipt-id="${escapeHtml(payment._id || payment.referenceNumber)}">View receipt</button></div>`;
      }).join('');
    }

    async function loadReceiptDetail(paymentId, token) {
      let receipt = null;
      try {
        if (token && paymentId) {
          const res = await fetch(`${BASE}/api/tenant/receipts/${encodeURIComponent(paymentId)}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.status === 401) { forceLogout(); return; }
          if (res.ok) {
            const data = await res.json();
            receipt = data.receipt;
          }
        }
      } catch (err) {
        console.warn('[RECEIPT FETCH ERROR]', err);
      }

      if (!receipt) {
        showToast('Could not load this receipt.');
        return;
      }

      const billing = receipt.billing || {};
      const date = receipt.paymentDate || receipt.paidAt || receipt.createdAt || new Date();
      const amount = Number(receipt.amount || 0).toLocaleString('en-PH', { style: 'currency', currency: 'PHP' });
      const methodRaw = (receipt.paymentMethod || receipt.method || 'qr').toLowerCase();
      const method = methodRaw === 'cash' ? '💵 In-Person Cash Payment' : '📲 GCash / Maya QR (Digital)';
      const reference = receipt.receiptNumber || receipt.referenceNumber || 'Receipt';

      let receiptImgSrc = '';
      if (typeof receipt.receiptImage === 'string' && receipt.receiptImage.trim()) {
        const imgStr = receipt.receiptImage.trim();
        if (/^data:image\/(png|jpeg|webp);base64,/.test(imgStr) || /^https?:\/\//.test(imgStr)) {
          receiptImgSrc = imgStr;
        } else if (imgStr.startsWith('uploads/') || imgStr.startsWith('/uploads/')) {
          receiptImgSrc = `${BASE}/${imgStr.replace(/^\/+/, '')}`;
        }
      }
      const receiptImage = receiptImgSrc
        ? `<div style="padding-top:14px;"><div style="font-size:11px;font-weight:700;color:var(--muted);margin-bottom:6px;text-transform:uppercase;">Attached Payment Proof</div><img src="${escapeHtml(receiptImgSrc)}" alt="Payment receipt image" style="display:block;max-width:100%;max-height:280px;object-fit:contain;border-radius:8px;border:1px solid var(--border);box-shadow:0 2px 8px rgba(0,0,0,0.06);"></div>`
        : `<div style="padding:12px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:8px;margin-top:12px;text-align:center;font-size:12px;color:var(--muted);">🧾 Official Digital E-Receipt Verified by Landlady</div>`;

      $('receipt-detail').innerHTML = `
        <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:12px 14px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div style="font-size:11px;font-weight:700;color:#047857;text-transform:uppercase;letter-spacing:0.5px;">Verification Status</div>
            <div style="font-size:15px;font-weight:800;color:#065f46;margin-top:2px;">✓ Verified &amp; Approved</div>
          </div>
          <span style="font-size:22px;">🛡️</span>
        </div>
        <div class="receipt-detail-row"><span>Total Amount Paid</span><strong style="color:var(--indigo);font-size:15px;">${amount}</strong></div>
        <div class="receipt-detail-row"><span>Transaction Reference</span><strong style="font-family:monospace;font-size:13px;letter-spacing:0.5px;">${escapeHtml(reference)}</strong></div>
        <div class="receipt-detail-row"><span>Payment Channel</span><strong>${escapeHtml(method)}</strong></div>
        <div class="receipt-detail-row"><span>Date &amp; Time Paid</span><strong>${fmtDate(date)}</strong></div>
        <div class="receipt-detail-row"><span>Payment For</span><strong>Monthly Room Rent</strong></div>
        ${billing.billingMonth ? `<div class="receipt-detail-row"><span>Billing Cycle</span><strong>${fmtDate(billing.billingMonth)}</strong></div>` : ''}
        ${receiptImage}
      `;
      $('receipt-dialog')?.showModal();
    }

    /* ────────────────── T-011: Notification Log ─────────────────────────── */
    let currentNotifFilter = '';

    $('notif-filter-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-tab');
      if (!btn) return;
      $('notif-filter-tabs')?.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentNotifFilter = btn.dataset.type || '';
      loadNotifications(getToken(), currentNotifFilter);
    });

    async function loadNotifications(token, type = '') {
      const listEl = $('notif-list');
      const countEl = $('notif-count');
      const bellBadge = $('bell-badge');
      if (!listEl && !bellBadge) return;

      try {
        const url = type
          ? `${BASE}/api/tenant/notifications?type=${encodeURIComponent(type)}`
          : `${BASE}/api/tenant/notifications`;

        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) throw new Error('Failed to load notifications');

        const data = await res.json();
        const items = data.notifications || [];

        if (countEl) countEl.textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;

        if (bellBadge && bellBadge.textContent !== '!') {
          bellBadge.textContent = items.length;
          bellBadge.style.display = items.length > 0 ? 'flex' : 'none';
        }

        if (!listEl) return;

        if (items.length === 0) {
          listEl.innerHTML = `
            <div style="text-align:center;padding:32px 0;color:var(--muted);font-size:13px;">
              <div style="font-size:24px;margin-bottom:8px;">📭</div>
              No notifications found${type ? ` for "${type}"` : ''}.
            </div>
          `;
          return;
        }

        listEl.innerHTML = items.map(n => {
          let iconBg = '#ede9fe';
          let icon = '🔔';
          let badgeColor = 'background:#e0e7ff;color:var(--indigo)';

          if (n.type === 'reminder') {
            iconBg = '#fef3c7';
            icon = '⏰';
            badgeColor = 'background:#fef3c7;color:#d97706';
          } else if (n.type === 'billing') {
            iconBg = '#ecfdf5';
            icon = '🧾';
            badgeColor = 'background:#ecfdf5;color:#059669';
          } else if (n.type === 'announcement') {
            iconBg = '#eff6ff';
            icon = '📢';
            badgeColor = 'background:#eff6ff;color:#2563eb';
          }

          return `
            <div class="notif-item">
              <div class="notif-icon-box" style="background:${iconBg}">${icon}</div>
              <div class="notif-content">
                <div class="notif-header">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="notif-title">${escapeHtml(n.title)}</span>
                    <span class="badge" style="${badgeColor};font-size:10px;text-transform:capitalize;">${n.type}</span>
                  </div>
                  <span class="notif-time">${fmtDate(n.createdAt)}</span>
                </div>
                <div class="notif-msg">${escapeHtml(n.message)}</div>
              </div>
            </div>
          `;
        }).join('');

      } catch (err) {
        console.error('[NOTIFICATIONS ERROR]', err);
        listEl.innerHTML = `<div style="text-align:center;padding:24px 0;color:var(--muted);font-size:13px;">
          Could not load notifications. Make sure the server is running.</div>`;
      }
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    /* ──────────────────────── T-013: Tenant Profile ──────────────────────── */
    async function loadProfile(token) {
      if (!$('profile-firstname-display')) return;
      try {
        const res = await fetch(`${BASE}/api/tenant/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();

        $('profile-firstname-display').textContent = data.firstName || '—';
        $('profile-lastname-display').textContent  = data.lastName || '—';
        $('profile-email-display').textContent      = data.email || '—';
        $('profile-phone-display').textContent      = data.phone || '—';
        $('profile-since-display').textContent       = data.memberSince ? fmtDate(data.memberSince) : '—';

        $('edit-firstname').value = data.firstName || '';
        $('edit-lastname').value  = data.lastName || '';
        $('edit-email').value     = data.email || '';
        $('edit-phone').value     = data.phone || '';
      } catch (err) {
        console.error('[PROFILE LOAD ERROR]', err);
      }
    }

    function openEditProfile() {
      $('profile-alert').style.display = 'none';
      $('profile-edit').style.display = 'block';
      $('btn-edit-profile').style.display = 'none';
      $('edit-firstname').focus();
    }

    function cancelEditProfile() {
      $('profile-edit').style.display = 'none';
      $('btn-edit-profile').style.display = '';
      $('edit-current-pw').value = '';
      $('profile-alert').style.display = 'none';
      $('edit-firstname').value = $('profile-firstname-display').textContent;
      $('edit-lastname').value  = $('profile-lastname-display').textContent;
      $('edit-email').value     = $('profile-email-display').textContent;
      const phoneText = $('profile-phone-display').textContent;
      $('edit-phone').value     = phoneText === '—' ? '' : phoneText;
    }

    async function saveProfile() {
      const token = getToken();
      if (!token) { forceLogout(); return; }

      const firstName = $('edit-firstname').value.trim();
      const lastName  = $('edit-lastname').value.trim();
      const email     = $('edit-email').value.trim();
      const phone     = $('edit-phone').value.trim();
      const currentPassword = $('edit-current-pw').value;
      const alertEl = $('profile-alert');
      const btn = $('btn-save-profile');
      const errStyle = 'display:block;background:#fef2f2;color:#991b1b;border:1px solid #fecaca;padding:10px 14px;border-radius:6px;font-size:13px;margin-bottom:14px;';

      if (!firstName) {
        alertEl.style.cssText = errStyle;
        alertEl.textContent = 'First name cannot be empty.';
        return;
      }
      if (!lastName) {
        alertEl.style.cssText = errStyle;
        alertEl.textContent = 'Last name cannot be empty.';
        return;
      }
      if (!email) {
        alertEl.style.cssText = errStyle;
        alertEl.textContent = 'Please enter a valid email address.';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Saving…';

      try {
        const res = await fetch(`${BASE}/api/tenant/profile`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ firstName, lastName, email, phone, currentPassword }),
        });
        const data = await res.json();

        if (!res.ok) {
          alertEl.style.cssText = errStyle;
          alertEl.textContent = data.message || 'Update failed.';
          return;
        }

        $('profile-firstname-display').textContent = data.firstName || firstName;
        $('profile-lastname-display').textContent  = data.lastName || lastName;
        $('profile-email-display').textContent      = data.email || email;
        $('profile-phone-display').textContent      = data.phone || '—';

        const newName = `${data.firstName || firstName} ${data.lastName || lastName}`.trim();
        $('tenant-display-name').textContent = newName;
        $('avatar-initials').textContent = newName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2);

        cancelEditProfile();
        showToast('✓ Profile updated successfully.');
      } catch {
        alertEl.style.cssText = errStyle;
        alertEl.textContent = 'Network error. Please try again.';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Changes';
      }
    }

    /* ────────────────── T-014: Lease & Assigned Unit ───────────────────── */
    async function loadLease(token) {
      if (!$('lease-unit-name')) return;
      try {
        const res = await fetch(`${BASE}/api/tenant/lease`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) { forceLogout(); return; }
        const data = await res.json();
        if (!res.ok || !data.hasLease) {
          $('lease-unit-name').textContent = 'No active lease';
          return;
        }

        if (data.unit) {
          $('lease-unit-name').textContent = `${data.unit.unitNumber} (${data.unit.roomType || 'Standard'})`;
          $('lease-floor-cap').textContent = `Floor ${data.unit.floor || 1} • ${data.unit.capacity || 1} Occupant(s)`;
        }
        if (data.stayDates) {
          $('lease-dates').textContent = `${fmtDate(data.stayDates.startDate)} – ${fmtDate(data.stayDates.endDate)}`;
          const daysRem = data.stayDates.daysRemaining;
          $('lease-days-left').textContent = daysRem != null ? `${daysRem} days remaining` : '—';
        }
        if (data.parameters) {
          $('lease-rate-deposit').textContent = `₱${Number(data.parameters.monthlyRent).toLocaleString('en-PH', { minimumFractionDigits: 2 })} / mo • Deposit: ₱${Number(data.parameters.deposit || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;
          if (data.parameters.terms) $('lease-terms').textContent = data.parameters.terms;
        }
      } catch (err) {
        console.warn('[LEASE] Could not load lease:', err.message);
        $('lease-unit-name').textContent = 'Could not load lease';
      }
    }

    /* ─────────────── T-015: Available Units & Reservation ─────────────── */
    async function loadAvailableUnits(token) {
      const select = $('reserve-room-select');
      const btn = $('btn-submit-reservation');
      if (!select) return;
      try {
        const res = await fetch(`${BASE}/api/tenant/reservation/units`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Not available');
        const units = await res.json();
        select.innerHTML = '';
        if (!Array.isArray(units) || units.length === 0) {
          select.innerHTML = '<option value="">No units available</option>';
          if (btn) btn.disabled = true;
          return;
        }
        units.forEach(u => {
          const opt = document.createElement('option');
          opt.value = u._id;
          opt.textContent = `${u.unitNumber} - ${u.roomType} (₱${Number(u.monthlyRent).toLocaleString()}/mo)`;
          select.appendChild(opt);
        });
        if (btn) btn.disabled = false;
      } catch (err) {
        select.innerHTML = '<option value="">Could not load units</option>';
        if (btn) btn.disabled = true;
        console.warn('[LOAD UNITS] Could not load available units:', err.message);
      }
    }

    async function submitReservation() {
      const token = getToken();
      if (!token) { forceLogout(); return; }

      const unitId = $('reserve-room-select').value;
      const amount = 500;
      const msgBox = $('reservation-status-msg');
      const btn = $('btn-submit-reservation');

      if (!unitId) {
        showToast('Please select a unit to reserve.');
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Locking Unit…';

      try {
        const res = await fetch(`${BASE}/api/tenant/reservation`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ unitId, amount, method: 'qr' }),
        });
        const data = await res.json();

        msgBox.style.display = 'block';
        if (res.ok) {
          msgBox.style.background = '#ecfdf5';
          msgBox.style.color = '#065f46';
          msgBox.style.border = '1px solid #a7f3d0';
          msgBox.innerHTML = `<strong>✓ Unit Locked!</strong> ${data.message}`;
          showToast('✓ Unit locked! Pay via GCash/Maya and upload your receipt.');
          loadAvailableUnits(token);

          const payView = $('reservation-payment-view');
          const refDisplay = $('reservation-ref-display');
          const goPayBtn = $('btn-go-pay-now');

          if (refDisplay) {
            refDisplay.textContent = `REF: ${data.payment.referenceNumber}`;
          }
          if (goPayBtn) {
            goPayBtn.onclick = () => {
              window.location.href = `pay-now.html?type=reservation&ref=${encodeURIComponent(data.payment.referenceNumber)}`;
            };
          }
          if (payView) {
            payView.style.display = 'block';
            payView.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        } else {
          msgBox.style.background = '#fef2f2';
          msgBox.style.color = '#991b1b';
          msgBox.style.border = '1px solid #fecaca';
          msgBox.textContent = data.message || 'Reservation failed.';
        }
      } catch (err) {
        showToast('Network error during reservation.');
      } finally {
        btn.disabled = false;
        btn.textContent = '🔒 Lock Unit & Submit Reservation Fee';
      }
    }

    /* ────────────────────────── T-016: Payment Config ─────────────────── */
    const PAYMENT_CONFIG = {
      rent: { label: 'Monthly Rent Payment', amount: 1800 },
      reservation: { label: 'Room Reservation Fee', amount: 500 }
    };

    async function fetchPaymentTypes(token) {
      try {
        const res = await fetch(`${BASE}/api/tenant/digital-payment/types`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data.paymentTypes) {
            Object.assign(PAYMENT_CONFIG, data.paymentTypes);
          }
        }
      } catch (_) {}
    }

    /* ────────────────── T-019: Itemized Billing Statement ───────────────── */
    let currentStatementData = null;

    function renderNoStatement(message) {
      const tbody = $('stmt-table-body');
      if (tbody) tbody.innerHTML = `<tr><td colspan="3" style="text-align:center;padding:20px;color:var(--muted);font-size:13px;">${escapeHtml(message)}</td></tr>`;
    }

    async function loadStatement(token) {
      const tbody = $('stmt-table-body');
      if (!tbody) return;
      try {
        const res = await fetch(`${BASE}/api/tenant/statement`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status === 401) { forceLogout(); return; }
        if (!res.ok) {
          currentStatementData = null;
          renderNoStatement('No billing statement yet.');
          return;
        }

        const data = await res.json();
        currentStatementData = data;
        renderStatement(data);
      } catch (err) {
        console.warn('[STATEMENT] Could not load statement:', err.message);
        currentStatementData = null;
        renderNoStatement('Could not load your billing statement.');
      }
    }

    function renderStatement(data) {
      if (!data || !$('stmt-table-body')) return;
      $('stmt-tenant-name').textContent = data.tenantName || 'Tenant';
      $('stmt-unit').textContent = data.roomUnit || 'Not assigned';
      $('stmt-period').textContent = data.billingMonth ? new Date(data.billingMonth).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : 'Current Cycle';
      $('stmt-due-date').textContent = data.dueDate ? fmtDate(data.dueDate) : '—';

      const badge = $('stmt-status-badge');
      if (badge) {
        badge.textContent = data.status || 'Unpaid';
        const s = (data.status || '').toLowerCase();
        badge.className = `badge ${s.includes('paid') ? 'paid' : s.includes('overdue') ? 'overdue' : s.includes('pending') ? 'approaching' : 'unpaid'}`;
      }

      const tbody = $('stmt-table-body');
      let html = '';

      // 1. Monthly Room Rent (from T-016 config)
      const rentAmt = data.lines?.rent ?? 1800;
      html += `
        <tr>
          <td>
            <strong>Monthly Room Rent</strong>
            <div style="font-size:11px;color:var(--muted);">Standard monthly accommodation charge</div>
          </td>
          <td style="text-align:center;"><span class="badge paid" style="font-size:10px;">Rent</span></td>
          <td style="text-align:right;font-weight:700;">₱${rentAmt.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</td>
        </tr>
      `;

      // 2. Appliance Fees
      const applianceFees = data.lines?.applianceFees || [];
      if (applianceFees.length > 0) {
        applianceFees.forEach(a => {
          html += `
            <tr>
              <td>
                <span>${escapeHtml(a.name)}</span>
                <div style="font-size:11px;color:var(--muted);">Approved tenant appliance charge</div>
              </td>
              <td style="text-align:center;"><span class="badge" style="background:#f3e8ff;color:#7e22ce;font-size:10px;">Appliance</span></td>
              <td style="text-align:right;font-weight:600;">₱${(a.amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</td>
            </tr>
          `;
        });
      } else {
        html += `
          <tr style="color:var(--muted);font-style:italic;">
            <td>Additional Appliance Fees</td>
            <td style="text-align:center;">—</td>
            <td style="text-align:right;">None</td>
          </tr>
        `;
      }

      // 3. Late Payment Penalty Items
      const penalty = data.lines?.penalty;
      if (penalty && penalty.amount > 0) {
        html += `
          <tr style="background:#fef2f2;">
            <td>
              <strong style="color:var(--red-txt);">Late Payment Penalty</strong>
              <div style="font-size:11px;color:var(--red-txt);">${escapeHtml(penalty.reason || `${penalty.daysLate} days past grace period`)}</div>
            </td>
            <td style="text-align:center;"><span class="badge overdue" style="font-size:10px;">Penalty</span></td>
            <td style="text-align:right;font-weight:700;color:var(--red-txt);">₱${penalty.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</td>
          </tr>
        `;
      } else {
        html += `
          <tr style="color:var(--muted);font-style:italic;">
            <td>Late Payment Penalty</td>
            <td style="text-align:center;">—</td>
            <td style="text-align:right;">None (₱0.00)</td>
          </tr>
        `;
      }

      // 4. Utility Charges
      const utilities = data.lines?.utilities || [];
      if (utilities.length > 0) {
        utilities.forEach(u => {
          html += `
            <tr>
              <td>
                <span>${escapeHtml(u.label)}</span>
                <div style="font-size:11px;color:var(--muted);">Monthly shared utility</div>
              </td>
              <td style="text-align:center;"><span class="badge" style="background:#e0f2fe;color:#0369a1;font-size:10px;">Utility</span></td>
              <td style="text-align:right;font-weight:600;">₱${(u.amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</td>
            </tr>
          `;
        });
      }

      if (tbody) tbody.innerHTML = html;
      $('stmt-total-due').textContent = `₱${(data.totalDue || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;
    }

    function printStatement() {
      window.print();
    }

    async function syncTenantBillToGoogleCalendar() {
      const token = getToken();
      if (!token) {
        showToast('Please log in to sync with Google Calendar.');
        return;
      }
      const btn = $('btn-stmt-gcal');
      try {
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Opening Calendar...';
        }
        const res = await fetch(`${BASE}/api/tenant/billing/google-sync-url`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || 'Failed to generate Google Calendar link.');
        }
        if (data.googleCalendarUrl) {
          window.open(data.googleCalendarUrl, '_blank', 'noopener,noreferrer');
          showToast('Google Calendar opened in a new tab!');
        }
      } catch (err) {
        showToast(err.message || 'Could not sync with Google Calendar.');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '📅 Add to Google Calendar';
        }
      }
    }

    /* ─────────────── T-016 & T-018: Pay Now & Digital Payment Flow ─────── */
    let chosenReceiptFile = null;

    function openPayNow(type = 'rent') {
      if (!window.location.pathname.endsWith('pay-now.html') && !$('flow-qr')) {
        window.location.href = `pay-now.html?type=${encodeURIComponent(type)}`;
        return;
      }
      openSectionModal('pane-qr', 'Pay Now (Digital / QR)', 'T-016 / T-018');
      const select = $('qr-payment-type');
      if (select) {
        select.value = type;
      }
      handlePaymentTypeChanged();
      fetchLandladyQrSettings();
    }

    async function fetchLandladyQrSettings() {
      try {
        const res = await fetch(`${BASE}/api/tenant/payment/qr/landlady-settings`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.settings) {
            renderLandladyQrSettings(data.settings);
          }
        }
      } catch (e) {
        console.warn('[QR SETTINGS FETCH WARNING]', e);
      }
    }

    function handlePaymentTypeChanged() {
      const select = $('qr-payment-type');
      const type = select ? select.value : 'rent';
      const cfg = PAYMENT_CONFIG[type] || PAYMENT_CONFIG.rent;
      const amountInput = $('qr-payment-amount');

      if (amountInput) {
        if (cfg) {
          amountInput.value = `PHP ${cfg.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;
        } else {
          amountInput.value = 'PHP 0.00';
        }
      }
    }

    function switchPayMethod(method) {
      const qrFlow = $('flow-digital-qr');
      const stripeFlow = $('flow-stripe');
      const cashFlow = $('flow-cash-notice');
      const tabQr = $('tab-pay-qr');
      const tabStripe = $('tab-pay-stripe');
      const tabCash = $('tab-pay-cash');

      [tabQr, tabStripe, tabCash].forEach(t => t?.classList.remove('active'));
      [qrFlow, stripeFlow, cashFlow].forEach(f => { if (f) f.style.display = 'none'; });

      if (method === 'qr') {
        if (qrFlow) qrFlow.style.display = 'flex';
        tabQr?.classList.add('active');
      } else if (method === 'stripe') {
        if (stripeFlow) stripeFlow.style.display = 'flex';
        tabStripe?.classList.add('active');
        updateStripeSummary();
      } else {
        if (cashFlow) cashFlow.style.display = 'flex';
        tabCash?.classList.add('active');
      }
    }

    function switchQrSource(source) {
      const gcashView = $('view-qr-gcash');
      const mayaView = $('view-qr-maya');
      const tabGcash = $('tab-qr-gcash');
      const tabMaya = $('tab-qr-maya');

      [tabGcash, tabMaya].forEach(t => t?.classList.remove('active'));
      [gcashView, mayaView].forEach(v => { if (v) v.style.display = 'none'; });

      if (source === 'maya') {
        if (mayaView) mayaView.style.display = 'flex';
        tabMaya?.classList.add('active');
      } else {
        if (gcashView) gcashView.style.display = 'flex';
        tabGcash?.classList.add('active');
      }
    }

    function renderLandladyQrSettings(settings) {
      if (!settings) return;

      // GCash
      const gcashImg = $('landlady-gcash-img');
      const gcashEmpty = $('landlady-gcash-empty');
      const gcashName = $('landlady-gcash-name');
      const gcashNum = $('landlady-gcash-num');
      const gcashInstruct = $('landlady-gcash-instruct');

      if (settings.gcashQrUrl) {
        if (gcashImg) { gcashImg.src = settings.gcashQrUrl; gcashImg.style.display = 'block'; }
        if (gcashEmpty) gcashEmpty.style.display = 'none';
      } else {
        if (gcashImg) gcashImg.style.display = 'none';
        if (gcashEmpty) gcashEmpty.style.display = 'block';
      }
      if (gcashName) gcashName.textContent = `Account Name: ${settings.gcashAccountName || 'Emerita M.'}`;
      if (gcashNum) gcashNum.textContent = settings.gcashAccountNumber ? `GCash: ${settings.gcashAccountNumber}` : 'GCash: —';
      if (gcashInstruct) gcashInstruct.textContent = settings.instructions || '';

      // Maya
      const mayaImg = $('landlady-maya-img');
      const mayaEmpty = $('landlady-maya-empty');
      const mayaName = $('landlady-maya-name');
      const mayaNum = $('landlady-maya-num');
      const mayaInstruct = $('landlady-maya-instruct');

      if (settings.mayaQrUrl) {
        if (mayaImg) { mayaImg.src = settings.mayaQrUrl; mayaImg.style.display = 'block'; }
        if (mayaEmpty) mayaEmpty.style.display = 'none';
      } else {
        if (mayaImg) mayaImg.style.display = 'none';
        if (mayaEmpty) mayaEmpty.style.display = 'block';
      }
      if (mayaName) mayaName.textContent = `Account Name: ${settings.mayaAccountName || 'Emerita M.'}`;
      if (mayaNum) mayaNum.textContent = settings.mayaAccountNumber ? `Maya: ${settings.mayaAccountNumber}` : 'Maya: —';
      if (mayaInstruct) mayaInstruct.textContent = settings.instructions || '';
    }

    async function updateStripeSummary() {
      const type = $('qr-payment-type') ? $('qr-payment-type').value : 'rent';
      const labelEl = $('stripe-payment-for');
      const amountEl = $('stripe-amount-display');
      const feedback = $('stripe-feedback');
      const btn = $('btn-stripe-checkout');

      if (labelEl) {
        labelEl.textContent = type === 'reservation' ? 'Room Reservation Deposit' : 'Monthly Room Rent';
      }
      if (amountEl) {
        const amt = currentPaymentTypes[type]?.amount || 1800;
        amountEl.textContent = `₱${amt.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;
      }

      try {
        const token = getToken();
        if (token) {
          const res = await fetch(`${BASE}/api/tenant/stripe/config`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.enabled === false) {
              if (feedback) {
                feedback.style.display = 'block';
                feedback.style.background = '#fff7ed';
                feedback.style.color = '#c2410c';
                feedback.innerHTML = '⚠️ <strong>Card payments temporarily disabled.</strong> The landlady administrator has switched off the Stripe gateway.';
              }
              if (btn) btn.disabled = true;
            } else {
              if (btn) btn.disabled = false;
              if (feedback && feedback.innerHTML.includes('temporarily disabled')) {
                feedback.style.display = 'none';
              }
            }
          }
        }
      } catch (_) {}
    }

    async function startStripeCheckout() {
      const token = getToken();
      if (!token) { forceLogout(); return; }

      const type = $('qr-payment-type') ? $('qr-payment-type').value : 'rent';
      const billingId = (type === 'rent' && currentStatementData?.billingId) ? currentStatementData.billingId : undefined;
      const btn = $('btn-stripe-checkout');
      const feedback = $('stripe-feedback');

      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span>Redirecting to Stripe…</span>';
      }
      if (feedback) feedback.style.display = 'none';

      try {
        const res = await fetch(`${BASE}/api/tenant/stripe/create-checkout-session`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ type, billingId })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to start Stripe session.');

        if (data.url) {
          // Redirect directly to official hosted Stripe Checkout
          window.location.href = data.url;
        } else {
          if (feedback) {
            feedback.style.display = 'block';
            feedback.style.background = '#fef2f2';
            feedback.style.color = '#991b1b';
            feedback.textContent = 'Card checkout is unavailable. Please pay via GCash/Maya and upload your receipt.';
          }
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<span>Pay with Stripe Checkout ↗</span>';
          }
        }
      } catch (err) {
        if (feedback) {
          feedback.style.display = 'block';
          feedback.style.background = '#fef2f2';
          feedback.style.color = '#991b1b';
          feedback.textContent = err.message || 'Error initiating Stripe checkout.';
        }
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<span>Pay with Stripe Checkout ↗</span>';
        }
      }
    }

    async function confirmStripePayment(ref, sessionId) {
      const token = getToken();
      if (!token) return;

      try {
        showToast('Verifying card payment with Stripe…');
        const res = await fetch(`${BASE}/api/tenant/stripe/confirm-payment`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ referenceNumber: ref, sessionId })
        });
        const data = await res.json();
        if (res.ok) {
          showToast('🎉 Card payment approved! Bill marked as PAID.', 5000);
          loadStatement(token);
          loadReceipts(token);
          closeSectionModal();
        } else {
          showToast(data.message || 'Payment confirmation failed.');
        }
      } catch (err) {
        showToast('Error confirming payment with Stripe.');
      }
    }

    function handleReceiptFileChosen(e) {
      const file = e.target.files && e.target.files[0];
      const errBox = $('receipt-upload-error');
      const preview = $('receipt-preview-container');

      if (!file) {
        chosenReceiptFile = null;
        if (preview) preview.style.display = 'none';
        return;
      }

      const validExtensions = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
      const maxBytes = 5 * 1024 * 1024; // 5 MB

      if (!validExtensions.includes(file.type) && !file.name.match(/\.(jpg|jpeg|png|pdf)$/i)) {
        chosenReceiptFile = null;
        e.target.value = '';
        if (errBox) {
          errBox.textContent = 'Invalid file type. Please upload a JPG, PNG, or PDF receipt.';
          errBox.style.display = 'block';
        }
        if (preview) preview.style.display = 'none';
        return;
      }

      if (file.size > maxBytes) {
        chosenReceiptFile = null;
        e.target.value = '';
        if (errBox) {
          errBox.textContent = `File size exceeds 5 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB). Please select a smaller file.`;
          errBox.style.display = 'block';
        }
        if (preview) preview.style.display = 'none';
        return;
      }

      if (errBox) errBox.style.display = 'none';
      chosenReceiptFile = file;

      $('receipt-preview-filename').textContent = file.name;
      $('receipt-preview-filesize').textContent = `${(file.size / 1024).toFixed(0)} KB`;

      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = ev => {
          $('receipt-preview-thumbnail').src = ev.target.result;
        };
        reader.readAsDataURL(file);
      } else {
        $('receipt-preview-thumbnail').src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="%23b91c1c" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><text x="7" y="17" font-size="6" font-family="sans-serif" font-weight="bold" fill="%23b91c1c">PDF</text></svg>';
      }

      if (preview) preview.style.display = 'flex';

      // ── OCR Auto-fill: show spinner and attempt reference extraction ───────
      // Only attempt for image files (OCR cannot read PDF text reliably without full layout mode)
      const ocrBadge = $('ocr-autofill-badge');
      const ocrSpinner = $('ocr-scanning-spinner');
      const refInput = $('pay-reference-input');

      if (ocrBadge) ocrBadge.style.display = 'none';
      if (refInput && !refInput.value.trim() && file.type.startsWith('image/')) {
        if (ocrSpinner) ocrSpinner.style.display = 'inline-flex';
        // Read the file as a Data URL and send to backend for OCR scanning
        const ocrReader = new FileReader();
        ocrReader.onload = async (ev) => {
          try {
            const token = getToken();
            if (!token) return;
            const scanForm = new FormData();
            scanForm.append('receipt', file);
            const scanRes = await fetch(`${BASE}/api/tenant/digital-payment/ocr-preview`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
              body: scanForm,
            });
            if (scanRes.ok) {
              const scanData = await scanRes.json();
              if (scanData.referenceNumber && refInput && !refInput.value.trim()) {
                refInput.value = scanData.referenceNumber;
                hideFieldError('reference-error');
                if (ocrBadge) {
                  $('ocr-badge-text').textContent = `🔍 Reference number "${scanData.referenceNumber}" auto-read from your receipt.${scanData.amount ? ` Detected amount: ₱${Number(scanData.amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}.` : ''} You may edit this.`;
                  ocrBadge.style.display = 'flex';
                }
              }
            }
          } catch (ocrErr) {
            // OCR preview is non-critical — silently skip
          } finally {
            if (ocrSpinner) ocrSpinner.style.display = 'none';
          }
        };
        ocrReader.readAsDataURL(file);
      }
    }

    function removeChosenReceipt() {
      chosenReceiptFile = null;
      const input = $('pay-receipt-file-input');
      if (input) input.value = '';
      const preview = $('receipt-preview-container');
      if (preview) preview.style.display = 'none';
    }

    function hideFieldError(id) {
      const el = $(id);
      if (el) el.style.display = 'none';
    }

    async function submitDigitalPaymentProof() {
      const token = getToken();
      if (!token) { forceLogout(); return; }

      const refInput = $('pay-reference-input');
      const refNumber = refInput ? refInput.value.trim() : '';
      const type = $('qr-payment-type') ? $('qr-payment-type').value : 'rent';
      const fileErr = $('receipt-upload-error');
      const refErr = $('reference-error');
      const feedback = $('payment-submit-feedback');
      const btn = $('btn-submit-digital-pay');

      let hasError = false;

      if (!chosenReceiptFile) {
        if (fileErr) {
          fileErr.textContent = 'Please attach your payment receipt proof (JPG, PNG, or PDF).';
          fileErr.style.display = 'block';
        }
        hasError = true;
      } else {
        if (fileErr) fileErr.style.display = 'none';
      }

      if (!refNumber) {
        if (refErr) {
          refErr.textContent = 'Transaction reference number is required.';
          refErr.style.display = 'block';
        }
        hasError = true;
      } else {
        if (refErr) refErr.style.display = 'none';
      }

      if (hasError) return;

      btn.disabled = true;
      btn.textContent = 'Submitting Proof…';

      try {
        const formData = new FormData();
        formData.append('type', type);
        formData.append('referenceNumber', refNumber);
        formData.append('method', 'qr');
        formData.append('receipt', chosenReceiptFile);
        if (currentStatementData?.billingId) {
          formData.append('billingId', currentStatementData.billingId);
        }

        const res = await fetch(`${BASE}/api/tenant/digital-payment`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: formData
        });

        const data = await res.json();

        if (res.ok) {
          // Hide the initial "Payment Authorized on GCash / Maya! Step 1 complete..." guidance banner
          const authNotice = $('qr-payment-authorized-notice');
          if (authNotice) authNotice.style.display = 'none';

          // Clean URL parameters so page refresh doesn't loop back to upload-proof
          try {
            window.history.replaceState({}, document.title, window.location.pathname);
          } catch(e) {}

          feedback.style.display = 'block';
          feedback.style.background = '#ecfdf5';
          feedback.style.color = '#065f46';
          feedback.style.border = '1px solid #a7f3d0';
          feedback.innerHTML = `
            <div style="display:flex;align-items:flex-start;gap:12px;">
              <span style="font-size:24px;">🎉</span>
              <div>
                <strong style="font-size:14px;">Transaction Completed &amp; Proof Submitted!</strong>
                <div style="margin-top:4px;font-size:12px;line-height:1.4;">${data.message || "Your receipt has been submitted for Landlady verification."}</div>
                <div style="margin-top:6px;font-size:11px;color:#047857;">Status: <strong>Pending Verification</strong> · Reference: <strong>${data.payment?.referenceNumber || refNumber}</strong></div>
                ${data.storage?.mode === 'cloudinary' ? `<div style="margin-top:4px;font-size:11px;color:#047857;">☁️ Receipt uploaded to <strong>Cloudinary</strong> cloud storage.</div>` : ''}
                ${data.ocr?.extracted && data.ocr?.referenceNumber ? `<div style="margin-top:4px;font-size:11px;color:#1d4ed8;">🔍 Reference number <strong>${data.ocr.referenceNumber}</strong> was automatically extracted from your receipt screenshot via OCR.</div>` : ''}
              </div>
            </div>
            <div style="margin-top:14px;text-align:right;">
              <button type="button" class="btn-primary" onclick="closeSectionModal()" style="padding:6px 16px;font-size:12px;background:#059669;border:none;">
                ✓ Done (Back to Dashboard)
              </button>
            </div>
          `;

          showToast('✓ Payment proof submitted! Transaction completed.');
          removeChosenReceipt();
          if (refInput) refInput.value = '';

          // Disable submit button since transaction is already done
          btn.disabled = true;
          btn.textContent = '✓ Proof Submitted';

          // Refresh statement and receipts
          loadStatement(token);
          loadReceipts(token);

          // Automatically close modal after 3.5 seconds so tenant returns to main dashboard
          setTimeout(() => {
            closeSectionModal();
          }, 3500);
        } else {
          feedback.style.display = 'block';
          feedback.style.background = '#fef2f2';
          feedback.style.color = '#991b1b';
          feedback.style.border = '1px solid #fecaca';
          feedback.textContent = data.message || 'Payment submission failed.';
        }
      } catch (err) {
        console.error('[SUBMIT PAYMENT ERROR]', err);
        feedback.style.display = 'block';
        feedback.style.background = '#fef2f2';
        feedback.style.color = '#991b1b';
        feedback.style.border = '1px solid #fecaca';
        feedback.textContent = 'Network error while submitting payment. Please try again.';
      } finally {
        btn.disabled = false;
        btn.textContent = '🚀 Submit Payment Proof';
      }
    }

    async function submitCashNotice() {
      const token = getToken();
      if (!token) { forceLogout(); return; }

      const remarks = $('cash-remarks') ? $('cash-remarks').value.trim() : '';
      const feedback = $('cash-feedback');
      const btn = $('btn-submit-cash');

      btn.disabled = true;
      btn.textContent = 'Submitting…';

      try {
        const amount = currentStatementData?.totalDue;
        const billingId = currentStatementData?.billingId || undefined;
        if (amount == null) {
          feedback.style.display = 'block';
          feedback.style.background = '#fef2f2';
          feedback.style.color = '#991b1b';
          feedback.textContent = 'No billing statement to pay. Please refresh and try again.';
          btn.disabled = false;
          btn.textContent = 'Submit Cash Payment Notice';
          return;
        }
        const res = await fetch(`${BASE}/api/tenant/cash-notice`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ amount, billingId, remarks, method: 'cash' })
        });
        const data = await res.json();

        feedback.style.display = 'block';
        if (res.ok) {
          feedback.style.background = '#ecfdf5';
          feedback.style.color = '#065f46';
          feedback.style.border = '1px solid #a7f3d0';
          feedback.innerHTML = `<strong>✓ Cash Notice Submitted!</strong> ${data.message || 'The landlady has been notified.'}<br><small>Reference: <strong>${data.referenceNumber || 'Pending'}</strong> · Status: Pending Approval</small>`;
          showToast('✓ Cash notice submitted.');
          loadStatement(token);
        } else {
          feedback.style.background = '#fef2f2';
          feedback.style.color = '#991b1b';
          feedback.style.border = '1px solid #fecaca';
          feedback.textContent = data.message || 'Failed to submit cash notice.';
        }
      } catch (err) {
        feedback.style.display = 'block';
        feedback.style.background = '#fef2f2';
        feedback.style.color = '#991b1b';
        feedback.style.border = '1px solid #fecaca';
        feedback.textContent = 'Network error submitting cash notice.';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Submit Cash Payment Notice';
      }
    }

    /* ────────────────────────── T-008: Logout ──────────────────────────── */
    $('btn-logout')?.addEventListener('click', () => {
      if (!confirm('Are you sure you want to log out?')) return;
      handleLogout();
    });

    async function handleLogout() {
      const token = getToken();
      if (!token) { forceLogout(); return; }

      const btn = $('btn-logout');
      btn.disabled = true;
      btn.classList.add('loading');
      btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg> Logging out…`;

      try {
        const res = await fetch(`${BASE}/api/tenant/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await res.json();

        if (res.ok) {
          showToast('✓ ' + data.message);
          setTimeout(forceLogout, 1000);
        } else {
          showToast(data.message || 'Logout failed. Please try again.');
          resetLogoutBtn();
        }
      } catch {
        showToast('Network error. Please try again.');
        resetLogoutBtn();
      }
    }

    function resetLogoutBtn() {
      const btn = $('btn-logout');
      btn.disabled = false;
      btn.classList.remove('loading');
      btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
        <polyline points="16 17 21 12 16 7"/>
        <line x1="21" y1="12" x2="9" y2="12"/>
      </svg> Logout`;
    }

    function forceLogout() {
      localStorage.removeItem('tenant_token');
      window.location.href = 'login.html';
    }

    /* ────────────────────────── Dismiss alert (T-009) ─────────────────── */
    $('dismiss-alert')?.addEventListener('click', () => {
      sessionStorage.setItem('dismissed_due_alert', 'true');
      const banner = $('due-alert');
      banner.style.transition = 'opacity 0.22s, transform 0.22s';
      banner.style.opacity    = '0';
      banner.style.transform  = 'translateY(-8px)';
      setTimeout(() => { banner.style.display = 'none'; }, 230);
    });

    /* ────────────────────────── Helpers ────────────────────────────────── */
    function fmtDate(iso) {
      if (!iso) return '—';
      const d = new Date(iso);
      return d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
    }

    /* ────────────────────────── Bootstrap ──────────────────────────────── */
    const storedToken = getToken();
    const urlParams = new URLSearchParams(window.location.search);
    const redirectRef = urlParams.get('ref') || '';
    const stripeStatus = urlParams.get('stripe_status');
    const stripeSessionId = urlParams.get('session_id');

    if (storedToken) {
      initDashboard(storedToken);
      if (stripeStatus === 'success' && redirectRef) {
        setTimeout(() => {
          confirmStripePayment(redirectRef, stripeSessionId);
          try {
            window.history.replaceState({}, document.title, window.location.pathname);
          } catch(e) {}
        }, 500);
      } else if (stripeStatus === 'cancelled') {
        setTimeout(() => {
          showToast('Stripe card checkout was cancelled.');
          try {
            window.history.replaceState({}, document.title, window.location.pathname);
          } catch(e) {}
        }, 500);
      }
    }
