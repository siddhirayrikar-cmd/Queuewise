require('dotenv').config();
const Organization = require('../models/Organization');
const Office = require('../models/Office');
const Department = require('../models/Department');
const Service = require('../models/Service');
const Counter = require('../models/Counter');
const Queue = require('../models/Queue');
const QueueUpdate = require('../models/QueueUpdate');
const VisitorObservation = require('../models/VisitorObservation');
const Feedback = require('../models/Feedback');
const { User } = require('../models/User');
const { connectDB, disconnectDB } = require('../config/db');

async function seedDatabase({ silent = false } = {}) {
  await Promise.all([
    Organization.deleteMany({}),
    Office.deleteMany({}),
    Department.deleteMany({}),
    Service.deleteMany({}),
    Counter.deleteMany({}),
    Queue.deleteMany({}),
    QueueUpdate.deleteMany({}),
    VisitorObservation.deleteMany({}),
    Feedback.deleteMany({}),
    User.deleteMany({}),
  ]);

  const passwordHash = await User.hashPassword('Password123!');

  // 1. Banking Organizations
  const [sahyadriBank, deccanBank, apexBank] = await Organization.create([
    {
      name: 'Sahyadri National Bank',
      type: 'BANK',
      description: 'Full-service retail, mortgage, and SME banking network.',
      contactEmail: 'ops@sahyadribank.in',
    },
    {
      name: 'Deccan Metro Cooperative Bank',
      type: 'COOPERATIVE_BANK',
      description: 'Urban cooperative banking, lockers, and MSME credit.',
      contactEmail: 'support@deccanmetrobank.in',
    },
    {
      name: 'Apex Commercial & Forex Bank',
      type: 'BANK',
      description: 'Corporate treasury, trade finance, and foreign exchange.',
      contactEmail: 'desk@apexforex.in',
    },
  ]);

  // 2. Bank Branches (Offices)
  const [shivajinagarBranch, kothrudBranch, campBranch] = await Office.create([
    {
      organizationId: sahyadriBank._id,
      name: 'Sahyadri National Bank — Shivajinagar Main',
      category: 'Retail Branch',
      address: 'FC Road, Near Goodluck Chowk',
      city: 'Pune',
      operatingHours: '09:30 AM - 04:30 PM',
    },
    {
      organizationId: sahyadriBank._id,
      name: 'Sahyadri National Bank — Kothrud Loans Hub',
      category: 'Loans & Mortgage',
      address: 'Karve Road, Near Ideal Colony',
      city: 'Pune',
      operatingHours: '10:00 AM - 05:00 PM',
    },
    {
      organizationId: deccanBank._id,
      name: 'Deccan Metro Bank — Camp Corporate & Forex',
      category: 'Corporate & Forex',
      address: 'MG Road, Camp Commercial Plaza',
      city: 'Pune',
      operatingHours: '09:30 AM - 04:30 PM',
    },
  ]);

  // 3. Users (4-tier RBAC)
  const [superAdmin, bankAdmin, tellerStaff, loansStaff, customerUser] = await User.create([
    {
      name: 'Platform Super Admin',
      email: 'superadmin@queuewise.io',
      passwordHash,
      role: 'SUPER_ADMIN',
    },
    {
      name: 'Meera Deshmukh (Branch Manager)',
      email: 'admin.bank@queuewise.io',
      passwordHash,
      role: 'ORGANIZATION_ADMIN',
      organizationId: sahyadriBank._id,
      officeId: shivajinagarBranch._id,
    },
    {
      name: 'Priya S. (Senior Teller)',
      email: 'staff.teller@queuewise.io',
      passwordHash,
      role: 'STAFF',
      organizationId: sahyadriBank._id,
      officeId: shivajinagarBranch._id,
    },
    {
      name: 'Rahul K. (Loan Officer)',
      email: 'staff.loans@queuewise.io',
      passwordHash,
      role: 'STAFF',
      organizationId: sahyadriBank._id,
      officeId: kothrudBranch._id,
    },
    {
      name: 'Rohan Customer',
      email: 'customer@queuewise.io',
      passwordHash,
      role: 'PUBLIC_USER',
    },
  ]);

  // 4. Banking Departments
  const [tellerDept, kycDept, loanDept, lockerDept, forexDept] = await Department.create([
    {
      officeId: shivajinagarBranch._id,
      name: 'Cash & Teller Services',
      description: 'Cash deposits, withdrawals, cheque clearing, and passbooks',
    },
    {
      officeId: shivajinagarBranch._id,
      name: 'Account & KYC Desk',
      description: 'New accounts, KYC updates, and debit/credit card services',
    },
    {
      officeId: kothrudBranch._id,
      name: 'Home & Personal Loans',
      description: 'Loan sanction, EMI restructuring, and property verification',
    },
    {
      officeId: kothrudBranch._id,
      name: 'Safe Deposit Lockers',
      description: 'Locker access, KYC compliance, and vault operations',
    },
    {
      officeId: campBranch._id,
      name: 'Forex & Trade Remittance',
      description: 'SWIFT wire transfers, travel cards, and currency exchange',
    },
  ]);

  // 5. Counters
  await Counter.create([
    { officeId: shivajinagarBranch._id, departmentId: tellerDept._id, name: 'Teller 1', status: 'OPEN', assignedStaffId: tellerStaff._id },
    { officeId: shivajinagarBranch._id, departmentId: tellerDept._id, name: 'Teller 2', status: 'OPEN' },
    { officeId: shivajinagarBranch._id, departmentId: tellerDept._id, name: 'Teller 3', status: 'CLOSED' },
    { officeId: shivajinagarBranch._id, departmentId: kycDept._id, name: 'KYC Desk 1', status: 'OPEN' },
    { officeId: shivajinagarBranch._id, departmentId: kycDept._id, name: 'KYC Desk 2', status: 'OPEN' },
    { officeId: kothrudBranch._id, departmentId: loanDept._id, name: 'Loan Desk A', status: 'OPEN', assignedStaffId: loansStaff._id },
    { officeId: kothrudBranch._id, departmentId: loanDept._id, name: 'Loan Desk B', status: 'CLOSED' },
    { officeId: kothrudBranch._id, departmentId: lockerDept._id, name: 'Vault 1', status: 'OPEN' },
    { officeId: campBranch._id, departmentId: forexDept._id, name: 'Forex 1', status: 'OPEN' },
    { officeId: campBranch._id, departmentId: forexDept._id, name: 'Forex 2', status: 'OPEN' },
    { officeId: campBranch._id, departmentId: forexDept._id, name: 'Forex 3', status: 'CLOSED' },
  ]);

  // 6. Banking Services
  const [cashSvc, chequeSvc, kycSvc, homeLoanSvc, lockerSvc, forexSvc] = await Service.create([
    {
      officeId: shivajinagarBranch._id,
      departmentId: tellerDept._id,
      name: 'Cash Deposit / Withdrawal',
      description: 'Standard counter cash transactions & NEFT/RTGS slips',
      avgServiceTimeMinutes: 5,
    },
    {
      officeId: shivajinagarBranch._id,
      departmentId: tellerDept._id,
      name: 'Demand Draft & Cheque Clearing',
      description: 'DD issuance and outward cheque deposits',
      avgServiceTimeMinutes: 4,
    },
    {
      officeId: shivajinagarBranch._id,
      departmentId: kycDept._id,
      name: 'KYC & Card Services',
      description: 'Aadhaar/PAN re-KYC, debit card replacement & PIN reset',
      avgServiceTimeMinutes: 6,
    },
    {
      officeId: kothrudBranch._id,
      departmentId: loanDept._id,
      name: 'Home & Personal Loan Desk',
      description: 'Document submission and loan officer consultation',
      avgServiceTimeMinutes: 10,
    },
    {
      officeId: kothrudBranch._id,
      departmentId: lockerDept._id,
      name: 'Locker Access & Operations',
      description: 'Customer vault entry and signature verification',
      avgServiceTimeMinutes: 5,
    },
    {
      officeId: campBranch._id,
      departmentId: forexDept._id,
      name: 'SWIFT Wire & Currency Exchange',
      description: 'International remittance and forex travel card loading',
      avgServiceTimeMinutes: 7,
    },
  ]);

  // 7. Live Queues
  const now = new Date();
  const queues = await Queue.create([
    {
      serviceId: cashSvc._id,
      officeId: shivajinagarBranch._id,
      departmentId: tellerDept._id,
      currentSize: 12,
      avgServiceTime: 5,
      activeCounters: 2,
      lastOfficialUpdateAt: new Date(now.getTime() - 3 * 60000),
      updatedBy: tellerStaff._id,
    },
    {
      serviceId: chequeSvc._id,
      officeId: shivajinagarBranch._id,
      departmentId: tellerDept._id,
      currentSize: 4,
      avgServiceTime: 4,
      activeCounters: 2,
      lastOfficialUpdateAt: new Date(now.getTime() - 5 * 60000),
      updatedBy: tellerStaff._id,
    },
    {
      serviceId: kycSvc._id,
      officeId: shivajinagarBranch._id,
      departmentId: kycDept._id,
      currentSize: 6,
      avgServiceTime: 6,
      activeCounters: 2,
      lastOfficialUpdateAt: new Date(now.getTime() - 7 * 60000),
      updatedBy: bankAdmin._id,
    },
    {
      serviceId: homeLoanSvc._id,
      officeId: kothrudBranch._id,
      departmentId: loanDept._id,
      currentSize: 4,
      avgServiceTime: 10,
      activeCounters: 1,
      isDelayed: true,
      delayReason: 'Core Banking / CBS Slowdown',
      lastOfficialUpdateAt: new Date(now.getTime() - 4 * 60000),
      updatedBy: loansStaff._id,
    },
    {
      serviceId: lockerSvc._id,
      officeId: kothrudBranch._id,
      departmentId: lockerDept._id,
      currentSize: 2,
      avgServiceTime: 5,
      activeCounters: 1,
      lastOfficialUpdateAt: new Date(now.getTime() - 10 * 60000),
      updatedBy: loansStaff._id,
    },
    {
      serviceId: forexSvc._id,
      officeId: campBranch._id,
      departmentId: forexDept._id,
      currentSize: 8,
      avgServiceTime: 7,
      activeCounters: 2,
      lastOfficialUpdateAt: new Date(now.getTime() - 6 * 60000),
      updatedBy: superAdmin._id,
    },
  ]);

  // 8. Historical QueueUpdates for Peak-Hour Analytics
  const sampleHours = [9, 10, 11, 12, 13, 14, 15, 16];
  const sampleSizes = [4, 9, 15, 13, 8, 7, 4, 3];
  const historyDocs = [];

  for (let dayOffset = 0; dayOffset < 5; dayOffset += 1) {
    sampleHours.forEach((hr, idx) => {
      const ts = new Date(now);
      ts.setDate(now.getDate() - dayOffset);
      ts.setHours(hr, 20, 0, 0);
      const sz = Math.max(2, sampleSizes[idx] + (dayOffset % 3) - 1);
      const wait = Math.round((sz / 2) * 5);
      historyDocs.push({
        queueId: queues[0]._id,
        serviceId: cashSvc._id,
        officeId: shivajinagarBranch._id,
        departmentId: tellerDept._id,
        previousSize: Math.max(0, sz - 2),
        newSize: sz,
        avgServiceTime: 5,
        activeCounters: 2,
        estimatedWaitMin: Math.max(0, wait - 5),
        estimatedWaitMax: wait + 5,
        updatedBy: tellerStaff._id,
        createdAt: ts,
        updatedAt: ts,
      });
    });
  }
  await QueueUpdate.insertMany(historyDocs);

  // 9. Sample Customer Observations & Feedback
  await VisitorObservation.create([
    {
      officeId: shivajinagarBranch._id,
      serviceId: cashSvc._id,
      userId: customerUser._id,
      crowdLevel: 'MODERATE',
      observedWaitMinutes: 28,
      note: 'Teller 1 & 2 moving steadily.',
    },
    {
      officeId: kothrudBranch._id,
      serviceId: homeLoanSvc._id,
      userId: customerUser._id,
      crowdLevel: 'HIGH',
      observedWaitMinutes: 45,
      note: 'Only 1 loan officer desk open right now.',
    },
  ]);

  await Feedback.create([
    {
      officeId: shivajinagarBranch._id,
      serviceId: cashSvc._id,
      userId: customerUser._id,
      rating: 5,
      accuracy: 'ACCURATE',
      comment: 'Estimated 25-35 mins and cash deposit finished in 27 mins.',
    },
    {
      officeId: kothrudBranch._id,
      serviceId: homeLoanSvc._id,
      userId: customerUser._id,
      rating: 4,
      accuracy: 'SLIGHTLY_OFF',
      comment: 'CBS delay notice saved me an unnecessary trip.',
    },
  ]);

  if (!silent) {
    console.log('QueueWise Banking database seeded successfully!');
    console.log('Demo accounts (password: Password123!):');
    console.log('  SUPER_ADMIN        : superadmin@queuewise.io');
    console.log('  ORGANIZATION_ADMIN : admin.bank@queuewise.io');
    console.log('  STAFF (Teller)     : staff.teller@queuewise.io');
    console.log('  STAFF (Loans)      : staff.loans@queuewise.io');
    console.log('  PUBLIC_USER        : customer@queuewise.io');
  }
}

if (require.main === module) {
  connectDB()
    .then(() => seedDatabase())
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
