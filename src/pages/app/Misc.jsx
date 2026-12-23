// Small pages: People (roles), Contact advisor (EmailJS), Settings.

import emailjs from '@emailjs/browser'
import { Moon, Send, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../api/index.js'
import { Button, Card, Field, Input, PageHeader, Select, Spinner, Textarea, useConfirm, useToast } from '../../components/ui.jsx'
import { ADVISOR_EMAIL, EMAILJS } from '../../config/env.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useTheme } from '../../context/ThemeContext.jsx'
import { errorMessage } from '../../lib/utils.js'

// ------------------------------------------------------------------ People
function Users() {
  const data = useData()
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const load = () => api.profiles.list().then(setRows).catch((e) => toast.error(errorMessage(e)))
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const update = async (row, patch) => {
    try { await api.profiles.update(row.id, patch); toast.success('Updated'); load() } catch (e) { toast.error(errorMessage(e)) }
  }
  if (!rows) return <Spinner />
  return (
    <>
      <PageHeader title="People" intro="Faculty link to a teacher. Students link to a section." />
      <Card className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="border-b border-line text-muted"><tr>{['Name', 'Email', 'Role', 'Teacher', 'Section'].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className="border-b border-line last:border-0">
            <td className="px-4 py-2">{r.full_name}</td><td className="px-4 py-2 text-muted">{r.email}</td>
            <td className="px-4 py-2"><Select aria-label="Role" className="h-8 w-36" value={r.role} onChange={(e) => {
              const role = e.target.value
              // a faculty account links to a teacher, a student account to a section; clear the other link
              update(r, { role, ...(role === 'faculty' ? { section_id: null } : role === 'student' ? { teacher_id: null } : { teacher_id: null, section_id: null }) })
            }}><option value="student">student</option><option value="faculty">faculty</option><option value="coordinator">coordinator</option></Select></td>
            <td className="px-4 py-2"><Select aria-label="Teacher" disabled={r.role !== 'faculty'} title={r.role === 'faculty' ? '' : 'Set the role to faculty first'} className="h-8 w-48" value={r.teacher_id ?? ''} onChange={(e) => update(r, { teacher_id: e.target.value ? Number(e.target.value) : null })}><option value="">none</option>{data.raw.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></td>
            <td className="px-4 py-2"><Select aria-label="Section" disabled={r.role !== 'student'} title={r.role === 'student' ? '' : 'Set the role to student first'} className="h-8 w-28" value={r.section_id ?? ''} onChange={(e) => update(r, { section_id: e.target.value ? Number(e.target.value) : null })}><option value="">none</option>{data.raw.sections.map((s) => <option key={s.id} value={s.id}>{data.sectionShort(s.id)}</option>)}</Select></td>
          </tr>))}</tbody>
      </table></Card>
    </>
  )
}

// ------------------------------------------------------------------ Contact advisor
function Contact() {
  const { profile } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ subject: '', message: '' })
  const [sending, setSending] = useState(false)
  const configured = Boolean(EMAILJS.serviceId && EMAILJS.templateId && EMAILJS.publicKey)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    if (!form.message.trim()) return toast.error('Write a message first')
    const params = { from_name: profile?.full_name ?? 'Unknown', reply_to: profile?.email ?? '', subject: form.subject || 'Timetable question', message: form.message, role: profile?.role }
    if (!configured) {
      if (!ADVISOR_EMAIL) return toast.error('Email is not set up yet. Add the EmailJS keys to .env (see the README).')
      window.location.href = `mailto:${ADVISOR_EMAIL}?subject=${encodeURIComponent(params.subject)}&body=${encodeURIComponent(`${params.message}\n\n${params.from_name} (${params.role})`)}`
      return
    }
    setSending(true)
    try {
      await emailjs.send(EMAILJS.serviceId, EMAILJS.templateId, params, { publicKey: EMAILJS.publicKey })
      api.notifications.advisorMessage(params.subject).catch(() => {}) // the email is out; the heads-up is a bonus
      toast.success('Sent to the advisor'); setForm({ subject: '', message: '' })
    } catch (err) { toast.error(`Could not send: ${err?.text ?? errorMessage(err)}`) } finally { setSending(false) }
  }
  return (
    <>
      <PageHeader title="Contact advisor" intro="Write to the student advisor." />
      <Card className="max-w-2xl p-5">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Subject">{(id) => <Input id={id} value={form.subject} placeholder="For example: Clash on Wednesday for BSE 3B" onChange={(e) => set('subject', e.target.value)} />}</Field>
          <Field label="Message">{(id) => <Textarea id={id} rows={6} value={form.message} onChange={(e) => set('message', e.target.value)} />}</Field>
          <div className="flex items-center gap-3"><Button type="submit" icon={Send} loading={sending}>Send message</Button>
            {!configured && <span className="text-xs text-faint">{ADVISOR_EMAIL ? 'EmailJS is not configured, so this opens your mail app.' : 'EmailJS is not configured yet.'}</span>}</div>
        </form>
      </Card>
    </>
  )
}

// ------------------------------------------------------------------ Settings
function Settings() {
  const { profile, role, refreshProfile } = useAuth()
  const { isDark, toggle } = useTheme()
  const toast = useToast()
  const data = useData()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [confirm, dialog] = useConfirm()

  const saveName = async (e) => {
    e.preventDefault()
    try { await api.profiles.updateMine({ full_name: name.trim() }); await refreshProfile(); toast.success('Saved') } catch (err) { toast.error(errorMessage(err)) }
  }
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-3xl gap-6">
        <Card className="p-5"><form onSubmit={saveName} className="flex flex-wrap items-end gap-3">
          <Field label="Your name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} className="w-72" />}</Field>
          <Button type="submit" variant="outline">Save</Button><span className="pb-2 text-sm text-muted">{profile?.email} · {role}</span>
        </form></Card>
        <Card className="flex items-center justify-between p-5"><div><h2 className="font-semibold">Theme</h2><p className="text-sm text-muted">Slate is dark like a lecture hall board. Paper looks like the printed timetable.</p></div>
          <Button variant="outline" icon={isDark ? Sun : Moon} onClick={toggle}>{isDark ? 'Use paper' : 'Use slate'}</Button></Card>
      </div>
      {dialog}
    </>
  )
}

export default { Users, Contact, Settings }
