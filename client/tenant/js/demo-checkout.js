const urlParams = new URLSearchParams(window.location.search);
    const ref = urlParams.get('ref') || 'PAY-DEMO-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    const amountNum = parseFloat(urlParams.get('amount')) || 1800;
    const type = urlParams.get('type') || 'rent';

    const formattedAmount = 'PHP ' + Number(amountNum).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

    document.getElementById('ref-display').textContent = ref;
    document.getElementById('amount-display').textContent = formattedAmount;
    document.getElementById('btn-amount-span').textContent = formattedAmount;
    document.getElementById('type-label').textContent = type === 'reservation' ? 'Room Reservation Fee' : 'Monthly Rent Payment';

    let currentProvider = 'gcash';

    function toggleProvider() {
      const box = document.getElementById('checkout-box');
      const badge = document.getElementById('provider-badge');
      const toggleBtn = document.querySelector('.theme-toggle-btn');
      const returnBtn = document.getElementById('btn-return-action');
      if (currentProvider === 'gcash') {
        currentProvider = 'maya';
        box.classList.add('wallet-theme-maya');
        badge.textContent = 'Maya Pay';
        toggleBtn.textContent = 'Switch to GCash';
        if (returnBtn) returnBtn.style.background = '#10b981';
      } else {
        currentProvider = 'gcash';
        box.classList.remove('wallet-theme-maya');
        badge.textContent = 'GCash Pay';
        toggleBtn.textContent = 'Switch to Maya';
        if (returnBtn) returnBtn.style.background = '#005ce6';
      }
    }

    function returnToMainUI() {
      const targetUrl = 'tenant-dashboard.html?action=upload-proof&ref=' + encodeURIComponent(ref) + '&type=' + encodeURIComponent(type);
      if (window.opener && !window.opener.closed) {
        try {
          window.opener.location.href = targetUrl;
          window.opener.focus();
          window.close();
          return;
        } catch(e) {}
      }
      window.location.href = targetUrl;
    }

    const API_BASE = window.APP_CONFIG.API_BASE;

    async function handleAuthorizePayment() {
      const btn = document.getElementById('btn-pay-action');
      btn.disabled = true;
      btn.innerHTML = '<span>Processing Payment… ⌛</span>';

      try {
        const response = await fetch(`${API_BASE}/api/tenant/payment/qr/confirm-demo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ referenceNumber: ref })
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.message || 'Payment confirmation failed');
        }

        const data = await response.json();

        // Switch to receipt view
        document.getElementById('payment-form-view').style.display = 'none';
        document.getElementById('receipt-screen-view').style.display = 'block';

        document.getElementById('receipt-amount').textContent = formattedAmount;
        document.getElementById('receipt-ref').textContent = ref;
        document.getElementById('receipt-type').textContent = type === 'reservation' ? 'Room Reservation Fee' : 'Monthly Rent Payment';
        document.getElementById('receipt-date').textContent = new Date().toLocaleString('en-US', {
          dateStyle: 'medium',
          timeStyle: 'short'
        });

        // Automatically return after 3 seconds countdown
        let countdown = 3;
        const sub = document.getElementById('receipt-subtitle');
        if (sub) {
          sub.innerHTML = 'Payment approved and verified! Returning to Main Dashboard in <strong id="countdown-sec">3</strong>s...';
        }
        const timer = setInterval(() => {
          countdown--;
          const el = document.getElementById('countdown-sec');
          if (el) el.textContent = countdown;
          if (countdown <= 0) {
            clearInterval(timer);
            returnToMainUI();
          }
        }, 1000);

      } catch (err) {
        console.error('Payment error:', err);
        alert(err.message || 'Network error communicating with server. Please try again.');
        btn.disabled = false;
        btn.innerHTML = '<span>✓ Authorize &amp; Pay</span> <span>' + formattedAmount + '</span>';
      }
    }
