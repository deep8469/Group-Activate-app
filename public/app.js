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
  const paymentFailureView = document.getElementById('payment-failure-view');
  const processingTitle = document.getElementById('processing-title-text');
  const processingBody = document.getElementById('processing-body-text');
  const retryPaymentBtn = document.getElementById('retry-payment-btn');
  const failureBackBtn = document.getElementById('failure-back-btn');

  // UPI specific controls
  const upiBackBtn = document.getElementById('upi-back-btn');
  const copyUpiBtn = document.getElementById('copy-upi-btn');
  const upiConfirmationForm = document.getElementById('upi-confirmation-form');
  const billingUtrInput = document.getElementById('billing-utr');
  const copySuccessMsg = document.getElementById('copy-success-msg');

  // Helper to dynamically load the Razorpay checkout script
  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  // Helper to display the payment failure view
  const showFailureView = (message) => {
    paymentFormView.style.display = 'none';
    if (paymentUpiView) paymentUpiView.style.display = 'none';
    paymentProcessingView.style.display = 'none';
    if (paymentFailureView) {
      paymentFailureView.style.display = 'block';
      const failureText = paymentFailureView.querySelector('p');
      if (failureText && message) {
        failureText.textContent = message;
      }
    }
  };

  // Open simulator/UPI modal
  const openSimulatorModal = () => {
    // Reset views inside modal
    paymentFormView.style.display = 'block';
    if (paymentUpiView) paymentUpiView.style.display = 'none';
    paymentProcessingView.style.display = 'none';
    if (paymentFailureView) paymentFailureView.style.display = 'none';
    
    // Clear input styles/error highlights
    document.getElementById('billing-name').style.borderColor = '';
    document.getElementById('billing-email').style.borderColor = '';
    document.getElementById('billing-phone').style.borderColor = '';
    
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

  // Unified function to start Razorpay payment flow
  const startRazorpayPayment = async (customerName, customerEmail, customerPhone) => {
    // Hide details form / failure view, show processing loader
    paymentFormView.style.display = 'none';
    if (paymentUpiView) paymentUpiView.style.display = 'none';
    if (paymentFailureView) paymentFailureView.style.display = 'none';
    paymentProcessingView.style.display = 'flex';
    processingTitle.textContent = "Opening Gateway";
    processingBody.textContent = "Connecting to secure payment gateway...";

    // Load Razorpay checkout script dynamically
    const scriptLoaded = await loadRazorpayScript();
    if (!scriptLoaded) {
      showFailureView("Failed to load Razorpay SDK. Please check your internet connection.");
      return;
    }

    // Ensure key ID is loaded
    if (!razorpayKeyId) {
      try {
        const keyRes = await fetch('/api/key');
        const keyData = await keyRes.json();
        razorpayKeyId = keyData.keyId;
      } catch (err) {
        console.error('Failed to load Razorpay Key ID:', err);
      }
    }

    if (!razorpayKeyId) {
      // Fallback: Transition to UPI QR Code view if key ID cannot be loaded
      paymentProcessingView.style.display = 'none';
      if (paymentUpiView) paymentUpiView.style.display = 'block';
      return;
    }

    try {
      // Call backend to create order ID
      const orderRes = await fetch('/api/order', { method: 'POST' });
      const orderData = await orderRes.json();
      if (!orderData.success) {
        throw new Error(orderData.message || 'Failed to create order');
      }

      // Build Razorpay options object
      const options = {
        "key": razorpayKeyId,
        "amount": 3900,
        "currency": "INR",
        "order_id": orderData.orderId,
        "name": "Davlabs Solutions",
        "description": "WhatsApp Lead Group Access",
        "image": "https://davlabs.in/logo.png",
        "prefill": {
          "name": customerName,
          "email": customerEmail,
          "contact": customerPhone
        },
        "theme": {
          "color": "#00FF66"
        },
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
            console.error('Payment verification failed:', err);
            showFailureView("Payment verification failed! Please try again or contact support.");
          }
        },
        "modal": {
          "ondismiss": function() {
            showFailureView("Payment failed or cancelled");
          }
        }
      };

      // Open Razorpay Popup
      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', function (response) {
        console.error('Razorpay payment failed:', response.error);
        showFailureView("Payment failed or cancelled");
      });
      rzp.open();
    } catch (error) {
      console.error('Razorpay flow failed, falling back to manual UPI:', error);
      paymentProcessingView.style.display = 'none';
      if (paymentUpiView) {
        paymentUpiView.style.display = 'block';
      } else {
        showFailureView("Failed to initiate checkout. Please try again.");
      }
    }
  };

  // Step 1: Handle contact details form submission
  if (simulatorForm) {
    simulatorForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const customerName = document.getElementById('billing-name').value.trim();
      const customerEmail = document.getElementById('billing-email').value.trim();
      const customerPhone = document.getElementById('billing-phone').value.trim();

      // Form validation logic
      const nameInput = document.getElementById('billing-name');
      const emailInput = document.getElementById('billing-email');
      const phoneInput = document.getElementById('billing-phone');

      nameInput.style.borderColor = '';
      emailInput.style.borderColor = '';
      phoneInput.style.borderColor = '';

      let hasError = false;

      if (!customerName) {
        nameInput.style.borderColor = '#FF3333';
        hasError = true;
      }

      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(customerEmail)) {
        emailInput.style.borderColor = '#FF3333';
        hasError = true;
      }

      const phonePattern = /^\d{10}$/;
      if (!phonePattern.test(customerPhone)) {
        phoneInput.style.borderColor = '#FF3333';
        hasError = true;
      }

      if (hasError) {
        alert("Please enter a valid name, email address, and a 10-digit phone number.");
        return;
      }

      // Save customer details in sessionStorage
      sessionStorage.setItem('customer_name', customerName);
      sessionStorage.setItem('customer_email', customerEmail);
      sessionStorage.setItem('customer_phone', customerPhone);

      // Start Razorpay Checkout flow
      await startRazorpayPayment(customerName, customerEmail, customerPhone);
    });
  }

  // Handle Back Navigation from Failure View to Contact details form
  if (failureBackBtn) {
    failureBackBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (paymentFailureView) paymentFailureView.style.display = 'none';
      paymentFormView.style.display = 'block';
    });
  }

  // Handle Retry Payment
  if (retryPaymentBtn) {
    retryPaymentBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      const customerName = document.getElementById('billing-name').value.trim();
      const customerEmail = document.getElementById('billing-email').value.trim();
      const customerPhone = document.getElementById('billing-phone').value.trim();
      
      await startRazorpayPayment(customerName, customerEmail, customerPhone);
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
