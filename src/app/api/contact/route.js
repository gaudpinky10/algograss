import { Resend } from 'resend'
import { getCollection } from '@/lib/dbHelpers'

// Contact form: saves every message, then emails it to the team.
// The form used to show "Message sent!" without sending anything.

const TO = process.env.CONTACT_TO || 'contact@algograss.com'
const SUBJECTS = ['General enquiry', 'Sales and pricing', 'Technical support', 'Partnership', 'Press and media']
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const clean = (v, max) => String(v ?? '').replace(/\s+$/, '').slice(0, max)

export async function POST(request) {
  let body
  try { body = await request.json() } catch { return Response.json({ error: 'Invalid request.' }, { status: 400 }) }

  // Bots fill every field, including this hidden one
  if (body.website) return Response.json({ ok: true })

  const name = clean(body.name, 120).trim()
  const email = clean(body.email, 200).trim()
  const subject = SUBJECTS.includes(body.subject) ? body.subject : 'General enquiry'
  const message = clean(body.message, 5000).trim()
  if (!name || !message) return Response.json({ error: 'Please add your name and a message.' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return Response.json({ error: 'Please enter a valid email address.' }, { status: 400 })

  const ip = (request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  const col = await getCollection('contact_messages')

  // At most 5 messages an hour from one address or email
  if (col) {
    const hourAgo = new Date(Date.now() - 3600e3)
    const [byIp, byEmail] = await Promise.all([
      col.countDocuments({ ip, createdAt: { $gt: hourAgo } }),
      col.countDocuments({ email, createdAt: { $gt: hourAgo } }),
    ])
    if (byIp >= 5 || byEmail >= 5) return Response.json({ error: `Too many messages in the last hour. Please email ${TO} instead.` }, { status: 429 })
  }

  const record = { name, email, subject, message, ip, createdAt: new Date(), emailed: false }
  let saved = false
  if (col) {
    try { const r = await col.insertOne(record); record._id = r.insertedId; saved = true } catch {}
  }

  let emailed = false
  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY)
      const { error } = await resend.emails.send({
        from: 'AlgoGrass Contact Form <noreply@algograss.com>',
        to: TO,
        replyTo: email,
        subject: `[Contact] ${subject}: ${name}`,
        text: `From: ${name} <${email}>\nTopic: ${subject}\n\n${message}`,
        html: `<p><strong>From:</strong> ${esc(name)} &lt;${esc(email)}&gt;<br><strong>Topic:</strong> ${esc(subject)}</p><p style="white-space:pre-wrap">${esc(message)}</p>`,
      })
      emailed = !error
    } catch {}
  }
  if (saved && emailed) col.updateOne({ _id: record._id }, { $set: { emailed: true } }).catch(() => {})

  // Only say it was sent if it really reached us somewhere
  if (!saved && !emailed) return Response.json({ error: `Your message couldn't be sent just now. Please email ${TO} instead.` }, { status: 503 })
  return Response.json({ ok: true })
}
