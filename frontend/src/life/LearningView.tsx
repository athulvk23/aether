import { useEffect, useMemo, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import type { LearningResourceKind, SubjectCategory } from '../database/types.ts'
import { computeStudyStreak, getTodayIso, isoDateOffset } from '../database/lifeScoreEngine.ts'
import { AetherBarChart } from './AetherCharts.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

export default function LearningView() {
  const db = useAetherStore(s => s.db)
  const saveSubject = useAetherStore(s => s.saveSubject)
  const saveCourse = useAetherStore(s => s.saveCourse)
  const deleteCourse = useAetherStore(s => s.deleteCourse)
  const addStudySession = useAetherStore(s => s.addStudySession)
  const saveStudyNote = useAetherStore(s => s.saveStudyNote)
  const deleteStudyNote = useAetherStore(s => s.deleteStudyNote)
  const saveLearningResource = useAetherStore(s => s.saveLearningResource)
  const toggleLearningResource = useAetherStore(s => s.toggleLearningResource)
  const deleteLearningResource = useAetherStore(s => s.deleteLearningResource)
  const saveTask = useAetherStore(s => s.saveTask)
  const toggleTaskComplete = useAetherStore(s => s.toggleTaskComplete)

  const todayIso = getTodayIso()
  const [tab, setTab] = useState<'courses' | 'progress' | 'resources' | 'notes'>('courses')

  // Pomodoro Timer
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [running, setRunning] = useState(false)
  const [selectedSubjId, setSelectedSubjId] = useState('')
  const [pomoTopic, setPomoTopic] = useState('')

  // Modals
  const [courseModal, setCourseModal] = useState(false)
  const [cTitle, setCTitle] = useState('')
  const [cProvider, setCProvider] = useState('')
  const [cTotal, setCTotal] = useState('20')
  const [cCat, setCCat] = useState<SubjectCategory>('technical')

  const [sessionModal, setSessionModal] = useState(false)
  const [sDuration, setSDuration] = useState('45')
  const [sTopic, setSTopic] = useState('')

  const [resModal, setResModal] = useState(false)
  const [rTitle, setRTitle] = useState('')
  const [rKind, setRKind] = useState<LearningResourceKind>('problem_set')
  const [rRef, setRRef] = useState('')

  const [noteModal, setNoteModal] = useState(false)
  const [nTitle, setNTitle] = useState('')
  const [nContent, setNContent] = useState('')

  const [nextTaskTitle, setNextTaskTitle] = useState('')

  const activeSubjectId = selectedSubjId || db.subjects[0]?.id || ''

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          setRunning(false)
          const subId = activeSubjectId || saveSubject({ name: 'General Study', category: 'technical', color: '#f0643b', targetHoursPerWeek: 7 })
          addStudySession({
            subjectId: subId,
            courseId: db.courses[0]?.id ?? null,
            date: todayIso,
            durationMinutes: 25,
            topic: pomoTopic.trim() || 'Pomodoro Deep Study',
            notes: '',
            fromPomodoro: true,
          })
          return 25 * 60
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [running, activeSubjectId, pomoTopic, todayIso, addStudySession, saveSubject, db.courses])

  // Mon-Sun week hours bar chart (Screen 7 exact reference!)
  const weekStats = useMemo(() => {
    const d = new Date(todayIso + 'T12:00:00')
    const offsetToMon = (d.getDay() + 6) % 7
    const mon = isoDateOffset(todayIso, -offsetToMon)
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    let weekMins = 0
    const bars = Array.from({ length: 7 }, (_, i) => {
      const iso = isoDateOffset(mon, i)
      const mins = db.studySessions.filter(s => s.date === iso).reduce((a, s) => a + s.durationMinutes, 0)
      weekMins += mins
      return { label: names[i] ?? 'Day', value: Math.round((mins / 60) * 10) / 10 }
    })
    const targetHours = Math.max(
      7,
      db.subjects.reduce((s, x) => s + (x.targetHoursPerWeek || 0), 0) || Math.round(((db.studyDailyGoalMin || 60) * 7) / 60)
    )
    return { bars, weekHours: (weekMins / 60).toFixed(1), targetHours }
  }, [db.studySessions, db.subjects, db.studyDailyGoalMin, todayIso])

  // Learning tasks connected directly to shared Tasks / Calendar / Quests / XP!
  const learningTasks = useMemo(
    () =>
      db.tasks.filter(
        t =>
          t.category.toLowerCase().includes('learn') ||
          t.category.toLowerCase().includes('study') ||
          t.category.toLowerCase().includes('academic')
      ),
    [db.tasks]
  )

  const studyStreak = useMemo(() => computeStudyStreak(db.studySessions, todayIso), [db.studySessions, todayIso])
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="STUDY VELOCITY & DEEP WORK"
        title="Learning"
        subtitle="Active courses, weekly study hours, Pomodoro sprints, and linked resources."
        backTo="/aether/life"
        actions={
          <>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => setSessionModal(true)}>
              + Log Session
            </button>
            <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setCourseModal(true)}>
              + Course
            </button>
          </>
        }
      />

      {/* SCREEN 7 — SEGMENTED TABS: COURSES | PROGRESS | RESOURCES | NOTES */}
      <div className="ae-seg-bar">
        {(
          [
            ['courses', 'Courses'],
            ['progress', 'Progress'],
            ['resources', `Resources (${db.learningResources.length})`],
            ['notes', `Notes (${db.studyNotes.length})`],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`ae-seg-pill ${tab === k ? 'active' : ''}`}
            onClick={() => setTab(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* TAB 1 — COURSES + THIS WEEK + NEXT UP (Screen 7 exact reference!) */}
      {tab === 'courses' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Active Learning Courses */}
          <div className="ae-card ae-card-hero">
            <div className="ae-card-head">
              <h2 className="ae-card-title">Active Courses</h2>
              <span className="ae-badge ae-badge-acc">{studyStreak}d study streak</span>
            </div>

            {db.courses.length === 0 ? (
              <div className="ae-empty">
                Add a course, certification, or problem track (e.g., DSA / OS / Systems Design) to track module completion.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {db.courses.map(c => {
                  const pct = Math.min(100, Math.round((c.completedModules * 100) / Math.max(1, c.totalModules)))
                  return (
                    <div key={c.id} className="ae-card-soft">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div>
                          <strong style={{ fontSize: '0.94rem' }}>{c.title}</strong>
                          {c.provider && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)', marginLeft: 6 }}>
                              ({c.provider})
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <button
                            type="button"
                            className="ae-btn ae-btn-primary ae-btn-sm"
                            onClick={() =>
                              saveCourse({
                                ...c,
                                completedModules: Math.min(c.totalModules, c.completedModules + 1),
                              })
                            }
                          >
                            +1 Unit
                          </button>
                          <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteCourse(c.id)}>
                            ✕
                          </button>
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--ae-ink-2)', marginBottom: 5 }}>
                        <span>Progress {pct}%</span>
                        <span>
                          {c.completedModules} / {c.totalModules} units
                        </span>
                      </div>
                      <div className="ae-progress-track">
                        <div className="ae-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* This Week Mon–Sun Bar Chart */}
          <div className="ae-card">
            <div className="ae-card-head">
              <h3 className="ae-card-title">This Week</h3>
              <strong style={{ fontSize: '0.86rem', color: 'var(--ae-silver)' }}>
                {weekStats.weekHours} / {weekStats.targetHours} hrs
              </strong>
            </div>
            <AetherBarChart
              data={weekStats.bars}
              height={132}
              color="var(--ae-acc)"
              valueFormatter={v => `${v}h`}
            />
          </div>

          {/* Next Up — Connected Learning Tasks */}
          <div className="ae-card">
            <div className="ae-card-head">
              <h3 className="ae-card-title">Next Up</h3>
              <span className="ae-badge">Synced to Tasks &amp; Quests</span>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input
                className="ae-input"
                placeholder="Add study task (e.g., Solve 5 DSA problems / Revise Unit 4)..."
                value={nextTaskTitle}
                onChange={e => setNextTaskTitle(e.target.value)}
              />
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  if (!nextTaskTitle.trim()) return
                  saveTask({
                    title: nextTaskTitle,
                    notes: '',
                    category: 'Learning',
                    priority: 'p2',
                    dueDate: todayIso,
                    dueTime: null,
                    recurring: 'none',
                    subtasks: [],
                    linkedGoalId: null,
                  })
                  setNextTaskTitle('')
                }}
              >
                Add
              </button>
            </div>

            {learningTasks.length === 0 ? (
              <div className="ae-empty">No upcoming learning tasks queued.</div>
            ) : (
              <div>
                {learningTasks.slice(0, 6).map(t => (
                  <div key={t.id} className="ae-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <button
                        type="button"
                        className={`ae-check ${t.completed ? 'done' : ''}`}
                        onClick={() => toggleTaskComplete(t.id)}
                      >
                        {t.completed ? '✓' : ''}
                      </button>
                      <span style={{ fontSize: '0.88rem', textDecoration: t.completed ? 'line-through' : 'none' }}>
                        {t.title}
                      </span>
                    </div>
                    <span className="ae-badge">+FOC XP</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2 — PROGRESS & POMODORO DEEP WORK */}
      {tab === 'progress' && (
        <div className="ae-grid-2">
          <div className="ae-card" style={{ textAlign: 'center' }}>
            <div className="ae-eyebrow" style={{ justifyContent: 'center' }}>POMODORO FOCUS REACTOR</div>
            <div style={{ fontSize: '2.6rem', fontWeight: 750, margin: '12px 0' }}>
              {mm}:{ss}
            </div>
            <input
              className="ae-input"
              placeholder="Focus topic..."
              value={pomoTopic}
              onChange={e => setPomoTopic(e.target.value)}
              style={{ marginBottom: 10 }}
            />
            {db.subjects.length > 0 && (
              <select
                className="ae-select"
                value={activeSubjectId}
                onChange={e => setSelectedSubjId(e.target.value)}
                style={{ marginBottom: 10 }}
              >
                {db.subjects.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button type="button" className="ae-btn ae-btn-primary" onClick={() => setRunning(r => !r)}>
                {running ? 'Pause Sprint' : 'Start 25m Sprint'}
              </button>
              <button
                type="button"
                className="ae-btn"
                onClick={() => {
                  setRunning(false)
                  setSecondsLeft(25 * 60)
                }}
              >
                Reset
              </button>
            </div>
          </div>

          <div className="ae-card">
            <h3 className="ae-card-title" style={{ marginBottom: 10 }}>Recent Study Sessions ({db.studySessions.length})</h3>
            {db.studySessions.length === 0 ? (
              <div className="ae-empty">Complete a Pomodoro sprint or click &ldquo;+ Log Session&rdquo; to earn +INT XP.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {db.studySessions.slice(0, 8).map(s => (
                  <div key={s.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 650, fontSize: '0.86rem' }}>{s.topic}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>{s.date}</div>
                    </div>
                    <span className="ae-badge ae-badge-acc">{s.durationMinutes} min</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3 — RESOURCES */}
      {tab === 'resources' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <h3 className="ae-card-title">Study Resources &amp; Problem Sets</h3>
            <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setResModal(true)}>
              + Add Resource
            </button>
          </div>
          {db.learningResources.length === 0 ? (
            <div className="ae-empty">Save textbooks, lectures, documentation links, or problem sets here.</div>
          ) : (
            <div>
              {db.learningResources.map(r => (
                <div key={r.id} className="ae-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      type="button"
                      className={`ae-check ${r.completed ? 'done' : ''}`}
                      onClick={() => toggleLearningResource(r.id)}
                    >
                      {r.completed ? '✓' : ''}
                    </button>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem', textDecoration: r.completed ? 'line-through' : 'none' }}>
                        {r.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                        {r.kind.replace('_', ' ').toUpperCase()} {r.reference ? `· ${r.reference}` : ''}
                      </div>
                    </div>
                  </div>
                  <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteLearningResource(r.id)}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4 — STUDY NOTES */}
      {tab === 'notes' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <h3 className="ae-card-title">Structured Study Notes</h3>
            <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setNoteModal(true)}>
              + New Note
            </button>
          </div>
          {db.studyNotes.length === 0 ? (
            <div className="ae-empty">Capture key formulas, architecture patterns, and lecture takeaways.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {db.studyNotes.map(n => (
                <div key={n.id} className="ae-card-soft">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong>{n.title}</strong>
                    <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteStudyNote(n.id)}>
                      ✕
                    </button>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ae-ink-2)', whiteSpace: 'pre-wrap' }}>{n.content}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADD COURSE MODAL */}
      <AetherModal open={courseModal} title="Add Course / Track" onClose={() => setCourseModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Course / Track Title</span>
            <input className="ae-input" placeholder="DSA (LeetCode) / Operating Systems" value={cTitle} onChange={e => setCTitle(e.target.value)} />
          </label>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Provider / Platform</span>
              <input className="ae-input" placeholder="University / Coursera / LeetCode" value={cProvider} onChange={e => setCProvider(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Total Units / Problems</span>
              <input type="number" className="ae-input" value={cTotal} onChange={e => setCTotal(e.target.value)} />
            </label>
          </div>
          <label className="ae-field">
            <span>Category</span>
            <select className="ae-select" value={cCat} onChange={e => setCCat(e.target.value as SubjectCategory)}>
              <option value="technical">Technical &amp; Coding</option>
              <option value="academic">Academic</option>
              <option value="language">Language</option>
              <option value="creative">Creative</option>
            </select>
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!cTitle.trim()) return
              const subId =
                db.subjects.find(s => s.name.toLowerCase() === cTitle.trim().toLowerCase())?.id ??
                saveSubject({ name: cTitle.trim(), category: cCat, color: '#f0643b', targetHoursPerWeek: 5 })
              saveCourse({
                subjectId: subId,
                title: cTitle.trim(),
                provider: cProvider.trim(),
                totalModules: Math.max(1, Number(cTotal) || 10),
                completedModules: 0,
                status: 'active',
              })
              setCTitle('')
              setCProvider('')
              setCourseModal(false)
            }}
          >
            Create Course
          </button>
        </div>
      </AetherModal>

      {/* LOG STUDY SESSION MODAL */}
      <AetherModal open={sessionModal} title="Log Study Session" onClose={() => setSessionModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Topic Covered</span>
            <input className="ae-input" placeholder="Dynamic Programming / Memory Paging" value={sTopic} onChange={e => setSTopic(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Duration (Minutes)</span>
            <input type="number" className="ae-input" value={sDuration} onChange={e => setSDuration(e.target.value)} />
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              const mins = Math.max(5, Number(sDuration) || 30)
              const subId =
                activeSubjectId ||
                saveSubject({ name: 'Core Mastery', category: 'technical', color: '#f0643b', targetHoursPerWeek: 7 })
              addStudySession({
                subjectId: subId,
                courseId: db.courses[0]?.id ?? null,
                date: todayIso,
                durationMinutes: mins,
                topic: sTopic.trim() || 'Focused Study Session',
                notes: '',
                fromPomodoro: false,
              })
              setSTopic('')
              setSessionModal(false)
            }}
          >
            Save Study Session (+INT XP)
          </button>
        </div>
      </AetherModal>

      {/* ADD RESOURCE MODAL */}
      <AetherModal open={resModal} title="Add Study Resource" onClose={() => setResModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Title</span>
            <input className="ae-input" value={rTitle} onChange={e => setRTitle(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Type</span>
            <select className="ae-select" value={rKind} onChange={e => setRKind(e.target.value as LearningResourceKind)}>
              <option value="problem_set">Problem Set</option>
              <option value="book">Book / Chapter</option>
              <option value="video">Lecture / Video</option>
              <option value="doc">Documentation</option>
              <option value="article">Paper / Article</option>
            </select>
          </label>
          <label className="ae-field">
            <span>Reference / Link / Chapter</span>
            <input className="ae-input" value={rRef} onChange={e => setRRef(e.target.value)} />
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!rTitle.trim()) return
              saveLearningResource({
                subjectId: activeSubjectId || 'general',
                courseId: db.courses[0]?.id ?? null,
                title: rTitle,
                kind: rKind,
                reference: rRef,
                completed: false,
              })
              setRTitle('')
              setRRef('')
              setResModal(false)
            }}
          >
            Save Resource
          </button>
        </div>
      </AetherModal>

      {/* ADD NOTE MODAL */}
      <AetherModal open={noteModal} title="New Study Note" onClose={() => setNoteModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Note Title</span>
            <input className="ae-input" value={nTitle} onChange={e => setNTitle(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Notes</span>
            <textarea className="ae-textarea" rows={4} value={nContent} onChange={e => setNContent(e.target.value)} />
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!nTitle.trim()) return
              saveStudyNote({
                subjectId: activeSubjectId || 'general',
                title: nTitle,
                content: nContent,
                tags: [],
              })
              setNTitle('')
              setNContent('')
              setNoteModal(false)
            }}
          >
            Save Note
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
