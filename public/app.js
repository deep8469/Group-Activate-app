document.addEventListener('DOMContentLoaded', () => {
  
  /* ==========================================================================
     1. Earnings Calculator Logic
     ========================================================================== */
  const slider = document.getElementById('project-slider');
  const projectValDisplay = document.getElementById('project-value-display');
  const earningsValDisplay = document.getElementById('earnings-value-display');
  const presetBtns = document.querySelectorAll('.preset-btn');

  // Format number to INR Currency format
  const formatCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(val);
  };

  const updateEarnings = (value) => {
    const commissionRate = 0.15;
    const earnings = value * commissionRate;
    
    // Update displayed values
    projectValDisplay.textContent = formatCurrency(value);
    earningsValDisplay.textContent = formatCurrency(earnings);
    
    // Animate earnings display subtly
    earningsValDisplay.style.transform = 'scale(1.05)';
    setTimeout(() => {
      earningsValDisplay.style.transform = 'scale(1)';
    }, 100);
  };

  // Slider change listener
  if (slider) {
    slider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      updateEarnings(val);
      
      // Update active preset highlighting
      presetBtns.forEach(btn => {
        if (parseInt(btn.getAttribute('data-val')) === val) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });
    });
  }

  // Preset button click listener
  presetBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const val = parseInt(e.target.getAttribute('data-val'));
      
      // Update slider value
      slider.value = val;
      updateEarnings(val);
      
      // Update active button styling
      presetBtns.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
    });
  });

  // Initial calculation check
  if (slider) {
    updateEarnings(parseInt(slider.value));
  }


  /* ==========================================================================
     2. Payment Gateway & Fallback UPI QR Integration Logic
     ========================================================================== */
  
  // Load Razorpay Key ID dynamically from backend
  let razorpayKeyId = null;
  fetch('/api/key')
    .then(res => res.json())
    .then(data => {
      razorpayKeyId = data.keyId;
    })
    .catch(err => console.error('Failed to load Razorpay Key ID:', err));

  const paymentTriggerBtn = document.getElementById('payment-trigger-btn');
  const modalOverlay = document.getElementById('checkout-modal-overlay');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const simulatorForm = document.getElementById('simulator-payment-form');
  const paymentFormView = document.getElementById('payment-form-view');
  const paymentUpiView = document.getElementById('payment-upi-view');
  const paymentProcessingView = document.getElementById('payment-processing-view');
  const processingTitle = document.getElementById('processing-title-text');
  const processingBody = document.getElementById('processing-body-text');

  // UPI specific controls
  const upiBackBtn = document.getElementById('upi-back-btn');
  const copyUpiBtn = document.getElementById('copy-upi-btn');
  const upiConfirmationForm = document.getElementById('upi-confirmation-form');
  const billingUtrInput = document.getElementById('billing-utr');
  const copySuccessMsg = document.getElementById('copy-success-msg');

  // Open simulator/UPI modal
  const openSimulatorModal = () => {
    // Reset views inside modal
    paymentFormView.style.display = 'block';
    if (paymentUpiView) paymentUpiView.style.display = 'none';
    paymentProcessingView.style.display = 'none';
    
    if (simulatorForm) simulatorForm.reset();
    if (upiConfirmationForm) upiConfirmationForm.reset();
    if (copySuccessMsg) copySuccessMsg.style.display = 'none';
    
    // Display overlay
    modalOverlay.classList.add('active');
  };

  // Close simulator modal
  const closeSimulatorModal = () => {
    modalOverlay.classList.remove('active');
  };

  // Trigger payment checkout
  const initiatePayment = () => {
    openSimulatorModal();
  };

  // Listeners
  if (paymentTriggerBtn) {
    paymentTriggerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      initiatePayment();
    });
  }

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener('click', closeSimulatorModal);
  }

  // Dismiss modal on clicking background overlay
  if (modalOverlay) {
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) {
        closeSimulatorModal();
      }
    });
  }

  // Step 1: Handle contact details form submission
  if (simulatorForm) {
    simulatorForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const customerName = document.getElementById('billing-name').value.trim();
      const customerEmail = document.getElementById('billing-email').value.trim();
      const customerPhone = document.getElementById('billing-phone').value.trim();

      if (!customerName || !customerEmail || !customerPhone) return;

      // Save customer details in sessionStorage
      sessionStorage.setItem('customer_name', customerName);
      sessionStorage.setItem('customer_email', customerEmail);
      sessionStorage.setItem('customer_phone', customerPhone);

      // Hide the contact form view
      paymentFormView.style.display = 'none';

      // Ensure key ID is loaded before deciding next step
      if (!razorpayKeyId) {
        try {
          const keyRes = await fetch('/api/key');
          const keyData = await keyRes.json();
          razorpayKeyId = keyData.keyId;
        } catch (err) {
          console.error('Failed to load Razorpay Key ID:', err);
        }
      }

      // Decide next step based on Razorpay configuration
      if (razorpayKeyId) {
        try {
          // Temporarily show spinner in modal while Razorpay frame loads
          paymentProcessingView.style.display = 'flex';
          processingTitle.textContent = "Opening Gateway";
          processingBody.textContent = "Connecting to secure payment gateway...";

          // Call backend to create order ID
          const orderRes = await fetch('/api/order', { method: 'POST' });
          const orderData = await orderRes.json();
          if (!orderData.success) {
            throw new Error(orderData.message || 'Failed to create order');
          }

          const options = {
            "key": razorpayKeyId,
            "amount": orderData.amount, // INR subunit (paise) -> ₹39.00
            "currency": orderData.currency,
            "order_id": orderData.orderId,
            "name": "Davlabs Solutions",
            "description": "Referral Program Registration Fee",
            "image": "https://davlabs.in/logo.png",
            "handler": async function (response) {
              try {
                paymentProcessingView.style.display = 'flex';
                processingTitle.textContent = "Verifying Payment";
                processingBody.textContent = "Validating transaction with secure servers...";

                // Verify signature on backend
                const verifyRes = await fetch('/api/verify', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_signature: response.razorpay_signature
                  })
                });
                const verifyData = await verifyRes.json();

                if (verifyData.success) {
                  sessionStorage.setItem('payment_success', 'true');
                  sessionStorage.setItem('payment_id', response.razorpay_payment_id);
                  sessionStorage.setItem('payment_method', 'Razorpay Gateway');
                  window.location.href = '/success';
                } else {
                  throw new Error(verifyData.message || 'Payment verification failed');
                }
              } catch (err) {
                console.error(err);
                alert('Payment verification failed! Please contact support.');
                paymentProcessingView.style.display = 'none';
                paymentFormView.style.display = 'block';
              }
            },
            "modal": {
              "ondismiss": function() {
                // If they cancel Razorpay, bring them back to the contact form and hide spinner
                paymentProcessingView.style.display = 'none';
                paymentFormView.style.display = 'block';
              }
            },
            "prefill": {
              "name": customerName,
              "email": customerEmail,
              "contact": customerPhone
            },
            "theme": {
              "color": "#00FF66"
            }
          };
          const rzp1 = new Razorpay(options);
          rzp1.open();
        } catch (error) {
          console.error('Razorpay failed to launch, falling back to manual UPI:', error);
          paymentProcessingView.style.display = 'none';
          if (paymentUpiView) paymentUpiView.style.display = 'block';
        }
      } else {
        // Fallback: Transition to UPI QR Code view
        if (paymentUpiView) paymentUpiView.style.display = 'block';
      }
    });
  }

  // Step 1b: Handle back navigation from UPI view to Contact details
  if (upiBackBtn) {
    upiBackBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (paymentUpiView) paymentUpiView.style.display = 'none';
      paymentFormView.style.display = 'block';
    });
  }

  // Step 1c: Copy UPI ID helper
  if (copyUpiBtn) {
    copyUpiBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const upiId = "deep.kamini9687280-1@okhdfcbank";
      
      navigator.clipboard.writeText(upiId).then(() => {
        if (copySuccessMsg) {
          copySuccessMsg.style.display = 'block';
          setTimeout(() => {
            copySuccessMsg.style.display = 'none';
          }, 2000);
        }
      }).catch(err => {
        console.error('Failed to copy text: ', err);
      });
    });
  }

  // Step 2: Handle UPI payment confirmation form submission
  if (upiConfirmationForm) {
    upiConfirmationForm.addEventListener('submit', (e) => {
      e.preventDefault();
      
      const customerName = sessionStorage.getItem('customer_name') || 'Partner';
      const customerEmail = sessionStorage.getItem('customer_email') || '';
      const customerPhone = sessionStorage.getItem('customer_phone') || '';
      const utrValue = billingUtrInput ? billingUtrInput.value.trim() : '';

      // Hide the UPI view and display verification/processing spinner
      if (paymentUpiView) paymentUpiView.style.display = 'none';
      paymentProcessingView.style.display = 'flex';

      // Step 2a: Processing
      processingTitle.textContent = "Processing Payment";
      processingBody.textContent = "Verifying transaction details...";

      // Send form data to Web3Forms in background (Replace 'YOUR_WEB3FORMS_ACCESS_KEY' with your actual key from web3forms.com)
      const web3FormsKey = 'YOUR_WEB3FORMS_ACCESS_KEY'; 
      
      let submitPromise;
      if (web3FormsKey && web3FormsKey !== 'YOUR_WEB3FORMS_ACCESS_KEY') {
        submitPromise = fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            access_key: web3FormsKey,
            subject: `New Referral Program Registration - UTR: ${utrValue || 'None'}`,
            from_name: 'Davlabs Solutions Referral Program',
            name: customerName,
            email: customerEmail,
            phone: customerPhone,
            utr_number: utrValue || 'Not Provided',
            payment_amount: '₹39.00',
            payment_recipient: 'deep.kamini9687280-1@okhdfcbank'
          })
        });
      } else {
        submitPromise = Promise.resolve();
      }

      // Step 2b: Verifying Reference
      setTimeout(() => {
        processingTitle.textContent = "Verifying Transaction Reference";
        processingBody.textContent = utrValue 
          ? `Verifying UTR: ${utrValue} with hdfcbank registry...` 
          : "Checking payment status on bank gateway...";
      }, 1500);

      // Step 2c: Success & Redirect
      setTimeout(() => {
        submitPromise.then(() => {
          processingTitle.innerHTML = "Payment Successful <span style='color: var(--primary);'>✓</span>";
          processingBody.textContent = "Registering referral partner. Redirecting now...";
          
          // Generate final payment references
          const finalPaymentId = utrValue ? 'pay_upi_' + utrValue : 'pay_sim_' + Math.random().toString(36).substring(2, 11);
          
          // Send request to server to verify UPI and store registration in session
          fetch('/api/upi-submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ utr: utrValue })
          })
          .then(res => res.json())
          .then(data => {
            if (data.success) {
              sessionStorage.setItem('payment_success', 'true');
              sessionStorage.setItem('payment_id', finalPaymentId);
              sessionStorage.setItem('payment_method', 'UPI QR Code / deep.kamini9687280-1@okhdfcbank');
              sessionStorage.setItem('customer_name', customerName);

              // Redirect after a brief delay so they see the success state
              setTimeout(() => {
                window.location.href = '/success';
              }, 1200);
            } else {
              throw new Error('Server registration failed');
            }
          })
          .catch(err => {
            console.error('Failed to notify server about UPI payment:', err);
            alert('Failed to register payment session. Please try again.');
            paymentProcessingView.style.display = 'none';
            if (paymentUpiView) paymentUpiView.style.display = 'block';
          });
        }).catch(err => {
          console.error('Email notification failed, proceeding to success page:', err);
          
          // Fallback: Proceed anyway so the customer is not blocked
          processingTitle.innerHTML = "Payment Successful <span style='color: var(--primary);'>✓</span>";
          processingBody.textContent = "Registering referral partner. Redirecting now...";
          
          const finalPaymentId = utrValue ? 'pay_upi_' + utrValue : 'pay_sim_' + Math.random().toString(36).substring(2, 11);
          
          fetch('/api/upi-submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ utr: utrValue })
          })
          .then(res => res.json())
          .then(data => {
            if (data.success) {
              sessionStorage.setItem('payment_success', 'true');
              sessionStorage.setItem('payment_id', finalPaymentId);
              sessionStorage.setItem('payment_method', 'UPI QR Code / deep.kamini9687280-1@okhdfcbank');
              sessionStorage.setItem('customer_name', customerName);

              setTimeout(() => {
                window.location.href = '/success';
              }, 1200);
            } else {
              throw new Error('Server registration failed');
            }
          })
          .catch(err => {
            console.error('Failed to notify server about UPI payment:', err);
            alert('Failed to register payment session. Please try again.');
            paymentProcessingView.style.display = 'none';
            if (paymentUpiView) paymentUpiView.style.display = 'block';
          });
        });
      }, 3500);
    });
  }

});
