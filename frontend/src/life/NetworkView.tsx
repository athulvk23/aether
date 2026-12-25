import { useMemo, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import type { ContactCategory, ContactItem, NetworkGroupCategory } from '../database/types.ts'
import { getTodayIso, isoDateOffset } from '../database/lifeScoreEngine.ts'
import { AetherIcon } from './AetherIcons.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

const BUILTIN_CIRCLES: Array<{
  key: NetworkGroupCategory
  title: string
  subtitle: string
  color: string
  matchCats: ContactCategory[]
}> = [
  { key: 'inner_circle', title: 'Inner Circle', subtitle: 'Family & closest confidants', color: '#f0643b', matchCats: ['family', 'friend'] },
  { key: 'college', title: 'College & Peers', subtitle: 'Classmates, study & project peers', color: '#e59a23', matchCats: ['colleague'] },
  { key: 'gym', title: 'Gym & Training', subtitle: 'Training partners & spotters', color: '#2ec486', matchCats: ['fitness'] },
  { key: 'mentors', title: 'Mentors', subtitle: 'Advisors, coaches & seniors', color: '#5299f5', matchCats: ['mentor'] },
  { key: 'communities', title: 'Communities & Riding', subtitle: 'Clubs, unions & interest circles', color: '#dfc496', matchCats: ['other'] },
]

export default function NetworkView() {
  const db = useAetherStore(s => s.db)
  const saveContact = useAetherStore(s => s.saveContact)
  const markContactedToday = useAetherStore(s => s.markContactedToday)
  const deleteContact = useAetherStore(s => s.deleteContact)
  const saveNetworkGroup = useAetherStore(s => s.saveNetworkGroup)
  const deleteNetworkGroup = useAetherStore(s => s.deleteNetworkGroup)

  const todayIso = getTodayIso()
  const [tab, setTab] = useState<'contacts' | 'teams' | 'mentors'>('contacts')
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  // Contact Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<string | undefined>(undefined)
  const [name, setName] = useState('')
  const [category, setCategory] = useState<ContactCategory>('friend')
  const [groupId, setGroupId] = useState<string>('')
  const [starred, setStarred] = useState(false)
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [birthday, setBirthday] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [notes, setNotes] = useState('')

  // Group Modal
  const [groupModal, setGroupModal] = useState(false)
  const [gName, setGName] = useState('')
  const [gSubtitle, setGSubtitle] = useState('')
  const [gCat, setGCat] = useState<NetworkGroupCategory>('teams')

  const openCreateContact = () => {
    setEditId(undefined)
    setName('')
    setCategory(tab === 'mentors' ? 'mentor' : 'friend')
    setGroupId(selectedGroupId ?? '')
    setStarred(false)
    setPhone('')
    setEmail('')
    setBirthday('')
    setFollowUpDate('')
    setNotes('')
    setModalOpen(true)
  }

  const openEditContact = (c: ContactItem) => {
    setEditId(c.id)
    setName(c.name)
    setCategory(c.category)
    setGroupId(c.groupId ?? '')
    setStarred(c.starred)
    setPhone(c.phone)
    setEmail(c.email)
    setBirthday(c.birthday ?? '')
    setFollowUpDate(c.followUpDate ?? '')
    setNotes(c.notes)
    setModalOpen(true)
  }

  const handleSaveContact = () => {
    if (!name.trim()) return
    const existing = editId ? db.contacts.find(c => c.id === editId) : undefined
    saveContact({
      id: editId,
      name,
      category,
      groupId: groupId || null,
      starred,
      phone,
      email,
      handle: existing?.handle ?? '',
      birthday: birthday || null,
      notes,
      lastContactedDate: existing?.lastContactedDate ?? null,
      followUpDate: followUpDate || null,
      interactions: existing?.interactions ?? [],
    })
    setModalOpen(false)
  }

  const filteredContacts = useMemo(() => {
    const q = query.trim().toLowerCase()
    return db.contacts
      .filter(c => {
        if (tab === 'mentors' && c.category !== 'mentor') return false
        if (selectedGroupId) {
          if (selectedGroupId.startsWith('builtin:')) {
            const key = selectedGroupId.replace('builtin:', '') as NetworkGroupCategory
            const def = BUILTIN_CIRCLES.find(b => b.key === key)
            if (def && !def.matchCats.includes(c.category)) return false
          } else if (c.groupId !== selectedGroupId) {
            return false
          }
        }
        if (!q) return true
        return c.name.toLowerCase().includes(q) || c.notes.toLowerCase().includes(q)
      })
      .sort((a, b) => Number(b.starred) - Number(a.starred) || a.name.localeCompare(b.name))
  }, [db.contacts, tab, selectedGroupId, query])

  const dueFollowUps = useMemo(
    () => db.contacts.filter(c => c.followUpDate && c.followUpDate <= todayIso),
    [db.contacts, todayIso]
  )

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="PEOPLE, CIRCLES & CADENCE"
        title="Network"
        subtitle="Inner circle, mentors, custom groups, notes, and follow-up dates."
        backTo="/aether/life"
        actions={
          <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={openCreateContact}>
            + Add Person
          </button>
        }
      />

      {/* SCREEN 8 — SEGMENTED TABS: CONTACTS | TEAMS | MENTORS */}
      <div className="ae-seg-bar">
        {(
          [
            ['contacts', 'Contacts'],
            ['teams', 'Teams & Circles'],
            ['mentors', 'Mentors'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`ae-seg-pill ${tab === k ? 'active' : ''}`}
            onClick={() => {
              setTab(k)
              setSelectedGroupId(null)
            }}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Follow-up Alert Banner */}
      {dueFollowUps.length > 0 && (
        <div className="ae-card" style={{ marginBottom: 12, borderColor: 'var(--ae-acc-border)', padding: '10px 14px' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 650 }}>
            {dueFollowUps.length} scheduled follow-up{dueFollowUps.length === 1 ? '' : 's'} due:{' '}
            <span style={{ color: 'var(--ae-silver)' }}>{dueFollowUps.map(c => c.name).join(', ')}</span>
          </div>
        </div>
      )}

      {/* SCREEN 8 — CIRCLE & GROUP CARDS (Matches Screen 8 Reference!) */}
      {(tab === 'teams' || (tab === 'contacts' && !selectedGroupId)) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
          {BUILTIN_CIRCLES.map(cir => {
            const count = db.contacts.filter(c => cir.matchCats.includes(c.category)).length
            return (
              <button
                key={cir.key}
                type="button"
                className="ae-menu-row"
                onClick={() => {
                  setTab('contacts')
                  setSelectedGroupId(`builtin:${cir.key}`)
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '50%',
                      background: `color-mix(in srgb, ${cir.color} 18%, transparent)`,
                      border: `1px solid color-mix(in srgb, ${cir.color} 42%, transparent)`,
                      color: cir.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AetherIcon name="network" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 650, fontSize: '0.92rem' }}>{cir.title}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)' }}>
                      {count} contact{count === 1 ? '' : 's'} · {cir.subtitle}
                    </div>
                  </div>
                </div>
                <AetherIcon name="chevronRight" size={17} style={{ color: 'var(--ae-ink-2)' }} />
              </button>
            )
          })}

          {db.networkGroups.map(grp => {
            const count = db.contacts.filter(c => c.groupId === grp.id).length
            return (
              <div key={grp.id} className="ae-menu-row" onClick={() => { setTab('contacts'); setSelectedGroupId(grp.id) }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div className="ae-quick-icon" style={{ borderRadius: '50%', width: 38, height: 38 }}>
                    <AetherIcon name="network" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 650, fontSize: '0.92rem' }}>{grp.name}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)' }}>
                      {grp.subtitle ? `${grp.subtitle} · ` : ''}{count} contact{count === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="ae-btn ae-btn-sm"
                  onClick={e => {
                    e.stopPropagation()
                    deleteNetworkGroup(grp.id)
                  }}
                >
                  ✕
                </button>
              </div>
            )
          })}

          <button
            type="button"
            className="ae-btn ae-btn-primary"
            style={{ width: '100%', padding: '12px', marginTop: 4 }}
            onClick={() => setGroupModal(true)}
          >
            + Add New Group
          </button>
        </div>
      )}

      {/* CONTACTS DIRECTORY */}
      {tab !== 'teams' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <h3 className="ae-card-title">
              {selectedGroupId ? 'Filtered Circle' : tab === 'mentors' ? 'Mentors' : `All Contacts (${db.contacts.length})`}
            </h3>
            {selectedGroupId && (
              <button type="button" className="ae-btn ae-btn-sm" onClick={() => setSelectedGroupId(null)}>
                Show All
              </button>
            )}
          </div>

          <input
            className="ae-input"
            placeholder="Search people or notes..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            style={{ marginBottom: 10 }}
          />

          {filteredContacts.length === 0 ? (
            <div className="ae-empty">No contacts recorded in this circle yet. Tap &ldquo;+ Add Person&rdquo; to organize your private network.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredContacts.map(c => (
                <div key={c.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div onClick={() => openEditContact(c)} style={{ cursor: 'pointer', flex: 1 }}>
                    <div style={{ fontWeight: 650, fontSize: '0.9rem' }}>
                      {c.name} {c.starred ? '★' : ''}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)' }}>
                      {c.category.toUpperCase()}
                      {c.lastContactedDate ? ` · Last spoke ${c.lastContactedDate}` : ''}
                      {c.followUpDate ? ` · Next follow-up ${c.followUpDate}` : ''}
                    </div>
                    {c.notes && <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-3)', marginTop: 2 }}>{c.notes}</div>}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="ae-btn ae-btn-primary ae-btn-sm"
                      onClick={() => markContactedToday(c.id, isoDateOffset(todayIso, 14), 'Connected today')}
                    >
                      Logged Today
                    </button>
                    <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteContact(c.id)}>
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CONTACT MODAL */}
      <AetherModal open={modalOpen} title={editId ? 'Edit Contact' : 'Add Contact'} onClose={() => setModalOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Full Name</span>
            <input className="ae-input" value={name} onChange={e => setName(e.target.value)} />
          </label>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Relationship Circle</span>
              <select className="ae-select" value={category} onChange={e => setCategory(e.target.value as ContactCategory)}>
                <option value="family">Family (Inner Circle)</option>
                <option value="friend">Close Friend (Inner Circle)</option>
                <option value="colleague">College / Team Peer</option>
                <option value="fitness">Gym Partner</option>
                <option value="mentor">Mentor</option>
                <option value="other">Community</option>
              </select>
            </label>
            <label className="ae-field">
              <span>Custom Group (Optional)</span>
              <select className="ae-select" value={groupId} onChange={e => setGroupId(e.target.value)}>
                <option value="">None</option>
                {db.networkGroups.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="ae-field">
              <span>Phone (Private Local)</span>
              <input className="ae-input" value={phone} onChange={e => setPhone(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Email</span>
              <input className="ae-input" value={email} onChange={e => setEmail(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Birthday</span>
              <input type="date" className="ae-input" value={birthday} onChange={e => setBirthday(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Follow-Up Reminder Date</span>
              <input type="date" className="ae-input" value={followUpDate} onChange={e => setFollowUpDate(e.target.value)} />
            </label>
          </div>
          <label className="ae-field">
            <span>Notes &amp; Context</span>
            <textarea className="ae-textarea" rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
            <input type="checkbox" checked={starred} onChange={e => setStarred(e.target.checked)} />
            <span>Star in Inner Circle</span>
          </label>
          <button type="button" className="ae-btn ae-btn-primary" onClick={handleSaveContact}>
            Save Contact
          </button>
        </div>
      </AetherModal>

      {/* ADD NEW GROUP MODAL */}
      <AetherModal open={groupModal} title="Add Network Group" onClose={() => setGroupModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Group Name</span>
            <input className="ae-input" placeholder="SRM KTR / Riding Union / Hackathon Squad" value={gName} onChange={e => setGName(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Subtitle / Organization</span>
            <input className="ae-input" placeholder="Campus chapter / Weekend riders" value={gSubtitle} onChange={e => setGSubtitle(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Group Type</span>
            <select className="ae-select" value={gCat} onChange={e => setGCat(e.target.value as NetworkGroupCategory)}>
              <option value="inner_circle">Inner Circle</option>
              <option value="college">College</option>
              <option value="gym">Gym</option>
              <option value="mentors">Mentors</option>
              <option value="teams">Teams</option>
              <option value="communities">Communities</option>
            </select>
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!gName.trim()) return
              saveNetworkGroup({
                name: gName,
                subtitle: gSubtitle,
                category: gCat,
                color: '#f0643b',
              })
              setGName('')
              setGSubtitle('')
              setGroupModal(false)
            }}
          >
            Create Group
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
