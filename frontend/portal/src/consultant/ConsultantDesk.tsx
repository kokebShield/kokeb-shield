import {
  addDemoChatMessage,
  listDemoChatMessages,
  subscribeToDemoChat,
  type DemoChatMessage,
  type StaffProfile,
} from '@safe-path/shared';
import { Badge, Button, Card, Eyebrow } from '@safe-path/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  listDemoConsultations,
  listDemoOrganizations,
  updateDemoConsultation,
  type DemoConsultation,
} from '../lib/demoAccounts.js';

export function ConsultantDesk({ staff }: { staff: StaffProfile }) {
  const [availability, setAvailability] = useState<'available' | 'busy' | 'offline'>('available');
  const [cases, setCases] = useState<DemoConsultation[]>(() =>
    listDemoConsultations(staff.serviceId),
  );
  const [selectedId, setSelectedId] = useState<string | null>(cases[0]?.id ?? null);
  const [noteDraft, setNoteDraft] = useState('');
  const [chatMessages, setChatMessages] = useState<DemoChatMessage[]>(() =>
    listDemoChatMessages(staff.id),
  );
  const [chatDraft, setChatDraft] = useState('');
  const org = listDemoOrganizations().find((o) => o.id === staff.serviceId);

  useEffect(() => {
    const refreshChat = () => setChatMessages(listDemoChatMessages(staff.id));
    refreshChat();
    return subscribeToDemoChat(refreshChat);
  }, [staff.id]);

  const selectedCase = cases.find((c) => c.id === selectedId) ?? cases[0] ?? null;

  const setStatus = (id: string, status: DemoConsultation['status']) => {
    const next = updateDemoConsultation(id, { status });
    setCases(next.filter((c) => c.serviceId === staff.serviceId || staff.role === 'admin'));
  };

  const saveNote = () => {
    if (!selectedCase || !noteDraft.trim()) return;
    const next = updateDemoConsultation(selectedCase.id, { notes: noteDraft.trim() });
    setCases(next.filter((c) => c.serviceId === staff.serviceId || staff.role === 'admin'));
    setNoteDraft('');
  };

  const sendChatReply = () => {
    const text = chatDraft.trim();
    if (!text) return;
    addDemoChatMessage({ volunteerId: staff.id, sender: 'volunteer', text });
    setChatDraft('');
  };

  return (
    <div className="grid min-w-0 gap-5">
      <header className="rounded-[18px] border border-[#c5d8bc] bg-[#eef5eb] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Eyebrow>Volunteer Consultant Desk</Eyebrow>
          <span className="rounded-full bg-[#dfeae2] px-3 py-1 text-xs font-semibold text-[#1b4332]">
            {org?.name ?? staff.serviceId}
          </span>
        </div>
        <h1 className="mt-1 font-display text-2xl text-[#1c261e]">
          Support &amp; Consultation Workspace
        </h1>
        <p className="mt-1 text-sm text-[#6c7268]">
          Listen calmly, share safe Ethiopian clinic &amp; shelter options, and hand off warm
          referrals when requested.
        </p>
      </header>

      <Card className="org-portal-card grid gap-3 bg-white p-5" aria-label="Live volunteer chat">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Eyebrow>Live volunteer chat · demo</Eyebrow>
            <h2 className="mt-1 font-display text-xl text-[#1c261e]">
              Messages from people seeking support
            </h2>
          </div>
          <Badge
            tone={chatMessages.some((message) => message.sender === 'user') ? 'danger' : 'info'}
          >
            {`${chatMessages.filter((message) => message.sender === 'user').length} waiting`}
          </Badge>
        </div>
        <div className="org-live-chat-log" aria-live="polite">
          {chatMessages.length === 0 ? (
            <p className="text-sm text-[#6c7268]">
              No live messages yet. New messages will appear here immediately in the demo.
            </p>
          ) : (
            chatMessages.map((message) => (
              <div
                key={message.id}
                className={`org-live-chat-message ${message.sender === 'user' ? 'incoming' : 'outgoing'}`}
              >
                <strong>{message.sender === 'user' ? 'Person seeking support' : 'You'}</strong>
                <p>{message.text}</p>
                <small>{new Date(message.createdAt).toLocaleString()}</small>
              </div>
            ))
          )}
        </div>
        <form
          className="org-live-chat-compose"
          onSubmit={(event) => {
            event.preventDefault();
            sendChatReply();
          }}
        >
          <input
            className="org-input"
            aria-label="Reply to person"
            placeholder="Write a calm reply…"
            value={chatDraft}
            onChange={(event) => setChatDraft(event.target.value)}
          />
          <Button type="submit" disabled={!chatDraft.trim()}>
            Send reply
          </Button>
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            Waiting cases
          </p>
          <p className="mt-1 font-display text-2xl text-[#1c261e]">
            {cases.filter((c) => c.status === 'waiting').length}
          </p>
        </div>
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            In consultation
          </p>
          <p className="mt-1 font-display text-2xl text-[#1c261e]">
            {cases.filter((c) => c.status === 'in_session').length}
          </p>
        </div>
        <div className="org-kpi-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6c7268]">
            My availability
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(['available', 'busy', 'offline'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`org-btn-secondary ${availability === st ? 'bg-[#1b4332] text-white' : ''}`}
                onClick={() => setAvailability(st)}
              >
                {st === 'available' ? 'Available' : st === 'busy' ? 'In session' : 'Offline'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <Card className="org-portal-card grid gap-3 bg-white p-5">
          <h2 className="font-display text-lg text-[#1c261e]">Assigned consultations</h2>
          <div className="grid gap-2.5">
            {cases.map((item) => (
              <div
                key={item.id}
                className={`grid gap-2 rounded-[12px] border p-3.5 ${
                  selectedCase?.id === item.id
                    ? 'border-[#1b4332] bg-[#f4f8f5]'
                    : 'border-[#e5e0d4] bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    className="border-0 bg-transparent p-0 text-left font-semibold text-[#1c261e] underline"
                    onClick={() => setSelectedId(item.id)}
                  >
                    {item.id} · {item.topic}
                  </button>
                  <Badge tone={item.urgency === 'Urgent (<72h)' ? 'danger' : 'info'}>
                    {item.urgency}
                  </Badge>
                </div>
                <p className="text-xs text-[#6c7268]">
                  Language: {item.language} · {item.arrivedAt} · Status: {item.status}
                </p>
                <p className="text-sm text-[#1c261e]">{item.notes}</p>
                <div className="flex flex-wrap gap-2">
                  {item.status === 'waiting' && (
                    <button
                      type="button"
                      className="org-btn-secondary"
                      onClick={() => setStatus(item.id, 'in_session')}
                    >
                      Start consultation
                    </button>
                  )}
                  {item.status !== 'completed' && (
                    <button
                      type="button"
                      className="org-btn-secondary"
                      onClick={() => setStatus(item.id, 'completed')}
                    >
                      Mark completed
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="grid content-start gap-4">
          {selectedCase && (
            <Card className="org-portal-card grid gap-3 bg-white p-5">
              <h2 className="font-display text-lg text-[#1c261e]">
                Private notes ({selectedCase.id})
              </h2>
              <textarea
                rows={3}
                className="org-input"
                placeholder="Write a brief, PII-free session note…"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
              />
              <Button type="button" disabled={!noteDraft.trim()} onClick={saveNote}>
                Update session note
              </Button>
            </Card>
          )}

          <Card className="org-portal-card grid gap-2 bg-white p-5">
            <strong className="text-[#1b4332]">Ethiopia Referral Quick Numbers</strong>
            <ul className="grid gap-1 text-sm text-[#6c7268]">
              <li>• National GBV Helpline: 7711 (toll-free)</li>
              <li>• EWLA Legal Aid: +251 11 550 8394</li>
              <li>• Hospital One-Stop Centers: Free 72h PEP &amp; medical exam</li>
            </ul>
            <Link to="/referrals" className="pt-1 text-sm font-semibold text-[#1b4332] underline">
              Escalate to partner organization &rarr;
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
