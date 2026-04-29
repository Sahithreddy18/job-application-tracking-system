const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── In-Memory Users ──────────────────────────────────────────────────────────
let users = [
  {
    id: 'demo-user-001',
    firstName: 'Demo',
    lastName: 'User',
    email: 'demo@jobtrackr.com',
    password: 'demo123',
    createdAt: new Date().toISOString()
  }
];

let sessions = {}; // token -> userId

function generateToken() {
  return uuidv4() + '-' + Date.now();
}

function authMiddleware(req, res, next) {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token || !sessions[token]) {
    return res.status(401).json({ success: false, message: 'Unauthorized. Please log in.' });
  }
  req.userId = sessions[token];
  next();
}

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

app.post('/api/auth/signup', (req, res) => {
  const { firstName, lastName, email, password } = req.body;
  if (!firstName || !email || !password)
    return res.status(400).json({ success: false, message: 'First name, email and password are required.' });
  if (password.length < 6)
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });

  const exists = users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (exists)
    return res.status(409).json({ success: false, message: 'An account with this email already exists.' });

  const newUser = {
    id: uuidv4(),
    firstName: firstName.trim(),
    lastName: (lastName || '').trim(),
    email: email.trim().toLowerCase(),
    password,
    createdAt: new Date().toISOString()
  };
  users.push(newUser);

  const token = generateToken();
  sessions[token] = newUser.id;

  res.status(201).json({
    success: true,
    message: 'Account created successfully!',
    token,
    user: { id: newUser.id, firstName: newUser.firstName, lastName: newUser.lastName, email: newUser.email }
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ success: false, message: 'Email and password are required.' });

  const user = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
  if (!user)
    return res.status(401).json({ success: false, message: 'Incorrect email or password.' });

  const token = generateToken();
  sessions[token] = user.id;

  res.json({
    success: true,
    message: 'Login successful!',
    token,
    user: { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email }
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = req.headers['authorization']?.split(' ')[1];
  if (token) delete sessions[token];
  res.json({ success: true, message: 'Logged out successfully.' });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = users.find(u => u.id === req.userId);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
  res.json({ success: true, user: { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email } });
});

// ─── Per-user data ────────────────────────────────────────────────────────────
let applicationsByUser = {};
let remindersByUser = {};

function getSampleApps(userId) {
  return [
    { id: uuidv4(), userId, company: 'Google', role: 'Software Engineer Intern', location: 'Bangalore, India', source: 'LinkedIn', status: 'Interview', appliedDate: '2025-04-01', followUpDate: '2025-04-15', notes: 'Technical round scheduled', salary: '80000', link: 'https://careers.google.com' },
    { id: uuidv4(), userId, company: 'Infosys', role: 'Junior Developer', location: 'Pune, India', source: 'Naukri', status: 'Applied', appliedDate: '2025-04-05', followUpDate: '2025-04-20', notes: 'Waiting for response', salary: '45000', link: '' },
    { id: uuidv4(), userId, company: 'Wipro', role: 'Frontend Developer', location: 'Remote', source: 'Company Portal', status: 'Offer', appliedDate: '2025-03-20', followUpDate: '', notes: 'Got offer letter! Salary negotiation pending.', salary: '60000', link: '' },
    { id: uuidv4(), userId, company: 'TCS', role: 'Full Stack Developer', location: 'Mumbai, India', source: 'Indeed', status: 'Rejected', appliedDate: '2025-03-15', followUpDate: '', notes: 'Not selected after HR round', salary: '55000', link: '' },
    { id: uuidv4(), userId, company: 'Flipkart', role: 'Backend Engineer', location: 'Bangalore, India', source: 'LinkedIn', status: 'Shortlisted', appliedDate: '2025-04-10', followUpDate: '2025-04-25', notes: 'Resume shortlisted, awaiting interview call', salary: '70000', link: '' }
  ];
}

function getUserApps(userId) {
  if (!applicationsByUser[userId]) applicationsByUser[userId] = getSampleApps(userId);
  return applicationsByUser[userId];
}

function getUserReminders(userId) {
  if (!remindersByUser[userId]) remindersByUser[userId] = [];
  return remindersByUser[userId];
}

// ─── APPLICATIONS (protected) ─────────────────────────────────────────────────

app.get('/api/applications', authMiddleware, (req, res) => {
  const { status, source, search } = req.query;
  let result = [...getUserApps(req.userId)];
  if (status && status !== 'All') result = result.filter(a => a.status === status);
  if (source && source !== 'All') result = result.filter(a => a.source === source);
  if (search) {
    const q = search.toLowerCase();
    result = result.filter(a => a.company.toLowerCase().includes(q) || a.role.toLowerCase().includes(q) || (a.location || '').toLowerCase().includes(q));
  }
  res.json({ success: true, data: result, total: result.length });
});

app.get('/api/applications/:id', authMiddleware, (req, res) => {
  const a = getUserApps(req.userId).find(a => a.id === req.params.id);
  if (!a) return res.status(404).json({ success: false, message: 'Not found' });
  res.json({ success: true, data: a });
});

app.post('/api/applications', authMiddleware, (req, res) => {
  const { company, role, location, source, status, appliedDate, followUpDate, notes, salary, link } = req.body;
  if (!company || !role) return res.status(400).json({ success: false, message: 'Company and Role are required' });
  const newApp = { id: uuidv4(), userId: req.userId, company, role, location: location || '', source: source || 'Other', status: status || 'Applied', appliedDate: appliedDate || new Date().toISOString().split('T')[0], followUpDate: followUpDate || '', notes: notes || '', salary: salary || '', link: link || '' };
  getUserApps(req.userId).unshift(newApp);
  res.status(201).json({ success: true, data: newApp, message: 'Application added successfully' });
});

app.put('/api/applications/:id', authMiddleware, (req, res) => {
  const apps = getUserApps(req.userId);
  const idx = apps.findIndex(a => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Not found' });
  apps[idx] = { ...apps[idx], ...req.body, id: req.params.id, userId: req.userId };
  res.json({ success: true, data: apps[idx], message: 'Updated successfully' });
});

app.delete('/api/applications/:id', authMiddleware, (req, res) => {
  const apps = getUserApps(req.userId);
  const idx = apps.findIndex(a => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Not found' });
  apps.splice(idx, 1);
  res.json({ success: true, message: 'Deleted successfully' });
});

// ─── ANALYTICS (protected) ────────────────────────────────────────────────────

app.get('/api/analytics', authMiddleware, (req, res) => {
  const apps = getUserApps(req.userId);
  const total = apps.length;
  const statusCounts = {}, sourceCounts = {}, monthlyData = {};
  apps.forEach(a => {
    statusCounts[a.status] = (statusCounts[a.status] || 0) + 1;
    sourceCounts[a.source] = (sourceCounts[a.source] || 0) + 1;
    if (a.appliedDate) { const m = a.appliedDate.substring(0, 7); monthlyData[m] = (monthlyData[m] || 0) + 1; }
  });
  const responseRate = total > 0 ? Math.round(((statusCounts['Interview'] || 0) + (statusCounts['Shortlisted'] || 0) + (statusCounts['Offer'] || 0)) / total * 100) : 0;
  const offerRate = total > 0 ? Math.round((statusCounts['Offer'] || 0) / total * 100) : 0;
  res.json({ success: true, data: { total, statusCounts, sourceCounts, monthlyData, responseRate, offerRate } });
});

// ─── REMINDERS (protected) ────────────────────────────────────────────────────

app.get('/api/reminders', authMiddleware, (req, res) => {
  const upcoming = getUserReminders(req.userId).filter(r => !r.completed).sort((a, b) => new Date(a.date) - new Date(b.date));
  res.json({ success: true, data: upcoming });
});

app.post('/api/reminders', authMiddleware, (req, res) => {
  const { title, date, time, type, applicationId } = req.body;
  if (!title || !date) return res.status(400).json({ success: false, message: 'Title and date required' });
  const reminder = { id: uuidv4(), userId: req.userId, applicationId: applicationId || null, title, date, time: time || '09:00', type: type || 'General', completed: false };
  getUserReminders(req.userId).push(reminder);
  res.status(201).json({ success: true, data: reminder, message: 'Reminder set!' });
});

app.put('/api/reminders/:id/complete', authMiddleware, (req, res) => {
  const r = getUserReminders(req.userId).find(r => r.id === req.params.id);
  if (!r) return res.status(404).json({ success: false, message: 'Not found' });
  r.completed = true;
  res.json({ success: true, message: 'Done!' });
});

app.delete('/api/reminders/:id', authMiddleware, (req, res) => {
  remindersByUser[req.userId] = getUserReminders(req.userId).filter(r => r.id !== req.params.id);
  res.json({ success: true, message: 'Deleted' });
});

// ─── SERVE FRONTEND ───────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🚀 Job Tracker running at: http://localhost:${PORT}`);
  console.log(`📧 Demo login → email: demo@jobtrackr.com  |  password: demo123\n`);
});