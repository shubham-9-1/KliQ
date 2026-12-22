export const STUDENT_PROFILE_STORAGE_KEY = 'kliq-demo-student-profile-v1'

export const academicConfiguration = {
  university: { id: 'kliq-university-demo', name: 'KliQ University Demo' },
  emailDomain: 'students.example.edu',
  departments: [
    { id: 'department-computing-demo', name: 'Department of Computing (Demo)', programmeIds: ['programme-mca'] },
    { id: 'department-engineering-demo', name: 'Department of Engineering (Demo)', programmeIds: ['programme-btech'] },
  ],
  programmes: [
    { id: 'programme-mca', code: 'MCA', name: 'MCA', departmentId: 'department-computing-demo', requiresBranch: false, academicYears: [{ id: 'mca-year-1', label: 'Year 1' }, { id: 'mca-year-2', label: 'Year 2' }], semesters: [1, 2, 3, 4].map((number) => ({ id: `mca-semester-${number}`, label: `Semester ${number}` })) },
    { id: 'programme-btech', code: 'BTech', name: 'BTech', departmentId: 'department-engineering-demo', requiresBranch: true, academicYears: [1, 2, 3, 4].map((number) => ({ id: `btech-year-${number}`, label: `Year ${number}` })), semesters: Array.from({ length: 8 }, (_, index) => ({ id: `btech-semester-${index + 1}`, label: `Semester ${index + 1}` })) },
  ],
  branches: [
    { id: 'branch-cse', programmeId: 'programme-btech', code: 'CSE', name: 'Computer Science and Engineering (CSE)' },
    { id: 'branch-it', programmeId: 'programme-btech', code: 'IT', name: 'Information Technology (IT)' },
    { id: 'branch-ece', programmeId: 'programme-btech', code: 'ECE', name: 'Electronics and Communication Engineering (ECE)' },
    { id: 'branch-mechanical', programmeId: 'programme-btech', code: 'ME', name: 'Mechanical Engineering' },
    { id: 'branch-civil', programmeId: 'programme-btech', code: 'CE', name: 'Civil Engineering' },
    { id: 'branch-electrical', programmeId: 'programme-btech', code: 'EE', name: 'Electrical Engineering' },
  ],
}

const mcaSemesterOneSubjects = [
  {
    title: 'AI Fundamental', courseCode: '26CA204PCL', courseTitle: 'AI Fundamentals',
    units: [
      { title: 'Introduction to Artificial Intelligence and the AI Ecosystem', topics: ['AI evolution and applications; traditional software, automation, and AI', 'Modern AI tools, prompts, generated responses, and human–AI collaboration'] },
      { title: 'AI Productivity and Digital Workflows', topics: ['AI-assisted writing, research, summaries, and presentations', 'Workflow automation, task planning, decision support, and documentation'] },
      { title: 'Prompt Engineering Fundamentals', topics: ['Prompt roles, context, tasks, and expected outputs', 'Zero-, one-, and few-shot prompting; refinement, chaining, and response evaluation'] },
      { title: 'AI-Assisted Development and Vibe Coding', topics: ['AI-augmented development lifecycle, idea validation, and requirements', 'User stories, workflow design, wireframes, frontend/backend, APIs, and databases'] },
      { title: 'AI Application Development and Emerging Trends', topics: ['AI-powered applications, chatbots, conversational interfaces, and APIs', 'No-code/low-code platforms, application workflows, and beginner projects'] },
    ],
  },
  {
    title: 'Operating System', courseCode: '26CA203PCL', courseTitle: 'Operating System',
    units: [
      { title: 'Introduction to Operating Systems', topics: ['OS objectives, functions, and evolution', 'OS structures, services, system calls, kernels, and booting'] },
      { title: 'Process Management & CPU Scheduling', topics: ['Process states, PCB, context switching, creation, and termination', 'Scheduling criteria, schedulers, dispatchers, algorithms, and multilevel queues'] },
      { title: 'Process Synchronization & Deadlocks', topics: ['Concurrency, critical sections, synchronization primitives, and classic problems', 'Inter-process communication, deadlock conditions, and resource-allocation graphs'] },
      { title: 'Memory Management', topics: ['Address binding, swapping, partitioning, fragmentation, and compaction', 'Paging, segmentation, virtual memory, page replacement, and thrashing'] },
      { title: 'I/O Management & File Systems', topics: ['I/O devices, buffering, spooling, disks, scheduling, and RAID', 'File operations, directories, allocation, free space, protection, and security'] },
    ],
  },
  {
    title: 'Communications Skill', courseCode: '26AS101HSP', courseTitle: 'Communication Skills',
    units: [
      { title: 'Fundamentals of Communication and LSRW Skills', topics: ['Nature and process of communication; types and barriers', 'Listening, speaking, reading, and writing (LSRW)'] },
      { title: 'Self-Expression and Digital Communication', topics: ['Organizing ideas with coherence; tone, register, and appropriate language', 'Communication in digital contexts'] },
      { title: 'Interactive Communication and Argumentation', topics: ['Group communication, active listening, and response strategies', 'Argumentation, reasoning, and role-based communication'] },
      { title: 'Applied Communication and Critical Reflection', topics: ['Communication for problem-solving and decision-making', 'Analytical discussion, reflection, and complex scenarios'] },
      { title: 'Hybrid Learning Component', topics: ['Adaptive learning through WeXL', 'FluentEdge lessons and BET summative assessment'] },
    ],
  },
  {
    title: 'Frontend Web Developments', courseCode: '26CA205PCB', courseTitle: 'Front End Web Development',
    units: [
      { title: 'HTML + Git Basics', topics: ['Web design, HTML/HTML5, tags, lists, images, links, tables, and forms', 'SEO basics, browser storage APIs, and Git fundamentals'] },
      { title: 'CSS + Responsive Design', topics: ['CSS syntax, selectors, box model, typography, positioning, and styling', 'Flexbox, grid, and responsive page development'] },
      { title: 'JavaScript Fundamentals', topics: ['JavaScript syntax, data types, operators, arrays, objects, and control flow', 'Functions, validation, scope, and DOM manipulation'] },
      { title: 'ES6 + Async Basics', topics: ['ES6 variables, functions, modules, destructuring, and template literals', 'Callbacks, promises, async/await, and error handling'] },
      { title: 'React.js', topics: ['JSON, React setup, JSX, rendering, lists, and conditional rendering', 'Components, props, state with useState, effects, and events'] },
    ],
  },
  {
    title: 'ANALYTICAL REASONING & QUANTITATIVE TECHNIQUES', courseCode: '26AS108HSL', courseTitle: 'Analytical Reasoning & Quantitative Techniques',
    units: [
      { title: 'Number System', topics: ['Number types, divisibility, primes, factors, factorials, and remainders', 'HCF, LCM, and related word problems'] },
      { title: 'Series, Coding and Decoding, Ranking and Order', topics: ['Number and pattern series', 'Coding/decoding, ranking, and ordering problems'] },
      { title: 'Percentage, Profit, Loss & Discount (PPLD), Interest', topics: ['Percentage conversions, growth, depreciation, and applications', 'Profit, loss, discount, and interest problems'] },
      { title: 'Ratio, Proportion and Variation, Mixture and Alligation', topics: ['Ratios, direct/inverse/continued proportion, and variation', 'Mixture, alligation, and related word problems'] },
      { title: 'Direction Sense, Data Arrangement, and Data Interpretation', topics: ['Direction sense and linear/circular arrangements', 'Tabular, bar, pie, line, mixed-graph, and missing-data interpretation'] },
    ],
  },
  {
    title: 'SOFTWARE ENGINEERING', courseCode: '26CS201PCL', courseTitle: 'Software Engineering',
    units: [
      { title: 'Introduction', topics: ['Software engineering concepts and software characteristics', 'SDLC models: waterfall, prototype, spiral, and evolutionary approaches'] },
      { title: 'Software Requirement Specification', topics: ['Functional, non-functional, user, system, and interface requirements', 'Feasibility, elicitation, analysis, specification, and validation'] },
      { title: 'Software Design & Testing', topics: ['Design concepts, top-down/bottom-up approaches, coupling, cohesion, and structure charts', 'Verification, validation, testing levels, and white-box testing'] },
      { title: 'Software Project Management', topics: ['Software maintenance and project planning/tracking', 'Cost estimation, scheduling, and configuration management'] },
      { title: 'Agile Process Model', topics: ['Agile principles and Scrum, Extreme Programming, Lean, and Kanban', 'Scrum roles and product backlog'] },
    ],
  },
  {
    title: 'MATHEMATICAL FOUNDATION FOR COMPUTER APPLICATIONS', courseCode: '26MA202ESL', courseTitle: 'Mathematical Foundation for Computer Applications',
    units: [
      { title: 'Linear Algebra-I', topics: ['Vector spaces, matrix rank, linear combinations, dependence, and transformations', 'Range/null spaces, rank-nullity, inner products, orthogonality, and Gram–Schmidt'] },
      { title: 'Linear Algebra-II', topics: ['Eigenvalues, eigenvectors, and diagonalization', 'EVD, SVD, matrix factorization, and LU decomposition'] },
      { title: 'Probability and Distributions', topics: ['Probability, conditional probability, and Bayes’ theorem', 'Discrete/continuous, binomial, Poisson, and normal distributions; expectation and variance'] },
      { title: 'Descriptive Statistics and Interference', topics: ['Mean, median, mode, standard deviation, correlation, and sampling', 'Hypothesis testing, significance, confidence limits, and t-test'] },
      { title: 'Calculus and Optimization Basics', topics: ['Partial and total derivatives, composite functions, and chain rule', 'Gradient computation, gradient descent, learning rate, and convergence'] },
    ],
  },
  {
    title: 'OBJECT ORIENTED PROGRAMMING CONCEPTS USING JAVA LAB', courseCode: '26CA202PCP', courseTitle: 'OOPS using Java Lab',
    units: [
      { title: 'Java Basics and Program Logic (Sessions 1–3)', topics: ['JVM/JRE/JDK, compiling and running Java, conditions, and classes', 'Calculator, Floyd’s Triangle, and Pascal’s Triangle exercises'] },
      { title: 'OOP, Patterns and Strings (Sessions 4–6)', topics: ['Abstraction, encapsulation, method design, and pattern exercises', 'String arrays, word counting, and longest-word problems'] },
      { title: 'Packages and Exceptions (Sessions 7–8)', topics: ['Packages, CLASSPATH, imports, and JAR files', 'Try/catch/finally, multi-catch, and custom exceptions with throw/throws'] },
      { title: 'Threads and File Handling (Sessions 9–11)', topics: ['Thread/Runnable, synchronization, inter-thread communication, and executors', 'File read/write, try-with-resources, and NIO'] },
      { title: 'Data Structures and Collections (Sessions 12–15)', topics: ['Arrays, stacks, queues, searching, sorting, and common array/string problems', 'ArrayList, LinkedList, Vector, and collection iterators'] },
    ],
  },
  {
    title: 'OBJECT ORIENTED PROGRAMMING CONCEPTS USING JAVA', courseCode: '26CA202PCL', courseTitle: 'Object Oriented Programming Concepts using Java',
    units: [
      { title: 'Fundamentals of Java Programming', topics: ['Java history/features, JVM/JRE/JDK, setup, source files, and execution', 'Classes, methods, variables, data types, operators, conditions, and loops'] },
      { title: 'Object Oriented Programming in Java', topics: ['Classes, objects, access specifiers, static/final, and inheritance', 'Overloading, overriding, encapsulation, polymorphism, abstraction, and interfaces'] },
      { title: 'Package Management and Exception Handling', topics: ['Packages, CLASSPATH, JAR files, imports, and static imports', 'Exception types, try/catch/finally, multi-catch, throw/throws, and resource management'] },
      { title: 'Multi-Threading and File Handling', topics: ['Threads, lifecycle, Thread/Runnable, synchronization, and communication', 'Executor/concurrency utilities and Java file/stream handling'] },
      { title: 'DS using Java', topics: ['Data structures, arrays, stacks, queues, and their applications', 'Linear/binary search, sorting, and Java collections'] },
    ],
  },
]

export const academicSubjects = mcaSemesterOneSubjects.map(({ units, ...subject }, index) => ({
  id: `mca-s1-subject-${String(index + 1).padStart(2, '0')}`,
  ...subject,
  departmentId: 'department-computing-demo',
  programmeId: 'programme-mca',
  semesterId: 'mca-semester-1',
  branchId: null,
  units: units.map((unit, unitIndex) => ({
    id: `mca-s1-subject-${String(index + 1).padStart(2, '0')}-unit-${unitIndex + 1}`,
    ...unit,
  })),
}))

export const academicStructure = {
  ...academicConfiguration,
  departments: academicConfiguration.departments.map((department) => ({
    ...department,
    programmes: academicConfiguration.programmes.filter(({ id }) => department.programmeIds.includes(id)).map((programme) => ({
      ...programme,
      branches: academicConfiguration.branches.filter(({ programmeId }) => programmeId === programme.id),
      semesters: programme.semesters.map((semester) => ({
        ...semester,
        subjects: academicSubjects.filter((subject) => subject.programmeId === programme.id && subject.semesterId === semester.id),
      })),
    })),
  })),
}

export function validateDemoEmail(email, domain = academicConfiguration.emailDomain) {
  const value = typeof email === 'string' ? email.trim().toLowerCase() : ''
  const parts = value.split('@')
  const formatValid = parts.length === 2 && /^[a-z0-9._%+-]+$/.test(parts[0]) && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(parts[1])
  if (!formatValid) return { valid: false, error: 'Enter a valid email address.' }
  if (parts[1] !== domain.toLowerCase()) return { valid: false, error: `For this demo, use an address ending in @${domain}.` }
  return { valid: true, email: value, error: '' }
}

export function validateAcademicProfile(profile, configuration = academicConfiguration) {
  const value = profile && typeof profile === 'object' && !Array.isArray(profile) ? profile : {}
  const errors = {}
  const fullName = typeof value.fullName === 'string' ? value.fullName.trim() : ''
  const mobile = typeof value.mobileNumber === 'string' ? value.mobileNumber.trim() : ''
  const studentNumber = typeof value.studentNumber === 'string' ? value.studentNumber.trim() : ''
  const emailResult = validateDemoEmail(value.email, configuration.emailDomain)
  const programme = configuration.programmes.find(({ id }) => id === value.programmeId)
  const department = configuration.departments.find(({ id }) => id === value.departmentId)

  if (fullName.length < 2 || fullName.length > 100) errors.fullName = 'Enter your name (2–100 characters).'
  if (!emailResult.valid) errors.email = emailResult.error
  const digits = mobile.replace(/\D/g, '')
  if (!/^\+?[0-9][0-9\s()-]{5,19}$/.test(mobile) || digits.length < 7 || digits.length > 15) errors.mobileNumber = 'Enter a mobile number with 7–15 digits.'
  if (studentNumber.length < 2 || studentNumber.length > 40) errors.studentNumber = 'Enter your student or roll number (2–40 characters).'
  if (!programme) errors.programmeId = 'Choose a configured programme.'
  if (!department || !programme || programme.departmentId !== department.id || !department.programmeIds.includes(programme.id)) errors.departmentId = 'Choose the department configured for your programme.'
  if (programme?.requiresBranch && !configuration.branches.some(({ id, programmeId }) => id === value.branchId && programmeId === programme.id)) errors.branchId = 'Choose a configured branch.'
  if (programme && !programme.requiresBranch && value.branchId) errors.branchId = 'This programme does not use a branch.'
  if (programme && !programme.academicYears.some(({ id }) => id === value.academicYearId)) errors.academicYearId = 'Choose a configured academic year.'
  if (programme && !programme.semesters.some(({ id }) => id === value.semesterId)) errors.semesterId = 'Choose a configured semester.'
  return { valid: Object.keys(errors).length === 0, errors }
}

export function normalizeDemoProfile(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const normalized = {
    fullName: typeof value.fullName === 'string' ? value.fullName.trim() : '',
    email: typeof value.email === 'string' ? value.email.trim().toLowerCase() : '',
    mobileNumber: typeof value.mobileNumber === 'string' ? value.mobileNumber.trim() : '',
    studentNumber: typeof value.studentNumber === 'string' ? value.studentNumber.trim() : '',
    departmentId: typeof value.departmentId === 'string' ? value.departmentId : '',
    programmeId: typeof value.programmeId === 'string' ? value.programmeId : '',
    branchId: typeof value.branchId === 'string' ? value.branchId : '',
    academicYearId: typeof value.academicYearId === 'string' ? value.academicYearId : '',
    semesterId: typeof value.semesterId === 'string' ? value.semesterId : '',
  }
  if (!validateAcademicProfile(normalized).valid) return null
  return { ...normalized, profileType: 'demo', verification: { email: false, mobileNumber: false, studentNumber: false, academicRecord: false } }
}

export function loadDemoProfile(storage) {
  try { return normalizeDemoProfile(JSON.parse((storage ?? globalThis.localStorage)?.getItem(STUDENT_PROFILE_STORAGE_KEY) ?? 'null')) } catch { return null }
}

export function saveDemoProfile(profile, storage) {
  const normalized = normalizeDemoProfile(profile)
  if (!normalized) return false
  try { (storage ?? globalThis.localStorage)?.setItem(STUDENT_PROFILE_STORAGE_KEY, JSON.stringify(normalized)); return true } catch { return false }
}

export function removeDemoProfile(storage) {
  try { (storage ?? globalThis.localStorage)?.removeItem(STUDENT_PROFILE_STORAGE_KEY); return true } catch { return false }
}

export function getProgramme(programmeId) {
  return academicConfiguration.programmes.find(({ id }) => id === programmeId) ?? null
}

export function getDepartment(departmentId) {
  return academicConfiguration.departments.find(({ id }) => id === departmentId) ?? null
}

export function getAcademicYear(programmeId, academicYearId) {
  return getProgramme(programmeId)?.academicYears.find(({ id }) => id === academicYearId) ?? null
}

export function getSemester(programmeId, semesterId) {
  return getProgramme(programmeId)?.semesters.find(({ id }) => id === semesterId) ?? null
}

export function getBranch(branchId) {
  return academicConfiguration.branches.find(({ id }) => id === branchId) ?? null
}

export function getAssignedSubjects(profile) {
  if (!normalizeDemoProfile(profile)) return []
  return academicSubjects.filter((subject) => subject.programmeId === profile.programmeId && subject.semesterId === profile.semesterId && (!subject.branchId || subject.branchId === profile.branchId))
}
