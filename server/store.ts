import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DbState } from './types.ts';
import { hashPassword } from './crypto.ts';
import type { FileRef } from '../src/shared/types.ts';

export const DATA_DIR = path.resolve(process.cwd(), '.data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'jams-store.json');

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function writeSampleTextFile(diskName: string, content: string): number {
  ensureDirs();
  const target = path.resolve(UPLOADS_DIR, diskName);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path');
  }
  const buf = Buffer.from(content, 'utf8');
  fs.writeFileSync(target, buf);
  return buf.byteLength;
}

function createInitialSeed(): DbState {
  const now = Date.now();
  const iso = (offsetMs = 0) => new Date(now + offsetMs).toISOString();
  const day = 86_400_000;

  const sampleNoteBytes = writeSampleTextFile(
    'seed-os-unit1-notes.txt',
    [
      'JNNCE — Department of Computer Science & Engineering',
      'Subject: Operating Systems (BCS502) — Unit 1: Process Management & CPU Scheduling',
      '',
      '1. Process States: New, Ready, Running, Waiting, Terminated.',
      '2. Process Control Block (PCB) stores PID, program counter, CPU registers, scheduling priority, and memory limits.',
      '3. Scheduling Algorithms:',
      '   - FCFS (Non-preemptive, simple queue, convoy effect risk)',
      '   - SJF / SRTF (Optimal average waiting time)',
      '   - Round Robin (Time quantum q balances response time vs context-switch overhead)',
      '   - Multilevel Feedback Queue (Adapts priority dynamically)',
      '',
      '4. Banker\'s Algorithm ensures safe resource allocation by checking Safe Sequence before granting requests.',
    ].join('\n'),
  );

  const samplePaperBytes = writeSampleTextFile(
    'seed-os-2024-qp.txt',
    [
      'Jawaharlal Nehru New College of Engineering (JNNCE), Shivamogga',
      'Fifth Semester B.E. Examination — Operating Systems (BCS502) [2024]',
      '',
      'Part A (20 Marks):',
      '1. Compare preemptive and non-preemptive scheduling with Gantt charts.',
      '2. Explain the Producer-Consumer problem using counting semaphores.',
      '',
      'Part B (30 Marks):',
      '3. Given 4 processes with burst times and priorities, compute Turnaround & Waiting Time under RR (q=4ms).',
      '4. Trace Belady\'s Anomaly in FIFO page replacement for reference string 1,2,3,4,1,2,5,1,2,3,4,5.',
    ].join('\n'),
  );

  const sampleSubmissionBytes = writeSampleTextFile(
    'seed-student-vm-submission.txt',
    [
      'Student: Aarav Sharma (4JN22CS001)',
      'Assignment: Virtual Memory Page Replacement Simulation',
      '',
      'Implemented FIFO, LRU, and Optimal replacement policies across 1,000 random page frames.',
      'Observed LRU hit ratio of 84.2% vs FIFO 76.5% on locality-heavy workloads.',
    ].join('\n'),
  );

  const sampleFeedbackBytes = writeSampleTextFile(
    'seed-feedback-vm-review.txt',
    [
      'Evaluation Review — Dr. Kavitha Rao',
      'Student: Aarav Sharma (4JN22CS001)',
      'Marks: 18 / 20',
      'Remarks: Clean simulation traces and accurate comparison table. Add working-set size sensitivity plot next time.',
    ].join('\n'),
  );

  const departments = [
    { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', active: true },
    { id: 'dept-aiml', code: 'AIML', name: 'Artificial Intelligence & Machine Learning', active: true },
    { id: 'dept-eee', code: 'EEE', name: 'Electrical & Electronics Engineering', active: true },
    { id: 'dept-me', code: 'ME', name: 'Mechanical Engineering', active: true },
    { id: 'dept-cv', code: 'CV', name: 'Civil Engineering', active: true },
  ];

  const sections = [
    { id: 'sec-a', code: 'A', active: true },
    { id: 'sec-b', code: 'B', active: true },
    { id: 'sec-c', code: 'C', active: true },
    { id: 'sec-d', code: 'D', active: true },
  ];

  const subjects = [
    { id: 'sub-dsa', code: 'BCS304', title: 'Data Structures & Algorithms', departmentId: 'dept-cse', departmentCode: 'CSE', semester: 3, active: true },
    { id: 'sub-dbms', code: 'BCS403', title: 'Database Management Systems', departmentId: 'dept-cse', departmentCode: 'CSE', semester: 4, active: true },
    { id: 'sub-os', code: 'BCS502', title: 'Operating Systems', departmentId: 'dept-cse', departmentCode: 'CSE', semester: 5, active: true },
    { id: 'sub-cn', code: 'BCS503', title: 'Computer Networks', departmentId: 'dept-cse', departmentCode: 'CSE', semester: 5, active: true },
    { id: 'sub-ml', code: 'BAI601', title: 'Machine Learning', departmentId: 'dept-aiml', departmentCode: 'AIML', semester: 6, active: true },
    { id: 'sub-ps', code: 'BEE501', title: 'Power Systems Analysis', departmentId: 'dept-eee', departmentCode: 'EEE', semester: 5, active: true },
    { id: 'sub-td', code: 'BME401', title: 'Applied Thermodynamics', departmentId: 'dept-me', departmentCode: 'ME', semester: 4, active: true },
    { id: 'sub-sa', code: 'BCV502', title: 'Structural Analysis', departmentId: 'dept-cv', departmentCode: 'CV', semester: 5, active: true },
  ];

  const studentPass = hashPassword('Student@2026');
  const lecturerPass = hashPassword('Lecturer@2026');

  const users: DbState['users'] = [
    {
      id: 'usr-stu-1',
      role: 'student',
      loginId: '4jn22cs001',
      fullName: 'Aarav Sharma',
      email: 'aarav.sharma@jnnce.ac.in',
      mobile: '9845012345',
      passwordHash: studentPass,
      status: 'active',
      mustChangePassword: false,
      tempPasswordExpiresAt: null,
      tempPasswordUsedAt: null,
      rejectionReason: null,
      uiPrefs: { theme: 'light', textSize: 'normal' },
      createdAt: iso(-20 * day),
      updatedAt: iso(-1 * day),
    },
    {
      id: 'usr-stu-2',
      role: 'student',
      loginId: '4jn22cs014',
      fullName: 'Diya Nair',
      email: 'diya.nair@jnnce.ac.in',
      mobile: '9845067890',
      passwordHash: studentPass,
      status: 'active',
      mustChangePassword: false,
      tempPasswordExpiresAt: null,
      tempPasswordUsedAt: null,
      rejectionReason: null,
      uiPrefs: { theme: 'light', textSize: 'normal' },
      createdAt: iso(-18 * day),
      updatedAt: iso(-2 * day),
    },
    {
      id: 'usr-lec-1',
      role: 'lecturer',
      loginId: 'fac-cse-01',
      fullName: 'Dr. Kavitha Rao',
      email: 'kavitha.rao@jnnce.ac.in',
      mobile: '9900112233',
      passwordHash: lecturerPass,
      status: 'active',
      mustChangePassword: false,
      tempPasswordExpiresAt: null,
      tempPasswordUsedAt: null,
      rejectionReason: null,
      uiPrefs: { theme: 'light', textSize: 'normal' },
      createdAt: iso(-30 * day),
      updatedAt: iso(-2 * day),
    },
    {
      id: 'usr-lec-2',
      role: 'lecturer',
      loginId: 'fac-cse-02',
      fullName: 'Prof. Rohan Kulkarni',
      email: 'rohan.kulkarni@jnnce.ac.in',
      mobile: '9900445566',
      passwordHash: lecturerPass,
      status: 'pending',
      mustChangePassword: false,
      tempPasswordExpiresAt: null,
      tempPasswordUsedAt: null,
      rejectionReason: null,
      uiPrefs: { theme: 'light', textSize: 'normal' },
      createdAt: iso(-1 * day),
      updatedAt: iso(-1 * day),
    },
  ];

  // Optional environment-provisioned admin (if ADMIN_PASSCODE secret is configured)
  const envAdminPass = process.env.ADMIN_PASSCODE?.trim();
  const envAdminId = (process.env.ADMIN_LOGIN_ID?.trim() || 'jnnce-admin').toLowerCase();
  if (envAdminPass) {
    users.push({
      id: 'usr-admin-env',
      role: 'admin',
      loginId: envAdminId,
      fullName: 'JAMS Connect Administrator',
      email: 'admin@jnnce.ac.in',
      mobile: '',
      passwordHash: hashPassword(envAdminPass),
      status: 'active',
      mustChangePassword: true,
      tempPasswordExpiresAt: null,
      tempPasswordUsedAt: null,
      rejectionReason: null,
      uiPrefs: { theme: 'light', textSize: 'normal' },
      createdAt: iso(-1 * day),
      updatedAt: iso(-1 * day),
    });
  }

  return {
    academicYear: '2026-27',
    departments,
    sections,
    subjects,
    users,
    enrollments: [
      {
        id: 'enr-1',
        studentId: 'usr-stu-1',
        departmentId: 'dept-cse',
        studyYear: 3,
        semester: 5,
        sectionId: 'sec-a',
        academicYear: '2026-27',
        active: true,
        reason: 'Regular semester enrollment',
        createdAt: iso(-20 * day),
      },
      {
        id: 'enr-2',
        studentId: 'usr-stu-2',
        departmentId: 'dept-cse',
        studyYear: 3,
        semester: 5,
        sectionId: 'sec-a',
        academicYear: '2026-27',
        active: true,
        reason: 'Regular semester enrollment',
        createdAt: iso(-18 * day),
      },
    ],
    lecturerProfiles: [
      { userId: 'usr-lec-1', departmentId: 'dept-cse', designation: 'Associate Professor' },
      { userId: 'usr-lec-2', departmentId: 'dept-cse', designation: 'Assistant Professor' },
    ],
    classOfferings: [
      {
        id: 'cls-os-5a',
        subjectId: 'sub-os',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: 'sec-a',
        lecturerId: 'usr-lec-1',
        academicYear: '2026-27',
      },
      {
        id: 'cls-cn-5all',
        subjectId: 'sub-cn',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: null,
        lecturerId: 'usr-lec-1',
        academicYear: '2026-27',
      },
      {
        id: 'cls-dsa-3a',
        subjectId: 'sub-dsa',
        departmentId: 'dept-cse',
        semester: 3,
        sectionId: 'sec-a',
        lecturerId: 'usr-lec-1',
        academicYear: '2026-27',
      },
    ],
    files: [
      {
        id: 'file-os-notes',
        originalName: 'BCS502_Unit1_Process_Management.txt',
        mimeType: 'text/plain',
        sizeBytes: sampleNoteBytes,
        diskName: 'seed-os-unit1-notes.txt',
        uploadedBy: 'usr-lec-1',
        createdAt: iso(-10 * day),
      },
      {
        id: 'file-os-qp',
        originalName: 'BCS502_2024_Question_Paper.txt',
        mimeType: 'text/plain',
        sizeBytes: samplePaperBytes,
        diskName: 'seed-os-2024-qp.txt',
        uploadedBy: 'usr-lec-1',
        createdAt: iso(-8 * day),
      },
      {
        id: 'file-stu-sub-2',
        originalName: '4JN22CS001_VM_Simulation.txt',
        mimeType: 'text/plain',
        sizeBytes: sampleSubmissionBytes,
        diskName: 'seed-student-vm-submission.txt',
        uploadedBy: 'usr-stu-1',
        createdAt: iso(-4 * day),
      },
      {
        id: 'file-fb-2',
        originalName: 'VM_Simulation_Review_Feedback.txt',
        mimeType: 'text/plain',
        sizeBytes: sampleFeedbackBytes,
        diskName: 'seed-feedback-vm-review.txt',
        uploadedBy: 'usr-lec-1',
        createdAt: iso(-2 * day),
      },
    ],
    resources: [
      {
        id: 'res-1',
        kind: 'notes',
        title: 'Unit 1: Process Management & CPU Scheduling',
        description: 'Complete lecture notes covering PCB, scheduling queues, and Banker\'s algorithm.',
        subjectId: 'sub-os',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: 'sec-a',
        academicYear: '2026-27',
        unit: 'Unit 1',
        videoUrl: null,
        fileId: 'file-os-notes',
        authorId: 'usr-lec-1',
        createdAt: iso(-10 * day),
      },
      {
        id: 'res-2',
        kind: 'question_paper',
        title: 'Operating Systems 2024 End-Sem Question Paper',
        description: 'Previous year university question paper with Part A & Part B scheduling problems.',
        subjectId: 'sub-os',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: null,
        academicYear: '2024-25',
        unit: 'Full Syllabus',
        videoUrl: null,
        fileId: 'file-os-qp',
        authorId: 'usr-lec-1',
        createdAt: iso(-8 * day),
      },
      {
        id: 'res-3',
        kind: 'video',
        title: 'Deadlock Avoidance & Banker\'s Algorithm Walkthrough',
        description: 'Step-by-step worked numerical example on safe sequence verification.',
        subjectId: 'sub-os',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: null,
        academicYear: '2026-27',
        unit: 'Unit 2',
        videoUrl: 'https://www.youtube-nocookie.com/embed/7g6kR2z8l7w',
        fileId: null,
        authorId: 'usr-lec-1',
        createdAt: iso(-6 * day),
      },
    ],
    assignments: [
      {
        id: 'asg-1',
        title: 'CPU Scheduling & Deadlock Analysis Report',
        instructions: 'Compare FCFS, SJF, and Round Robin (q=4ms) on the 5-process trace and submit your report.',
        subjectId: 'sub-os',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: 'sec-a',
        ownerId: 'usr-lec-1',
        dueAt: iso(4 * day),
        maxMarks: 20,
        allowResubmit: true,
        allowLate: true,
        attachmentFileId: 'file-os-notes',
        createdAt: iso(-5 * day),
      },
      {
        id: 'asg-2',
        title: 'Virtual Memory Page Replacement Simulation',
        instructions: 'Submit FIFO vs LRU page fault rate comparison table with trace summary.',
        subjectId: 'sub-os',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: 'sec-a',
        ownerId: 'usr-lec-1',
        dueAt: iso(-3 * day),
        maxMarks: 20,
        allowResubmit: false,
        allowLate: false,
        attachmentFileId: null,
        createdAt: iso(-12 * day),
      },
      {
        id: 'asg-3',
        title: 'TCP Congestion Control Lab Write-up',
        instructions: 'Document AIMD cwnd transitions across Slow Start and Fast Recovery phases.',
        subjectId: 'sub-cn',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: null,
        ownerId: 'usr-lec-1',
        dueAt: iso(7 * day),
        maxMarks: 15,
        allowResubmit: true,
        allowLate: true,
        attachmentFileId: null,
        createdAt: iso(-2 * day),
      },
    ],
    submissions: [
      {
        id: 'subm-1',
        assignmentId: 'asg-2',
        studentId: 'usr-stu-1',
        note: 'Completed FIFO, LRU, and Optimal simulations across 1,000 frame references.',
        fileId: 'file-stu-sub-2',
        submittedAt: iso(-4 * day),
        isLate: false,
        isCurrent: true,
      },
    ],
    evaluations: [
      {
        id: 'eval-1',
        submissionId: 'subm-1',
        marks: 18,
        reward: 'Top Submission',
        remarks: 'Clean simulation traces and accurate comparison table.',
        feedbackFileId: 'file-fb-2',
        evaluatedBy: 'usr-lec-1',
        evaluatedAt: iso(-2 * day),
        releasedAt: iso(-2 * day),
      },
    ],
    tests: [
      {
        id: 'test-1',
        title: 'OS Mid-Term Quiz 1',
        description: 'Covers Process Scheduling, Synchronization, and Deadlocks.',
        subjectId: 'sub-os',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: 'sec-a',
        ownerId: 'usr-lec-1',
        durationMinutes: 15,
        startsAt: iso(-2 * day),
        endsAt: iso(14 * day),
        createdAt: iso(-3 * day),
        questions: [
          {
            id: 'q1',
            prompt: 'Which scheduling algorithm minimizes average waiting time for a known set of burst times?',
            options: ['First-Come, First-Served', 'Shortest Job First', 'Round Robin', 'Priority Queue'],
            correctIndex: 1,
            marks: 2,
          },
          {
            id: 'q2',
            prompt: 'Which condition is NOT required for a deadlock to occur?',
            options: ['Mutual Exclusion', 'Hold and Wait', 'Preemption', 'Circular Wait'],
            correctIndex: 2,
            marks: 2,
          },
          {
            id: 'q3',
            prompt: 'What does Belady\'s Anomaly demonstrate?',
            options: [
              'LRU always increases page faults with more frames',
              'FIFO can produce more page faults when allocated more frames',
              'Thrashing occurs only in segmented memory',
              'TLB hit rate drops linearly with RAM size',
            ],
            correctIndex: 1,
            marks: 3,
          },
          {
            id: 'q4',
            prompt: 'In UNIX-like systems, which system call creates a new child process?',
            options: ['exec()', 'wait()', 'fork()', 'signal()'],
            correctIndex: 2,
            marks: 3,
          },
        ],
      },
      {
        id: 'test-2',
        title: 'CN Protocol Fundamentals',
        description: 'Quick checkpoint on OSI layers, IPv4 subnetting, and TCP handshake.',
        subjectId: 'sub-cn',
        departmentId: 'dept-cse',
        semester: 5,
        sectionId: null,
        ownerId: 'usr-lec-1',
        durationMinutes: 10,
        startsAt: iso(-1 * day),
        endsAt: iso(10 * day),
        createdAt: iso(-2 * day),
        questions: [
          {
            id: 'cnq1',
            prompt: 'Which transport protocol provides connection-oriented reliable byte streams?',
            options: ['UDP', 'TCP', 'ICMP', 'ARP'],
            correctIndex: 1,
            marks: 2,
          },
          {
            id: 'cnq2',
            prompt: 'How many usable host addresses exist in a /26 IPv4 subnet?',
            options: ['30', '62', '64', '126'],
            correctIndex: 1,
            marks: 3,
          },
        ],
      },
    ],
    testAttempts: [],
    announcements: [
      {
        id: 'ann-1',
        title: 'Internal Assessment Schedule — Odd Semester 2026-27',
        body: 'First Internal Assessment tests begin next Monday at 9:30 AM across all engineering departments. Students must carry their JNNCE ID cards.',
        scope: 'college',
        departmentId: null,
        departmentCode: null,
        semester: null,
        sectionId: null,
        sectionCode: null,
        subjectId: null,
        subjectCode: null,
        authorId: 'usr-lec-1',
        authorName: 'JNNCE Academic Office',
        authorRole: 'admin',
        pinned: true,
        createdAt: iso(-3 * day),
      },
      {
        id: 'ann-2',
        title: 'BCS502 Lab Submission & Viva Guidelines',
        body: 'Upload your CPU Scheduling report before Friday 5:00 PM. Include Gantt charts and waiting time calculations.',
        scope: 'class',
        departmentId: 'dept-cse',
        departmentCode: 'CSE',
        semester: 5,
        sectionId: 'sec-a',
        sectionCode: 'A',
        subjectId: 'sub-os',
        subjectCode: 'BCS502',
        authorId: 'usr-lec-1',
        authorName: 'Dr. Kavitha Rao',
        authorRole: 'lecturer',
        pinned: false,
        createdAt: iso(-1 * day),
      },
    ],
    doubts: [
      {
        id: 'dbt-1',
        studentId: 'usr-stu-1',
        subjectId: 'sub-os',
        unit: 'Unit 2 — Deadlocks',
        title: 'Difference between deadlock prevention and deadlock avoidance',
        question: 'In Banker\'s algorithm, do we need to know maximum resource claims in advance?',
        resolved: true,
        createdAt: iso(-4 * day),
        updatedAt: iso(-3 * day),
        replies: [
          {
            id: 'rep-1',
            authorName: 'Dr. Kavitha Rao',
            authorRole: 'lecturer',
            body: 'Yes. Deadlock avoidance (Banker\'s algorithm) requires each process to declare its maximum claim upfront so the OS can test whether granting a request leaves a safe state.',
            createdAt: iso(-3 * day),
          },
        ],
      },
      {
        id: 'dbt-2',
        studentId: 'usr-stu-1',
        subjectId: 'sub-cn',
        unit: 'Unit 3 — Transport Layer',
        title: 'TCP Fast Retransmit trigger',
        question: 'Why does TCP trigger Fast Retransmit after 3 duplicate ACKs instead of 1?',
        resolved: false,
        createdAt: iso(-1 * day),
        updatedAt: iso(-1 * day),
        replies: [],
      },
    ],
    calendarEvents: [
      {
        id: 'cal-1',
        title: 'First Internal Assessment (IA-1) Begins',
        category: 'exam',
        startsAt: iso(5 * day),
        endsAt: iso(7 * day),
        location: 'Academic Block A & B',
        description: 'Morning session 9:30 AM – 11:00 AM.',
        departmentId: null,
        departmentCode: null,
        semester: null,
      },
      {
        id: 'cal-2',
        title: 'CSE Technical Seminar: Distributed Systems',
        category: 'seminar',
        startsAt: iso(2 * day),
        endsAt: iso(2 * day + 7_200_000),
        location: 'JNNCE Auditorium',
        description: 'Guest lecture for 5th semester CSE & AIML students.',
        departmentId: 'dept-cse',
        departmentCode: 'CSE',
        semester: 5,
      },
    ],
    passwordResets: [
      {
        id: 'pr-1',
        role: 'student',
        loginId: '4jn22cs014',
        fullName: 'Diya Nair',
        reason: 'Forgot password after changing phone.',
        status: 'pending',
        requestedAt: iso(-6 * 3_600_000),
      },
    ],
    notifications: [
      {
        id: 'notif-1',
        userId: 'usr-stu-1',
        title: 'Evaluation Released: Virtual Memory Page Replacement Simulation',
        body: 'Marks: 18/20 · Top Submission. Open Feedback to review remarks.',
        href: '/student/assignments',
        read: false,
        createdAt: iso(-2 * day),
      },
      {
        id: 'notif-2',
        userId: 'usr-stu-1',
        title: 'New Quiz Open: OS Mid-Term Quiz 1',
        body: '15 minute timed quiz is now open for CSE Semester 5 Section A.',
        href: '/student/tests',
        read: false,
        createdAt: iso(-1 * day),
      },
    ],
    bookmarks: [{ userId: 'usr-stu-1', resourceId: 'res-1' }],
    auditLogs: [
      {
        id: 'aud-1',
        actorRole: 'system',
        actorLoginId: 'system',
        action: 'seed.initialized',
        entityType: 'platform',
        entityId: '2026-27',
        summary: 'Initialized JNNCE reference departments, sections, and sample academic data.',
        createdAt: iso(-20 * day),
      },
    ],
    sessions: [],
  };
}

let cachedState: DbState | null = null;

export function getDb(): DbState {
  if (cachedState) return cachedState;
  ensureDirs();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as DbState;
      // Sync optional env admin if configured and missing
      const envAdminPass = process.env.ADMIN_PASSCODE?.trim();
      const envAdminId = (process.env.ADMIN_LOGIN_ID?.trim() || 'jnnce-admin').toLowerCase();
      if (envAdminPass && !parsed.users.some((u) => u.role === 'admin')) {
        parsed.users.push({
          id: 'usr-admin-env',
          role: 'admin',
          loginId: envAdminId,
          fullName: 'JAMS Connect Administrator',
          email: 'admin@jnnce.ac.in',
          mobile: '',
          passwordHash: hashPassword(envAdminPass),
          status: 'active',
          mustChangePassword: true,
          tempPasswordExpiresAt: null,
          tempPasswordUsedAt: null,
          rejectionReason: null,
          uiPrefs: { theme: 'light', textSize: 'normal' },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        saveDb(parsed);
      }
      cachedState = parsed;
      return cachedState;
    } catch {
      // Fall through to clean re-seed if file corrupted
    }
  }
  cachedState = createInitialSeed();
  saveDb(cachedState);
  return cachedState;
}

export function saveDb(next: DbState = getDb()) {
  ensureDirs();
  cachedState = next;
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function getFileRef(db: DbState, fileId: string | null | undefined): FileRef | null {
  if (!fileId) return null;
  const f = db.files.find((x) => x.id === fileId);
  if (!f) return null;
  return {
    id: f.id,
    name: f.originalName,
    mimeType: f.mimeType,
    size: f.sizeBytes,
  };
}

export function addAudit(
  db: DbState,
  actorRole: string,
  actorLoginId: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
) {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    actorRole,
    actorLoginId,
    action,
    entityType,
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs.length = 500;
  }
}

export function pushNotification(
  db: DbState,
  userId: string,
  title: string,
  body: string,
  href: string,
) {
  db.notifications.unshift({
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    title,
    body,
    href,
    read: false,
    createdAt: new Date().toISOString(),
  });
}
