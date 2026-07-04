require('dotenv').config();
const express = require('express');
const session = require('express-session');
const Razorpay = require('razorpay');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize Razorpay SDK
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Middleware for parsing JSON and urlencoded data
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Express Session Middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'davlabs_default_session_secret_xyz',
  resave: false,
  saveUninitialized: true,
  cookie: {
    secure: false, // Set to true in HTTPS production
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Route to check server health
app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date() });
});

// Route to get Razorpay public Key ID
app.get('/api/key', (req, res) => {
  res.json({ keyId: process.env.RAZORPAY_KEY_ID });
});

// Route to create a Razorpay order securely
app.post('/api/order', async (req, res) => {
  try {
    const options = {
      amount: 3900, // ₹39 in paise
      currency: 'INR',
      receipt: `receipt_order_${Date.now()}`
    };

    const order = await razorpay.orders.create(options);
    res.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency
    });
  } catch (error) {
    console.error('Error creating Razorpay order:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create payment order',
      error: error.message
    });
  }
});

// Route to verify Razorpay signature on server
app.post('/api/verify', (req, res) => {
  const { razorpay_payment_id, razorpay_order_id, razorpay_signature } = req.body;

  if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
    return res.status(400).json({ success: false, message: 'Missing payment details' });
  }

  // Generate verified signature using secret key
  const hmac = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET);
  hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
  const generated_signature = hmac.digest('hex');

  if (generated_signature === razorpay_signature) {
    // Save payment verification in session
    req.session.paymentVerified = true;
    req.session.paymentId = razorpay_payment_id;
    req.session.paymentMethod = 'Razorpay Gateway';
    res.json({ success: true });
  } else {
    console.error('Razorpay signature verification failed');
    res.status(400).json({ success: false, message: 'Invalid payment signature' });
  }
});

// Route to register pending UPI payments in session
app.post('/api/upi-submit', (req, res) => {
  const { utr } = req.body;
  req.session.paymentVerified = true;
  req.session.paymentId = utr ? `pay_upi_${utr}` : `pay_sim_${Math.random().toString(36).substring(2, 11)}`;
  req.session.paymentMethod = 'UPI QR Code / deep.kamini9687280-1@okhdfcbank';
  res.json({ success: true });
});

// Route to serve the success page securely
app.get('/success', (req, res) => {
  if (req.session && req.session.paymentVerified) {
    res.sendFile(path.join(__dirname, 'views', 'success.html'));
  } else {
    // If not verified, redirect to homepage
    res.redirect('/');
  }
});

// Serve frontend static assets from public/ folder
app.use(express.static(path.join(__dirname, 'public')));

// Catch-all route to redirect back to home
app.get('*', (req, res) => {
  res.redirect('/');
});

// Start the server
app.listen(PORT, () => {
  console.log(`==================================================`);
  console.log(`  Server is running on http://localhost:${PORT}`);
  console.log(`  Razorpay Key ID: ${process.env.RAZORPAY_KEY_ID}`);
  console.log(`==================================================`);
});
