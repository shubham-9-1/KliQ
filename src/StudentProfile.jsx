import { useState } from 'react'
import { academicConfiguration, getProgramme, validateAcademicProfile, validateDemoEmail } from './academic.js'
import './StudentProfile.css'

const emptyProfile = (email = '') => ({ fullName: '', email, mobileNumber: '', studentNumber: '', departmentId: '', programmeId: '', branchId: '', academicYearId: '', semesterId: '' })

export function DemoSignIn({ onContinue }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    const result = validateDemoEmail(email)
    if (!result.valid) { setError(result.error); return }
    setError('')
    onContinue(result.email)
  }
  return <div className="page-content profile-flow-page auth-landing">
    <header className="auth-brand"><span className="brand-mark">k</span><strong>KliQ<span className="brand-dot">.</span></strong><span>STUDENT LEARNING PLATFORM</span></header>
    <div className="auth-layout">
      <section className="auth-platform-panel">
        <div className="profile-welcome"><p className="eyebrow">A CLEARER WAY TO LEARN</p><h1>Make every learning moment count.</h1><p>KliQ brings useful learning tools together in one calm, focused space designed to help you keep moving forward.</p></div>
        <section className="platform-feature-grid" aria-label="KliQ platform features">
          <article><span className="platform-feature-icon syllabus" aria-hidden="true">▤</span><div><strong>A focused learning space</strong><p>Keep your learning organised and easy to pick up again.</p></div></article>
          <article><span className="platform-feature-icon practice" aria-hidden="true">✓</span><div><strong>Learn by doing</strong><p>Build understanding through interactive practice.</p></div></article>
          <article><span className="platform-feature-icon progress" aria-hidden="true">↗</span><div><strong>See your progress</strong><p>Keep track of your learning activity as you go.</p></div></article>
        </section>
        <p className="auth-platform-note">Learn at your pace. Pick up where you left off.</p>
      </section>
      <section className="panel profile-flow-card auth-card"><div className="auth-card-brand"><span className="auth-card-step">GET STARTED</span><span>DEMO ACCESS</span></div><h2>Welcome to your learning space</h2><p className="profile-explainer">Enter your university email to get started. Set up your demo profile once, then continue to your syllabus dashboard.</p><form className="profile-form" onSubmit={submit} noValidate><label htmlFor="demo-email">University email</label><input id="demo-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={`name@${academicConfiguration.emailDomain}`} aria-invalid={Boolean(error)} aria-describedby="demo-email-help demo-email-error"/><small id="demo-email-help">Use your demo email domain <strong>@{academicConfiguration.emailDomain}</strong></small>{error && <p id="demo-email-error" className="profile-error" role="alert">{error}</p>}<button className="primary-button" type="submit">Continue with email <span aria-hidden="true">→</span></button></form><div className="profile-record-note"><span className="auth-privacy-icon" aria-hidden="true">✓</span><span><strong>Private to this browser</strong><br />This demo stores your profile locally. Institutional sign-in is not connected.</span></div></section>
    </div>
    <footer className="auth-footer"><span>© KliQ · Student learning workspace</span><span>Local demo access · Not institutional authentication</span></footer>
  </div>
}

export function StudentProfileEditor({ profile, initialEmail = '', onSave, onCancel }) {
  const [fields, setFields] = useState(() => profile ? { ...emptyProfile(), ...profile } : emptyProfile(initialEmail))
  const [errors, setErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const programme = getProgramme(fields.programmeId)
  const departments = academicConfiguration.departments.filter((department) => !programme || department.programmeIds.includes(programme.id))
  const branches = academicConfiguration.branches.filter(({ programmeId }) => programmeId === programme?.id)

  function update(key, value) {
    setFields((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: '' }))
    setSaveError('')
  }

  function changeProgramme(programmeId) {
    const next = getProgramme(programmeId)
    setFields((current) => ({ ...current, programmeId, departmentId: next?.departmentId || '', branchId: '', academicYearId: next?.academicYears[0]?.id || '', semesterId: next?.semesters[0]?.id || '' }))
    setErrors({})
    setSaveError('')
  }

  function submit(event) {
    event.preventDefault()
    const result = validateAcademicProfile(fields)
    setErrors(result.errors)
    if (!result.valid) return
    if (!onSave(fields)) setSaveError('The demo profile could not be saved in this browser. Check local storage availability and try again.')
  }

  return <div className="page-content profile-flow-page"><button className="back-button" onClick={onCancel}>← Back</button><section className="profile-welcome"><p className="eyebrow">STUDENT PROFILE · LOCAL DEMO</p><h1>{profile ? 'Your student profile' : 'Complete your demo profile'}</h1><p>{profile ? 'Edit the details you entered. This profile is stored only in this browser.' : 'No institutional record was found or queried. Enter the academic details you want to use for this demo.'}</p></section><section className="panel profile-editor-card"><div className="profile-demo-banner"><strong>DEMO DATA · NOT VERIFIED</strong><span>Email, phone, student number, department, programme, branch, year, and semester are student-entered. KliQ has no institutional authentication or record lookup connected.</span></div><form className="profile-form profile-fields" onSubmit={submit} noValidate>
    <label htmlFor="profile-name">Full name</label><input id="profile-name" autoComplete="name" value={fields.fullName} onChange={(event) => update('fullName', event.target.value)} aria-invalid={Boolean(errors.fullName)} />{errors.fullName && <small className="profile-error">{errors.fullName}</small>}
    <label htmlFor="profile-email">University email</label><input id="profile-email" type="email" autoComplete="email" value={fields.email} onChange={(event) => update('email', event.target.value)} aria-invalid={Boolean(errors.email)} />{errors.email && <small className="profile-error">{errors.email}</small>}
    <label htmlFor="profile-mobile">Mobile number</label><input id="profile-mobile" type="tel" autoComplete="tel" value={fields.mobileNumber} onChange={(event) => update('mobileNumber', event.target.value)} placeholder="Include country code if useful" aria-invalid={Boolean(errors.mobileNumber)} />{errors.mobileNumber && <small className="profile-error">{errors.mobileNumber}</small>}
    <label htmlFor="profile-student-number">Student / roll number</label><input id="profile-student-number" value={fields.studentNumber} onChange={(event) => update('studentNumber', event.target.value)} aria-invalid={Boolean(errors.studentNumber)} />{errors.studentNumber && <small className="profile-error">{errors.studentNumber}</small>}
    <label htmlFor="profile-programme">Programme</label><select id="profile-programme" value={fields.programmeId} onChange={(event) => changeProgramme(event.target.value)}><option value="">Choose programme</option>{academicConfiguration.programmes.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>{errors.programmeId && <small className="profile-error">{errors.programmeId}</small>}
    <label htmlFor="profile-department">Department</label><select id="profile-department" value={fields.departmentId} onChange={(event) => update('departmentId', event.target.value)} disabled={!programme}><option value="">Choose department</option>{departments.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>{errors.departmentId && <small className="profile-error">{errors.departmentId}</small>}
    <label htmlFor="profile-branch">Branch {programme?.requiresBranch ? '' : '(not applicable)'}</label><select id="profile-branch" value={fields.branchId} onChange={(event) => update('branchId', event.target.value)} disabled={!programme?.requiresBranch}><option value="">{programme?.requiresBranch ? 'Choose branch' : 'No branch for this programme'}</option>{branches.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>{errors.branchId && <small className="profile-error">{errors.branchId}</small>}
    <label htmlFor="profile-year">Academic year</label><select id="profile-year" value={fields.academicYearId} onChange={(event) => update('academicYearId', event.target.value)} disabled={!programme}><option value="">Choose academic year</option>{programme?.academicYears.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select>{errors.academicYearId && <small className="profile-error">{errors.academicYearId}</small>}
    <label htmlFor="profile-semester">Current semester</label><select id="profile-semester" value={fields.semesterId} onChange={(event) => update('semesterId', event.target.value)} disabled={!programme}><option value="">Choose semester</option>{programme?.semesters.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select>{errors.semesterId && <small className="profile-error">{errors.semesterId}</small>}
    {saveError && <p className="profile-error" role="alert">{saveError}</p>}<div className="profile-form-actions"><button className="primary-button" type="submit">{profile ? 'Save profile' : 'Save demo profile'}</button></div>
  </form></section></div>
}
